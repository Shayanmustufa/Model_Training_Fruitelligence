"""CLI safety and dispatch tests without model, cloud or database dependencies."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch
import uuid

import pipeline


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.job = str(uuid.uuid4())
        self.directory = self.root / "ready" / self.job
        self.directory.mkdir(parents=True)
        self.image_id = str(uuid.uuid4())
        self.variety = str(uuid.uuid4())
        self.manifest = {"version": 1, "draftId": str(uuid.uuid4()), "revision": 1, "varieties": [{
            "id": self.variety, "name": "Aseel", "images": [{"id": self.image_id,
                "name": "photo.png", "type": "image/png", "size": 8, "width": 64, "height": 64,
                "sha256": hashlib.sha256(b"original").hexdigest()}]}]}
        self.write("receipt.json", {"jobId": self.job, "received": True})
        self.write("manifest.json", {"jobId": self.job, "manifest": self.manifest, "manifestSha256": "a" * 64})

    def write(self, name, value):
        (self.directory / name).write_text(json.dumps(value), encoding="utf-8")

    def invoke(self, arguments):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            result = pipeline.main(arguments)
        return result, out.getvalue(), err.getvalue()

    def test_canonical_uuid_and_traversal_rejected(self):
        for value in ("../ready", self.job.upper(), "{" + self.job + "}"):
            with self.assertRaises(pipeline.PipelineError):
                pipeline.ready_dataset(self.root, value)

    def test_receipt_required_and_job_matched(self):
        for receipt in ({"received": True, "jobId": str(uuid.uuid4())},
                        {"received": 1, "jobId": self.job}, {"received": False, "jobId": self.job}):
            self.write("receipt.json", receipt)
            with self.assertRaises(pipeline.PipelineError):
                pipeline.ready_dataset(self.root, self.job)

    def test_valid_received_metadata(self):
        self.assertEqual(pipeline.ready_dataset(self.root, self.job), self.directory)

    def test_manifest_matching_and_validation(self):
        self.write("manifest.json", {"jobId": str(uuid.uuid4()), "manifest": self.manifest})
        with self.assertRaises(pipeline.PipelineError):
            pipeline.ready_dataset(self.root, self.job)
        self.write("manifest.json", {"jobId": self.job, "manifest": {}})
        with self.assertRaises(pipeline.ConnectorError):
            pipeline.ready_dataset(self.root, self.job)

    def test_bounded_object_input(self):
        path = self.root / "decisions.json"
        path.write_text("{} " * 100, encoding="utf-8")
        with self.assertRaises(pipeline.PipelineError):
            pipeline.read_json(path, 5)
        path.write_text("[]", encoding="utf-8")
        with self.assertRaises(pipeline.PipelineError):
            pipeline.read_json(path, 100)

    def test_link_rejected(self):
        link = self.root / "linked.json"
        try:
            link.symlink_to(self.directory / "manifest.json")
        except (OSError, NotImplementedError):
            self.skipTest("Creating symbolic links is unavailable for this account.")
        with self.assertRaises(pipeline.PipelineError):
            pipeline.read_json(link, 1024)

    def test_no_job_is_successful_single_attempt(self):
        with patch.object(pipeline, "load_settings", return_value=("url", "secret", self.root)), \
                patch.object(pipeline, "Connector") as factory:
            factory.return_value.once.return_value = False
            code, out, err = self.invoke(["fetch"])
            self.assertEqual((code, err), (0, ""))
            self.assertIn("No queued dataset", out)
            factory.return_value.once.assert_called_once_with()

    def test_fetch_lists_only_verified_received_ids(self):
        class Receiver:
            root = self.root
            def once(inner):
                return True
        with patch.object(pipeline, "load_settings", return_value=("url", "secret", self.root)), \
                patch.object(pipeline, "Connector", return_value=Receiver()):
            code, out, _ = self.invoke(["fetch"])
            self.assertEqual(code, 0)
            self.assertIn(self.job, out)

    def test_fetch_failure_sanitizes_token_and_traceback(self):
        with patch.object(pipeline, "load_settings", side_effect=RuntimeError("SUPER_SECRET_TOKEN")):
            code, out, err = self.invoke(["fetch"])
        self.assertEqual(code, 1)
        self.assertNotIn("SUPER_SECRET_TOKEN", out + err)
        self.assertNotIn("Traceback", err)

    def preparation_module(self, action):
        module = types.ModuleType("preparation")
        class ReviewRequired(Exception):
            review_path = self.root / "review.json"
        module.ReviewRequired = ReviewRequired
        module.prepare_dataset = action
        return module

    def test_prepare_passes_only_verified_source_and_explicit_decisions(self):
        from unittest.mock import Mock
        action = Mock(return_value=self.root / "prepared" / "manifest.json")
        decisions = self.root / "decisions.json"
        decisions.write_text(json.dumps({"images": {self.image_id: "accept"}}), encoding="utf-8")
        with patch.object(pipeline, "load_settings", return_value=("url", "secret", self.root)), \
                patch.dict(sys.modules, {"preparation": self.preparation_module(action)}):
            code, out, _ = self.invoke(["prepare", "--submission", self.job, "--decisions", str(decisions)])
        self.assertEqual(code, 0)
        action.assert_called_once_with(self.directory, self.root / "prepared", seed=42,
                                       decisions={"images": {self.image_id: "accept"}}, train_target=55,
                                       phash_threshold=6, test_fraction=0)
        self.assertIn("manifest.json", out)

    def test_prepare_never_autoaccepts_review(self):
        def action(*args, **kwargs):
            self.assertIsNone(kwargs["decisions"])
            raise module.ReviewRequired()
        module = self.preparation_module(action)
        with patch.object(pipeline, "load_settings", return_value=("url", "secret", self.root)), \
                patch.dict(sys.modules, {"preparation": module}):
            code, _, err = self.invoke(["prepare", "--submission", self.job])
        self.assertEqual(code, 2)
        self.assertIn("review.json", err)

    def test_missing_receipt_prevents_preparation_import(self):
        (self.directory / "receipt.json").unlink()
        with patch.object(pipeline, "load_settings", return_value=("url", "secret", self.root)), \
                patch.dict(sys.modules, {"preparation": None}):
            code, _, _ = self.invoke(["prepare", "--submission", self.job])
        self.assertEqual(code, 1)

    def test_fetch_module_has_no_image_or_model_dependency(self):
        code = ("import sys,pipeline; "
                "assert not any(n == 'preparation' or n == 'candidate' or n == 'torch' or n == 'PIL' for n in sys.modules)")
        completed = subprocess.run([sys.executable, "-c", code], cwd=Path(__file__).parent,
                                   capture_output=True, text=True, timeout=30)
        self.assertEqual(completed.returncode, 0, completed.stderr)

    def test_package_and_publication_dispatch(self):
        from unittest.mock import Mock
        module = types.ModuleType("publishing")
        module.package_model = Mock(return_value=self.root / "package")
        module.publish_model = Mock(return_value={"state": "model_ready"})
        with patch.dict(sys.modules, {"publishing": module}):
            code, _, _ = self.invoke(["package", "--prepared", "manifest.json", "--weights", "weights.pt",
                                      "--output", str(self.root / "artifacts")])
            self.assertEqual(code, 0)
            module.package_model.assert_called_once_with(Path("manifest.json"), Path("weights.pt"), self.root / "artifacts")
            code, out, _ = self.invoke(["publish", "--package", str(self.root / "package")])
            self.assertEqual(code, 0)
            module.publish_model.assert_called_once_with(self.root / "package", None, None)
            self.assertIn("activated", out)


if __name__ == "__main__":
    unittest.main()

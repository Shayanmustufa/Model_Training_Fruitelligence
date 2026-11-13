"""Package real test weights and exercise the authenticated receiver protocol."""
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
import uuid

import numpy as np
from PIL import Image
import torch
from safetensors.torch import save_file
from torchvision.models import efficientnet_v2_s

from backend.model_workbench import publishing
from backend.model_workbench.candidate_receiver import CandidateStore, CandidateError
from backend.model_workbench.preparation.pipeline import prepare_dataset, encode, website_manifest_hash


class PublishingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.temporary = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temporary.name)
        cls.job = str(uuid.uuid4())
        source = cls.root / "source"
        source.mkdir()
        manifest = {"version": 1, "draftId": str(uuid.uuid4()), "revision": 3, "varieties": []}
        decisions = {"images": {}}
        for index in range(2):
            variety = {"id": str(uuid.uuid4()), "name": f"Date variety {index}", "images": []}
            manifest["varieties"].append(variety)
            for number in range(4):
                image_id = str(uuid.uuid4())
                pixels = np.random.default_rng(index * 10 + number).integers(0, 256, (128, 192, 3), dtype=np.uint8)
                buffer = io.BytesIO()
                Image.fromarray(pixels).save(buffer, format="PNG")
                raw = buffer.getvalue()
                directory = source / "images" / variety["id"]
                directory.mkdir(parents=True, exist_ok=True)
                (directory / (image_id + ".png")).write_bytes(raw)
                variety["images"].append({"id": image_id, "name": "original.png", "type": "image/png", "size": len(raw),
                                          "width": 192, "height": 128, "sha256": hashlib.sha256(raw).hexdigest()})
                decisions["images"][image_id] = "accept"
        (source / "manifest.json").write_bytes(encode({"jobId": cls.job, "manifest": manifest,
                                                       "manifestSha256": website_manifest_hash(manifest)}))
        cls.prepared = prepare_dataset(source, cls.root / "prepared", decisions=decisions, phash_threshold=0, train_target=3)
        weights = cls.root / "external.safetensors"
        model = efficientnet_v2_s(weights=None)
        model.classifier[1] = torch.nn.Linear(model.classifier[1].in_features, 2)
        save_file({key: tensor.detach().contiguous() for key, tensor in model.state_dict().items()}, str(weights))
        cls.package = publishing.package_model(cls.prepared, weights, cls.root / "artifacts")
        cls.artifact, cls.binding, cls.weights = publishing.load_package(cls.package)
        del model

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def test_package_is_source_bound_and_originals_unchanged(self):
        self.assertEqual(self.artifact["classes"], self.binding["classes"])
        self.assertEqual(self.artifact["submissionId"], self.job)
        self.assertEqual(self.artifact["resizeMode"], "aspectfit-blackpad")
        self.assertEqual(self.artifact["architecture"], "torchvision.efficientnet_v2_s")
        self.assertEqual(self.weights.read_bytes(), (self.root / "external.safetensors").read_bytes())

    def test_tampered_preparation_and_pickle_are_rejected(self):
        raw = self.prepared.read_bytes()
        self.prepared.write_bytes(raw + b" ")
        try:
            with self.assertRaises(publishing.PublishingError):
                publishing.package_model(self.prepared, self.root / "external.safetensors", self.root / "bad")
        finally:
            self.prepared.write_bytes(raw)
        pickle = self.root / "untrusted.pth"
        pickle.write_bytes(b"not accepted")
        with self.assertRaises(publishing.PublishingError):
            publishing.package_model(self.prepared, pickle, self.root / "bad")

    def test_package_hash_rechecked_before_network(self):
        with patch.object(publishing, "file_hash", return_value="0" * 64):
            with self.assertRaises(publishing.PublishingError):
                publishing.publish_model(self.package, "http://127.0.0.1:1")

    def test_relabelled_or_wrong_preprocessing_manifest_is_rejected(self):
        original = json.loads(self.prepared.read_bytes())
        for index, change in enumerate((lambda value: value["classes"].reverse(),
                                        lambda value: value["config"]["preprocessing"].update(resize="stretch"),
                                        lambda value: value["classFolderById"].update({value["classes"][0]["id"]: "wrong"}))):
            value = json.loads(json.dumps(original))
            change(value)
            directory = self.root / f"invalid-preparation-{index}"
            directory.mkdir()
            raw = encode(value)
            path = directory / "manifest.json"
            path.write_bytes(raw)
            (directory / "manifest.sha256").write_bytes((hashlib.sha256(raw).hexdigest() + "\n").encode("ascii"))
            with self.assertRaises(publishing.PublishingError):
                publishing.package_model(path, self.root / "external.safetensors", self.root / "bad")

    def test_remote_plain_http_is_rejected(self):
        with self.assertRaises(publishing.PublishingError):
            publishing.publish_model(self.package, "http://example.com")

    def test_real_receiver_handoff_idempotency_and_failure_preservation(self):
        store = CandidateStore(self.root / "receiver")
        token = "test-candidate-" + "s" * 40
        scenario = {"bad_finalize": False, "lost_finalize": False, "creates": 0, "largest": 0}
        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass
            def handle_request(inner):
                if inner.headers.get("authorization") != "Bearer " + token:
                    inner.send_response(401); inner.end_headers(); return
                pieces = inner.path.split("/")
                job = pieces[2]
                raw = inner.rfile.read(int(inner.headers.get("content-length", "0")))
                try:
                    if pieces[-1] == "model":
                        result = store.status(job)
                    elif pieces[-1] == "imports":
                        scenario["creates"] += 1
                        body = json.loads(raw)
                        result = store.create(job, body["artifact"], body["binding"])
                    elif pieces[-2] == "chunks":
                        scenario["largest"] = max(scenario["largest"], len(raw))
                        result = store.put_chunk(job, pieces[4], int(pieces[6]), raw)
                    elif pieces[-1] == "finalize":
                        if scenario["bad_finalize"]:
                            raise CandidateError("injected_invalid_weights")
                        result = store.finalize(job, pieces[4])
                        if scenario["lost_finalize"]:
                            raise CandidateError("simulated_lost_finalize_response", 503)
                    elif pieces[-1] == "discard":
                        result = store.discard(job, pieces[4])
                    else:
                        raise CandidateError("unexpected_route")
                    payload = json.dumps(result).encode()
                    inner.send_response(200)
                except CandidateError as error:
                    payload = json.dumps({"code": error.code}).encode()
                    inner.send_response(error.status)
                inner.send_header("Content-Length", str(len(payload)))
                inner.end_headers()
                inner.wfile.write(payload)
            do_GET = do_POST = do_PUT = handle_request
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            with patch.dict(os.environ, {"WORKBENCH_CANDIDATE_TOKEN": token}):
                result = publishing.publish_model(self.package, origin)
                self.assertEqual(result["model"], self.artifact)
                self.assertEqual(scenario["largest"], 1048576)
                self.assertEqual(publishing.publish_model(self.package, origin), result)
                self.assertEqual(scenario["creates"], 1)
                result = store.classify(self.job, self.artifact["modelId"], self._image())
                self.assertEqual(len(result["probabilities"]), 2)
                replacement = dict(self.artifact, modelId=str(uuid.uuid4()))
                with patch.object(publishing, "load_package", return_value=(replacement, self.binding, self.weights)):
                    scenario["bad_finalize"] = True
                    with self.assertRaises(publishing.PublishingError):
                        publishing.publish_model(self.package, origin)
                self.assertEqual(store.status(self.job)["model"], self.artifact)
                replacement = dict(self.artifact, modelId=str(uuid.uuid4()))
                scenario.update(bad_finalize=False, lost_finalize=True)
                with patch.object(publishing, "load_package", return_value=(replacement, self.binding, self.weights)):
                    self.assertEqual(publishing.publish_model(self.package, origin)["model"], replacement)
                with patch.dict(os.environ, {"WORKBENCH_CANDIDATE_TOKEN": "x" * 40}):
                    with self.assertRaises(publishing.PublishingError):
                        publishing.publish_model(self.package, origin)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)

    @staticmethod
    def _image():
        output = io.BytesIO()
        Image.new("RGB", (180, 140), "brown").save(output, format="PNG")
        return output.getvalue()


if __name__ == "__main__":
    unittest.main()

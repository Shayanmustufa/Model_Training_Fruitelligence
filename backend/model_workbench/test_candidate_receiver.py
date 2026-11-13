"""Real MobileViT-S/safetensors fixtures validate wiring, never accuracy."""
import copy
import hashlib
import io
import os
from pathlib import Path
import tempfile
import time
import unittest
import uuid
import torch
import timm
from PIL import Image
from safetensors.torch import save
from fastapi.testclient import TestClient
from .candidate_receiver import CandidateError, CandidateStore, CHUNK_BYTES, STAGING_TTL
from .candidate_service import create_app


def identifier():
    return str(uuid.uuid4())


class CandidateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.weights = {count: save(timm.create_model("mobilevit_s", pretrained=False, num_classes=count).state_dict())
                       for count in (2, 3)}
        stream = io.BytesIO()
        Image.new("RGB", (80, 80), (120, 30, 60)).save(stream, "PNG")
        cls.image = stream.getvalue()

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = CandidateStore(self.temp.name)
        self.token = "candidate-test-" + "a" * 40
        self.client = TestClient(create_app(self.store, self.token))
        self.headers = {"Authorization": "Bearer " + self.token}
        self.job = identifier()
        self.binding = {"submissionId": self.job, "revision": 4, "manifestSha256": "c" * 64,
                        "classes": [{"id": identifier(), "name": "Test variety " + str(i)} for i in range(2)]}

    def tearDown(self):
        self.client.close()
        self.temp.cleanup()

    def artifact(self, count=2, weights=None):
        raw = self.weights[count] if weights is None else weights
        return {**copy.deepcopy(self.binding), "version": 1, "modelId": identifier(),
                "architecture": "mobilevit_s", "architectureVersion": "timm-1.0.29", "format": "safetensors",
                "classCount": count, "inputSize": 224, "normalization": "imagenet", "resizeMode": "stretch", "weightsBytes": len(raw),
                "weightsSha256": hashlib.sha256(raw).hexdigest()}

    def request(self, method, path, **kwargs):
        return self.client.request(method, "/workbench/" + self.job + path, headers=self.headers, **kwargs)

    def stage(self, artifact=None, raw=None):
        artifact = artifact or self.artifact()
        raw = self.weights[artifact["classCount"]] if raw is None else raw
        created = self.request("POST", "/imports", json={"artifact": artifact, "binding": self.binding})
        self.assertEqual(created.status_code, 200, created.text)
        import_id = created.json()["importId"]
        self.assertEqual(created.json()["chunkBytes"], CHUNK_BYTES)
        for index, offset in enumerate(range(0, len(raw), CHUNK_BYTES)):
            response = self.request("PUT", f"/imports/{import_id}/chunks/{index}", content=raw[offset:offset+CHUNK_BYTES])
            self.assertEqual(response.status_code, 200, response.text)
        return artifact, import_id

    def activate(self, artifact=None, raw=None):
        artifact, import_id = self.stage(artifact, raw)
        response = self.request("POST", f"/imports/{import_id}/finalize")
        self.assertEqual(response.status_code, 200, response.text)
        return artifact, import_id

    def test_real_inference_and_persisted_restart(self):
        artifact, import_id = self.activate()
        response = self.request("POST", "/classify?modelId=" + artifact["modelId"], content=self.image)
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["modelId"], artifact["modelId"])
        self.assertEqual(body["revision"], 4)
        self.assertEqual([p["name"] for p in body["probabilities"]], [c["name"] for c in self.binding["classes"]])
        self.assertAlmostEqual(sum(p["probability"] for p in body["probabilities"]), 1, places=6)
        restarted = CandidateStore(self.temp.name)
        self.assertEqual(restarted.status(self.job)["state"], "model_ready")
        self.assertEqual(restarted.classify(self.job, artifact["modelId"], self.image)["modelId"], artifact["modelId"])
        self.assertEqual(self.request("POST", f"/imports/{import_id}/finalize").status_code, 200)

    def test_two_class_counts_and_order(self):
        original, _ = self.activate()
        original_job = self.job
        self.job = identifier()
        self.binding["submissionId"] = self.job
        self.binding["classes"].append({"id": identifier(), "name": "A brand new variety"})
        self.binding["revision"] += 1
        artifact, _ = self.activate(self.artifact(3))
        result = self.request("POST", "/classify?modelId=" + artifact["modelId"], content=self.image)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(len(result.json()["probabilities"]), 3)
        self.assertEqual(result.json()["probabilities"][2]["name"], "A brand new variety")
        self.assertEqual(self.request("POST", "/classify?modelId=" + original["modelId"], content=self.image).status_code, 409)
        self.job = original_job
        self.assertEqual(self.request("POST", "/classify?modelId=" + original["modelId"], content=self.image).status_code, 200)

    def test_submission_binding_cannot_be_replaced(self):
        self.activate()
        for change in ("revision", "manifestSha256", "classes"):
            old = copy.deepcopy(self.binding)
            if change == "revision":
                self.binding[change] += 1
            elif change == "manifestSha256":
                self.binding[change] = "a" * 64
            else:
                self.binding[change].reverse()
            response = self.request("POST", "/imports", json={"artifact": self.artifact(), "binding": self.binding})
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json()["code"], "binding_mismatch")
            self.binding = old

    def test_draft_edits_do_not_relabel(self):
        artifact, _ = self.activate()
        self.binding["classes"][0]["name"] = "Edited browser draft"
        result = self.request("POST", "/classify?modelId=" + artifact["modelId"], content=self.image).json()
        self.assertEqual(result["probabilities"][0]["name"], "Test variety 0")

    def test_authentication_precedes_body_parse_and_not_configured(self):
        response = self.client.post("/workbench/" + self.job + "/imports", content=b"{not json")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.headers["cache-control"], "no-store, private")
        with TestClient(create_app(self.store, "")) as client:
            self.assertEqual(client.get("/workbench/" + self.job + "/model").status_code, 503)

    def test_chunk_retry_conflict_and_bounds(self):
        _, import_id = self.stage()
        first = self.weights[2][:CHUNK_BYTES]
        path = f"/imports/{import_id}/chunks/0"
        self.assertEqual(self.request("PUT", path, content=first).status_code, 200)
        self.assertEqual(self.request("PUT", path, content=b"x" + first[1:]).status_code, 409)
        self.assertEqual(self.request("PUT", path, content=first + b"x").status_code, 413)
        self.assertEqual(self.request("PUT", f"/imports/{import_id}/chunks/99", content=b"x").status_code, 422)

    def test_binding_rejections(self):
        for field, changed in (("classCount", 3), ("revision", True), ("manifestSha256", "d" * 64),
                               ("architecture", "arbitrary"), ("format", "pickle"), ("inputSize", 512)):
            artifact = self.artifact()
            artifact[field] = changed
            response = self.request("POST", "/imports", json={"artifact": artifact, "binding": self.binding})
            self.assertEqual(response.status_code, 422, (field, response.text))
        artifact = self.artifact()
        artifact["classes"].reverse()
        self.assertEqual(self.request("POST", "/imports", json={"artifact": artifact, "binding": self.binding}).status_code, 422)

    def test_corrupt_replacement_preserves_previous_model(self):
        original, _ = self.activate()
        artifact = self.artifact()
        raw = bytearray(self.weights[2])
        raw[-1] ^= 1
        _, import_id = self.stage(artifact, bytes(raw))
        self.assertEqual(self.request("POST", f"/imports/{import_id}/finalize").status_code, 422)
        status = self.request("GET", "/model").json()
        self.assertEqual(status["state"], "model_ready")
        self.assertEqual(status["model"]["modelId"], original["modelId"])
        self.assertEqual(status["lastError"], "weights_integrity")
        self.assertEqual(self.request("POST", "/classify?modelId=" + original["modelId"], content=self.image).status_code, 200)

    def test_nonfinite_tensor_and_wrong_output_head(self):
        state = timm.create_model("mobilevit_s", pretrained=False, num_classes=2).state_dict()
        next(value for value in state.values() if value.is_floating_point()).flatten()[0] = float("nan")
        raw = save(state)
        _, import_id = self.stage(self.artifact(weights=raw), raw)
        response = self.request("POST", f"/imports/{import_id}/finalize")
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "nonfinite_weights")
        _, import_id = self.stage(self.artifact(weights=self.weights[3]), self.weights[3])
        response = self.request("POST", f"/imports/{import_id}/finalize")
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "tensor_shape")

    def test_history_model_id_and_parallel_pending_id_rejected(self):
        first, _ = self.activate()
        self.activate()
        self.assertEqual(self.request("POST", "/imports", json={"artifact": first, "binding": self.binding}).status_code, 409)
        artifact, _ = self.stage()
        self.assertEqual(self.request("POST", "/imports", json={"artifact": artifact, "binding": self.binding}).status_code, 409)

    def test_restart_revalidates_disk_weights(self):
        self.activate()
        weights = next(Path(self.temp.name).glob("*/models/*/weights.safetensors"))
        with weights.open("r+b") as stream:
            stream.seek(-1, 2)
            stream.write(b"\xff")
        self.assertEqual(CandidateStore(self.temp.name).status(self.job)["state"], "model_invalid")

    def test_capacity_abandoned_cleanup_and_discard(self):
        small = CandidateStore(Path(self.temp.name) / "small", budget=CHUNK_BYTES)
        with self.assertRaises(CandidateError) as exc:
            small.create(self.job, self.artifact(), self.binding)
        self.assertEqual(exc.exception.code, "candidate_capacity")
        _, import_id = self.stage()
        stage = Path(self.temp.name) / self.job / "staging" / import_id
        os.utime(stage, (time.time() - STAGING_TTL - 10,) * 2)
        self.store.create(self.job, self.artifact(), self.binding)
        self.assertFalse(stage.exists())
        self.assertEqual(self.request("POST", f"/imports/{import_id}/discard").status_code, 200)

    def test_bad_images_and_duplicate_json(self):
        self.assertEqual(self.request("POST", "/imports", content=b'{"artifact":null,"artifact":{}}').status_code, 422)
        artifact, _ = self.activate()
        for raw in (b"not an image", self.image[:30]):
            self.assertEqual(self.request("POST", "/classify?modelId=" + artifact["modelId"], content=raw).status_code, 422)
        self.assertEqual(self.request("POST", "/classify?modelId=" + artifact["modelId"], content=b"x" * (2*CHUNK_BYTES+1)).status_code, 413)

    def test_efficientnet_real_inference_aspectfit_blackpad(self):
        from torchvision.models import efficientnet_v2_s
        from .candidate_receiver import prepare_image
        model = efficientnet_v2_s(weights=None)
        model.classifier[1] = torch.nn.Linear(model.classifier[1].in_features, 2)
        raw = save(model.state_dict())
        del model
        artifact = self.artifact(weights=raw)
        artifact.update(architecture="torchvision.efficientnet_v2_s", architectureVersion="torchvision-0.28.0",
                        resizeMode="aspectfit-blackpad")
        artifact, _ = self.activate(artifact, raw)
        result = self.request("POST", "/classify?modelId=" + artifact["modelId"], content=self.image)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(len(result.json()["probabilities"]), 2)
        stream = io.BytesIO()
        Image.new("RGB", (128, 64), (255, 255, 255)).save(stream, "PNG")
        tensor = prepare_image(stream.getvalue(), "imagenet", "aspectfit-blackpad")
        self.assertAlmostEqual(tensor[0, 0, 0, 0].item(), -0.485 / 0.229, places=5)
        self.assertAlmostEqual(tensor[0, 0, 112, 112].item(), (1 - 0.485) / 0.229, places=5)

    def test_efficientnet_shared_preparation_exact_equality(self):
        from .candidate_receiver import prepare_image
        from .preparation.images import standardize
        from torchvision.transforms.functional import pil_to_tensor
        samples = []
        stream = io.BytesIO()
        Image.new("RGB", (143, 71), (120, 30, 90)).save(stream, "PNG")
        samples.append(stream.getvalue())
        stream = io.BytesIO()
        Image.new("RGBA", (97, 155), (255, 110, 80, 70)).save(stream, "PNG")
        samples.append(stream.getvalue())
        stream = io.BytesIO()
        image = Image.new("RGB", (128, 73), (40, 150, 90))
        exif = Image.Exif()
        exif[274] = 6
        image.save(stream, "JPEG", exif=exif)
        samples.append(stream.getvalue())
        for raw in samples:
            with Image.open(io.BytesIO(raw)) as image:
                expected = pil_to_tensor(standardize(image)).float().div(255)
            expected = (expected - torch.tensor([.485, .456, .406])[:, None, None]) / torch.tensor([.229, .224, .225])[:, None, None]
            actual = prepare_image(raw, "imagenet", "aspectfit-blackpad")
            self.assertTrue(torch.equal(actual, expected.unsqueeze(0)))


if __name__ == "__main__":
    unittest.main()

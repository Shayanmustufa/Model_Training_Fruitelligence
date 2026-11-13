"""Standalone MobileViT-S receiver. Independent of public/training pipelines."""
from __future__ import annotations
import hashlib
import io
import json
import math
import os
from pathlib import Path
import shutil
import struct
import threading
import time
import uuid
import warnings

CHUNK_BYTES = 1024 * 1024
MAX_WEIGHTS = 128 * CHUNK_BYTES
MAX_IMAGE = 2 * CHUNK_BYTES
STAGING_TTL = 86400
DEFAULT_BUDGET = 512 * CHUNK_BYTES
BINDING_KEYS = {"submissionId", "revision", "manifestSha256", "classes"}
ARTIFACT_KEYS = BINDING_KEYS | {"version", "modelId", "architecture", "architectureVersion", "format",
                                "classCount", "inputSize", "normalization", "resizeMode", "weightsBytes", "weightsSha256"}


class CandidateError(Exception):
    def __init__(self, code, status=422):
        super().__init__(code)
        self.code, self.status = code, status


def identifier(value):
    try:
        if not isinstance(value, str) or str(uuid.UUID(value)) != value:
            raise ValueError()
    except (ValueError, AttributeError):
        raise CandidateError("invalid_identifier") from None
    return value


def integer(value, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        raise CandidateError("invalid_integer")
    return value


def digest(value):
    if not isinstance(value, str) or len(value) != 64 or any(c not in "0123456789abcdef" for c in value):
        raise CandidateError("invalid_hash")


def strict_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError()
            result[key] = value
        return result
    try:
        return json.loads(raw, object_pairs_hook=pairs,
                          parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
    except (ValueError, UnicodeError, RecursionError):
        raise CandidateError("invalid_json") from None


def validate_binding(binding, job):
    identifier(job)
    if not isinstance(binding, dict) or set(binding) != BINDING_KEYS:
        raise CandidateError("invalid_binding")
    if identifier(binding["submissionId"]) != job:
        raise CandidateError("binding_mismatch")
    integer(binding["revision"], 0, 2**53 - 1)
    digest(binding["manifestSha256"])
    classes = binding["classes"]
    if not isinstance(classes, list) or not 1 <= len(classes) <= 50:
        raise CandidateError("invalid_classes")
    ids, names = set(), set()
    for item in classes:
        if not isinstance(item, dict) or set(item) != {"id", "name"}:
            raise CandidateError("invalid_classes")
        identifier(item["id"])
        name = item["name"]
        if not isinstance(name, str) or not name.strip() or name != name.strip() or len(name) > 120:
            raise CandidateError("invalid_classes")
        if any(ord(c) < 32 for c in name) or item["id"] in ids or name.casefold() in names:
            raise CandidateError("invalid_classes")
        ids.add(item["id"])
        names.add(name.casefold())


def validate_contract(artifact, binding, job):
    validate_binding(binding, job)
    if not isinstance(artifact, dict) or set(artifact) != ARTIFACT_KEYS:
        raise CandidateError("invalid_artifact")
    identifier(artifact["modelId"])
    integer(artifact["version"], 1, 1)
    integer(artifact["revision"], 0, 2**53 - 1)
    integer(artifact["inputSize"], 224, 224)
    architecture = (artifact["architecture"], artifact["architectureVersion"])
    if artifact["format"] != "safetensors" or architecture not in (
            ("mobilevit_s", "timm-1.0.29"), ("torchvision.efficientnet_v2_s", "torchvision-0.28.0")):
        raise CandidateError("unsupported_architecture")
    if artifact["normalization"] not in ("imagenet", "none"):
        raise CandidateError("unsupported_preprocessing")
    integer(artifact["weightsBytes"], 1, MAX_WEIGHTS)
    if architecture[0] == "mobilevit_s":
        integer(artifact["weightsBytes"], 1, 64 * CHUNK_BYTES)
        if artifact["resizeMode"] != "stretch":
            raise CandidateError("unsupported_preprocessing")
    elif artifact["resizeMode"] != "aspectfit-blackpad" or artifact["normalization"] != "imagenet":
        raise CandidateError("unsupported_preprocessing")
    digest(artifact["weightsSha256"])
    integer(artifact["classCount"], 1, 50)
    if any(artifact[key] != binding[key] for key in BINDING_KEYS):
        raise CandidateError("binding_mismatch")
    if artifact["classCount"] != len(binding["classes"]):
        raise CandidateError("class_count_mismatch")


def sha256_file(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(CHUNK_BYTES), b""):
            result.update(block)
    return result.hexdigest()


def build_validated_model(path, artifact):
    import torch
    from safetensors import safe_open
    if path.stat().st_size != artifact["weightsBytes"] or sha256_file(path) != artifact["weightsSha256"]:
        raise CandidateError("weights_integrity")
    with path.open("rb") as stream:
        raw_size = stream.read(8)
        if len(raw_size) != 8:
            raise CandidateError("invalid_weights")
        header_bytes = struct.unpack("<Q", raw_size)[0]
        if not 2 <= header_bytes <= CHUNK_BYTES or header_bytes + 8 > artifact["weightsBytes"]:
            raise CandidateError("invalid_weights")
        header = strict_json(stream.read(header_bytes))
    if not isinstance(header, dict):
        raise CandidateError("invalid_weights")
    metadata = header.pop("__metadata__", None)
    if metadata is not None and (not isinstance(metadata, dict) or any(
            not isinstance(k, str) or not isinstance(v, str) for k, v in metadata.items())):
        raise CandidateError("invalid_weights")
    if artifact["architecture"] == "mobilevit_s":
        import timm
        if timm.__version__ != "1.0.29":
            raise CandidateError("architecture_runtime_mismatch", 503)
        model = timm.create_model("mobilevit_s", pretrained=False, num_classes=artifact["classCount"])
    else:
        import torchvision
        if torchvision.__version__.split("+")[0] != "0.28.0":
            raise CandidateError("architecture_runtime_mismatch", 503)
        model = torchvision.models.efficientnet_v2_s(weights=None)
        model.classifier[1] = torch.nn.Linear(model.classifier[1].in_features, artifact["classCount"])
    expected = model.state_dict()
    if set(header) != set(expected):
        raise CandidateError("tensor_names")
    dtype_names = {torch.float32: "F32", torch.int64: "I64", torch.int32: "I32", torch.float16: "F16",
                   torch.float64: "F64", torch.uint8: "U8", torch.int8: "I8", torch.int16: "I16",
                   torch.bool: "BOOL", torch.bfloat16: "BF16"}
    ranges = []
    for name, template in expected.items():
        record = header[name]
        if not isinstance(record, dict) or set(record) != {"dtype", "shape", "data_offsets"}:
            raise CandidateError("invalid_tensor")
        shape = record["shape"]
        if (not isinstance(shape, list) or any(type(n) is not int for n in shape) or
                shape != list(template.shape) or record["dtype"] != dtype_names.get(template.dtype)):
            raise CandidateError("tensor_shape")
        offsets = record["data_offsets"]
        if not isinstance(offsets, list) or len(offsets) != 2 or any(type(n) is not int or n < 0 for n in offsets):
            raise CandidateError("tensor_offsets")
        start, end = offsets
        if end - start != template.numel() * template.element_size():
            raise CandidateError("tensor_offsets")
        ranges.append((start, end))
    position = 0
    for start, end in sorted(ranges):
        if start != position:
            raise CandidateError("tensor_offsets")
        position = end
    if position + 8 + header_bytes != artifact["weightsBytes"]:
        raise CandidateError("tensor_offsets")
    try:
        tensors = {}
        with safe_open(str(path), framework="pt", device="cpu") as stream:
            for name in expected:
                # Clone so error tracebacks cannot retain a Windows file mapping.
                value = stream.get_tensor(name).clone()
                if value.is_floating_point() and not torch.isfinite(value).all().item():
                    raise CandidateError("nonfinite_weights")
                tensors[name] = value
        model.load_state_dict(tensors, strict=True)
        model.eval()
        with torch.inference_mode():
            output = model(torch.zeros(1, 3, 224, 224))
        if tuple(output.shape) != (1, artifact["classCount"]) or not torch.isfinite(output).all().item():
            raise CandidateError("invalid_output")
    except CandidateError:
        raise
    except Exception:
        raise CandidateError("invalid_weights") from None
    return model


def prepare_image(raw, normalization, resize_mode="stretch"):
    import torch
    from PIL import Image, ImageOps, UnidentifiedImageError
    if not 0 < len(raw) <= MAX_IMAGE:
        raise CandidateError("image_size", 413)
    if not (raw.startswith(b"\xff\xd8\xff") or raw.startswith(b"\x89PNG\r\n\x1a\n") or
            raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"):
        raise CandidateError("invalid_image")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw)) as image:
                width, height = image.size
                if (image.format not in ("JPEG", "PNG", "WEBP") or not 64 <= width <= 8192 or
                        not 64 <= height <= 8192 or width * height > 25_000_000 or getattr(image, "n_frames", 1) != 1):
                    raise CandidateError("invalid_image")
                image.load()
                if resize_mode == "aspectfit-blackpad":
                    # Match the external preparation increment before dropping alpha.
                    from .preparation.images import standardize
                    image = standardize(image)
                else:
                    image = ImageOps.exif_transpose(image).convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
                pixels = bytearray(image.tobytes())
        tensor = torch.frombuffer(pixels, dtype=torch.uint8).reshape(224, 224, 3).permute(2, 0, 1).float() / 255
        if normalization == "imagenet":
            tensor = (tensor - torch.tensor([.485, .456, .406])[:, None, None]) / torch.tensor([.229, .224, .225])[:, None, None]
        return tensor.unsqueeze(0)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise CandidateError("invalid_image") from None


class CandidateStore:
    """One process and one resident candidate. Single uvicorn worker required."""
    def __init__(self, root, budget=DEFAULT_BUDGET):
        self.root = Path(root).absolute()
        for part in (self.root, *self.root.parents):
            if part.is_symlink() or getattr(part, "is_junction", lambda: False)():
                raise CandidateError("unsafe_candidate_directory")
        self.root.mkdir(parents=True, exist_ok=True)
        self.budget = budget
        self.lock = threading.RLock()
        self.cached_key = self.cached_model = None

    def _job(self, job):
        return self._guard(self.root / identifier(job))

    def _guard(self, path):
        if not path.absolute().is_relative_to(self.root):
            raise CandidateError("unsafe_candidate_directory")
        current = self.root
        for part in path.relative_to(self.root).parts:
            current = current / part
            if current.is_symlink() or getattr(current, "is_junction", lambda: False)():
                raise CandidateError("unsafe_candidate_directory")
        if not path.resolve().is_relative_to(self.root.resolve()):
            raise CandidateError("unsafe_candidate_directory")
        return path

    def _read(self, path):
        self._guard(path)
        if path.stat().st_size > CHUNK_BYTES:
            raise CandidateError("invalid_persistence")
        return strict_json(path.read_bytes())

    def _write(self, path, data):
        self._guard(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self._guard(path.with_suffix(".tmp"))
        with temporary.open("w", encoding="utf-8") as stream:
            json.dump(data, stream, ensure_ascii=False, allow_nan=False)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)

    def _best_effort_error(self, job, code):
        try:
            self._write(self._job(job) / "error.json", {"code": code})
        except OSError:
            pass

    def _cleanup(self):
        for stage in self.root.glob("*/staging/*"):
            self._guard(stage)
            if stage.is_dir() and time.time() - stage.stat().st_mtime > STAGING_TTL:
                shutil.rmtree(stage)

    def _used(self):
        return sum(path.stat().st_size for path in self.root.rglob("*") if path.is_file())

    def _reserved(self):
        return sum(max(0, self._read(path)["artifact"]["weightsBytes"] - sum(
            chunk.stat().st_size for chunk in path.parent.glob("*.chunk")))
            for path in self.root.glob("*/staging/*/import.json"))

    def create(self, job, artifact, binding):
        with self.lock:
            validate_contract(artifact, binding, job)
            binding_path = self._job(job) / "binding.json"
            if binding_path.exists() and self._read(binding_path) != binding:
                raise CandidateError("binding_mismatch", 409)
            self._cleanup()
            if self._used() + self._reserved() + artifact["weightsBytes"] + CHUNK_BYTES > self.budget:
                raise CandidateError("candidate_capacity", 507)
            if (self.root / "model-ids" / (artifact["modelId"] + ".json")).exists():
                raise CandidateError("model_id_reused", 409)
            for pending in self.root.glob("*/staging/*/import.json"):
                if self._read(pending)["artifact"]["modelId"] == artifact["modelId"]:
                    raise CandidateError("model_id_reused", 409)
            import_id = str(uuid.uuid4())
            stage = self._job(job) / "staging" / import_id
            if not binding_path.exists():
                self._write(binding_path, binding)
            self._write(stage / "import.json", {"artifact": artifact, "binding": binding})
            return {"importId": import_id, "chunkBytes": CHUNK_BYTES}

    def _stage(self, job, import_id):
        path = self._guard(self._job(job) / "staging" / identifier(import_id))
        if not (path / "import.json").is_file():
            raise CandidateError("import_not_found", 404)
        return path, self._read(path / "import.json")

    def put_chunk(self, job, import_id, index, raw):
        with self.lock:
            stage, data = self._stage(job, import_id)
            size = data["artifact"]["weightsBytes"]
            integer(index, 0, math.ceil(size / CHUNK_BYTES) - 1)
            if len(raw) != min(CHUNK_BYTES, size - index * CHUNK_BYTES):
                raise CandidateError("chunk_size")
            path = self._guard(stage / f"{index}.chunk")
            if path.exists():
                if path.read_bytes() != raw:
                    raise CandidateError("chunk_conflict", 409)
            else:
                temporary = self._guard(stage / "chunk.tmp")
                temporary.write_bytes(raw)
                os.replace(temporary, path)
            os.utime(stage, None)
            return {"ok": True}

    def _active_record(self, job):
        pointer = self._job(job) / "active.json"
        if not pointer.exists():
            return None
        record = self._read(pointer)
        if not isinstance(record, dict) or set(record) != {"artifact", "binding", "directory", "importId"}:
            raise CandidateError("invalid_persistence")
        identifier(record["directory"])
        identifier(record["importId"])
        validate_contract(record["artifact"], record["binding"], job)
        if self._read(self._job(job) / "binding.json") != record["binding"]:
            raise CandidateError("binding_mismatch")
        return record

    def _load_active(self, job):
        record = self._active_record(job)
        if record is None:
            return None
        key = (job, record["artifact"]["modelId"], record["directory"])
        if self.cached_key != key:
            self.cached_key = self.cached_model = None
            path = self._guard(self._job(job) / "models" / record["directory"] / "weights.safetensors")
            self.cached_model = build_validated_model(path, record["artifact"])
            self.cached_key = key
        return record

    def status(self, job):
        with self.lock:
            identifier(job)
            error = None
            try:
                record = self._load_active(job)
                state = "model_ready" if record else "awaiting_model"
            except (CandidateError, OSError, RuntimeError, ValueError):
                record, state, error = None, "model_invalid", "stored_model_invalid"
            path = self._job(job) / "error.json"
            if error is None and path.exists():
                try:
                    error = self._read(path).get("code")
                except (CandidateError, OSError, AttributeError):
                    error = "stored_model_invalid"
                if record is None:
                    state = "model_invalid"
            result = {"state": state, "model": record["artifact"] if record else None}
            if error:
                result["lastError"] = error
            return result

    def finalize(self, job, import_id):
        with self.lock:
            identifier(import_id)
            try:
                active = self._active_record(job)
            except (CandidateError, OSError):
                active = None
            if active and active["importId"] == import_id:
                self._load_active(job)
                return {"state": "model_ready", "model": active["artifact"]}
            stage, data = self._stage(job, import_id)
            artifact, binding = data["artifact"], data["binding"]
            validate_contract(artifact, binding, job)
            if self._read(self._job(job) / "binding.json") != binding:
                raise CandidateError("binding_mismatch", 409)
            assembled = self._guard(stage / "weights.safetensors")
            target = None
            try:
                if self._used() + artifact["weightsBytes"] > self.budget:
                    raise CandidateError("candidate_capacity", 507)
                with assembled.open("wb") as output:
                    for index in range(math.ceil(artifact["weightsBytes"] / CHUNK_BYTES)):
                        chunk = self._guard(stage / f"{index}.chunk")
                        if not chunk.is_file():
                            raise CandidateError("missing_chunk", 409)
                        output.write(chunk.read_bytes())
                self.cached_key = self.cached_model = None
                model = build_validated_model(assembled, artifact)
                directory = str(uuid.uuid4())
                target = self._guard(self._job(job) / "models" / directory)
                target.mkdir(parents=True)
                os.replace(assembled, target / "weights.safetensors")
                self._write(target / "artifact.json", data)
                self._write(self.root / "model-ids" / (artifact["modelId"] + ".json"), artifact)
                self._write(self._job(job) / "active.json", {**data, "directory": directory, "importId": import_id})
            except CandidateError as exc:
                assembled.unlink(missing_ok=True)
                if target:
                    shutil.rmtree(target, ignore_errors=True)
                self._best_effort_error(job, exc.code)
                raise
            except (OSError, RuntimeError, ValueError, KeyError, TypeError, OverflowError):
                assembled.unlink(missing_ok=True)
                if target:
                    shutil.rmtree(target, ignore_errors=True)
                self._best_effort_error(job, "invalid_weights")
                raise CandidateError("invalid_weights") from None
            # The pointer swap committed activation. All cleanup is best effort.
            self.cached_model, self.cached_key = model, (job, artifact["modelId"], directory)
            try:
                (self._job(job) / "error.json").unlink(missing_ok=True)
                shutil.rmtree(stage, ignore_errors=True)
                for old in target.parent.iterdir():
                    if old != target and old.is_dir():
                        shutil.rmtree(old, ignore_errors=True)
            except OSError:
                pass
            return {"state": "model_ready", "model": artifact}

    def discard(self, job, import_id):
        with self.lock:
            path = self._guard(self._job(job) / "staging" / identifier(import_id))
            if path.exists():
                shutil.rmtree(path)
            return {"ok": True}

    def classify(self, job, model_id, raw):
        import torch
        with self.lock:
            identifier(model_id)
            record = self._load_active(job)
            if record is None:
                raise CandidateError("model_unavailable", 409)
            artifact = record["artifact"]
            if artifact["modelId"] != model_id:
                raise CandidateError("model_changed", 409)
            tensor = prepare_image(raw, artifact["normalization"], artifact["resizeMode"])
            with torch.inference_mode():
                probabilities = torch.softmax(self.cached_model(tensor), dim=1)
            if tuple(probabilities.shape) != (1, artifact["classCount"]) or not torch.isfinite(probabilities).all().item():
                raise CandidateError("invalid_output")
            values = probabilities[0].tolist()
            index = max(range(len(values)), key=values.__getitem__)
            classes = artifact["classes"]
            return {"modelId": artifact["modelId"], "submissionId": job, "revision": artifact["revision"],
                    "prediction": {**classes[index], "confidence": values[index]},
                    "probabilities": [{**item, "probability": values[i]} for i, item in enumerate(classes)]}

"""Bind external Safetensors weights to a prepared dataset and publish via HTTP."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import urllib.parse
import urllib.request
import uuid

try:
    from .connector import NoRedirect, valid_id, validate_manifest
    from .preparation.pipeline import class_folders, website_manifest_hash, safe
    from .candidate_receiver import CHUNK_BYTES, MAX_WEIGHTS, validate_contract, build_validated_model
except ImportError:
    from connector import NoRedirect, valid_id, validate_manifest
    from preparation.pipeline import class_folders, website_manifest_hash, safe
    from candidate_receiver import CHUNK_BYTES, MAX_WEIGHTS, validate_contract, build_validated_model


class PublishingError(ValueError):
    pass


def require(condition):
    if not condition:
        raise PublishingError("Invalid model package or publishing configuration.")


def read_json(path, limit=10 * 1024 * 1024):
    path = Path(path).absolute()
    safe(path.parent, path.name)
    require(path.is_file() and path.stat().st_size <= limit)
    raw = path.read_bytes()
    require(len(raw) <= limit)
    value = json.loads(raw)
    require(isinstance(value, dict))
    return value, raw


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def file_hash(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(CHUNK_BYTES), b""):
            result.update(chunk)
    return result.hexdigest()


def package_model(prepared_path, weights_path, output_root):
    prepared_path, weights_path = Path(prepared_path).absolute(), Path(weights_path).absolute()
    prepared, raw = read_json(prepared_path)
    checksum = safe(prepared_path.parent, "manifest.sha256")
    require(checksum.is_file() and checksum.stat().st_size == 65
            and checksum.read_bytes() == (hashlib.sha256(raw).hexdigest() + "\n").encode("ascii"))
    source, manifest = prepared.get("source", {}), prepared.get("sourceManifest")
    validate_manifest(manifest)
    require(valid_id(source.get("jobId")) and website_manifest_hash(manifest) == source.get("manifestSha256")
            and source.get("revision") == manifest["revision"] and source.get("draftId") == manifest["draftId"])
    classes = [{"id": value["id"], "name": value["name"]} for value in manifest["varieties"]]
    require(prepared.get("classes") == [{"index": index, **value} for index, value in enumerate(classes)])
    config = prepared.get("config", {})
    version = config.get("version")
    require(version in ("fruitelligence-preparation-v1", "fruitelligence-preparation-v2")
            and (version != "fruitelligence-preparation-v2" or
                 (config.get("splitTargetPercent") == {"training": 70, "validation": 15, "testing": 15}
                  and prepared.get("classFolderById") == class_folders(manifest["varieties"])))
            and config.get("preprocessing") == {"size": [224, 224], "mode": "RGB", "orientation": "exif_transpose",
                                                "resize": "aspect_fit_lanczos_black_pad", "dtype": "uint8"}
            and config.get("normalization", {}).get("mean") == [.485, .456, .406]
            and config.get("normalization", {}).get("std") == [.229, .224, .225]
            and config.get("normalization", {}).get("appliedToPng") is False)
    safe(weights_path.parent, weights_path.name)
    require(weights_path.suffix.lower() == ".safetensors" and weights_path.is_file()
            and 0 < weights_path.stat().st_size <= MAX_WEIGHTS)
    root = Path(output_root).absolute()
    safe(root)
    require(not root.resolve().is_relative_to(prepared_path.parent.resolve()))
    root.mkdir(parents=True, exist_ok=True)
    model_id = str(uuid.uuid4())
    temporary, destination = safe(root, ".building-" + model_id), safe(root, model_id)
    temporary.mkdir()
    try:
        copied = temporary / "model.safetensors"
        total = 0
        with weights_path.open("rb") as source_file, copied.open("xb") as target:
            for chunk in iter(lambda: source_file.read(CHUNK_BYTES), b""):
                total += len(chunk)
                require(total <= MAX_WEIGHTS)
                target.write(chunk)
        binding = {"submissionId": source["jobId"], "revision": source["revision"],
                   "manifestSha256": source["manifestSha256"], "classes": classes}
        artifact = {**binding, "version": 1, "modelId": model_id,
                    "architecture": "torchvision.efficientnet_v2_s", "architectureVersion": "torchvision-0.28.0",
                    "resizeMode": "aspectfit-blackpad", "format": "safetensors", "classCount": len(classes),
                    "inputSize": 224, "normalization": "imagenet", "weightsBytes": total, "weightsSha256": file_hash(copied)}
        validate_contract(artifact, binding, source["jobId"])
        import torch
        torch.set_num_threads(1)
        model = build_validated_model(copied, artifact)
        del model
        (temporary / "artifact.json").write_bytes(encoded(artifact))
        (temporary / "prepared-manifest.json").write_bytes(raw)
        os.rename(temporary, destination)
        return destination
    finally:
        if temporary.exists():
            require(temporary.parent.resolve() == root.resolve() and temporary.name == ".building-" + model_id)
            shutil.rmtree(temporary)


def load_package(directory):
    directory = Path(directory).absolute()
    artifact, _ = read_json(safe(directory, "artifact.json"), 64 * 1024)
    binding = {key: artifact[key] for key in ("submissionId", "revision", "manifestSha256", "classes")}
    validate_contract(artifact, binding, artifact["submissionId"])
    weights = safe(directory, "model.safetensors")
    require(weights.is_file() and weights.stat().st_size == artifact["weightsBytes"]
            and file_hash(weights) == artifact["weightsSha256"])
    return artifact, binding, weights


def publish_model(directory, receiver=None, config_path=None):
    artifact, binding, weights = load_package(directory)
    origin = receiver or os.environ.get("WORKBENCH_CANDIDATE_URL", "http://127.0.0.1:8001")
    parsed = urllib.parse.urlsplit(origin)
    require(parsed.scheme == "https" or (parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1", "::1")))
    require(parsed.hostname and parsed.path in ("", "/") and not parsed.query and not parsed.fragment
            and not parsed.username and not parsed.password)
    config_path = Path(config_path) if config_path else Path(__file__).parent / ".candidate.local.json"
    token = os.environ.get("WORKBENCH_CANDIDATE_TOKEN")
    if not token:
        config, _ = read_json(config_path, 4096)
        require(set(config) == {"token"})
        token = config.get("token")
    require(isinstance(token, str) and 32 <= len(token) <= 256 and token.isascii()
            and not any(char.isspace() for char in token))
    opener = urllib.request.build_opener(NoRedirect)
    base = origin.rstrip("/") + "/workbench/" + artifact["submissionId"]

    def request(method, suffix, data=None, binary=False):
        body = data if binary else encoded(data) if data is not None else None
        req = urllib.request.Request(base + suffix, data=body, method=method,
                                     headers={"Authorization": "Bearer " + token,
                                              "Content-Type": "application/octet-stream" if binary else "application/json"})
        try:
            with opener.open(req, timeout=60) as response:
                require(response.status == 200)
                raw = response.read(64 * 1024 + 1)
                require(len(raw) <= 64 * 1024)
                value = json.loads(raw)
                require(isinstance(value, dict))
                return value
        except Exception:
            raise PublishingError("Candidate receiver request failed; check its configuration and availability.") from None

    status = request("GET", "/model")
    if status.get("state") == "model_ready" and status.get("model") == artifact:
        return status
    created = request("POST", "/imports", {"artifact": artifact, "binding": binding})
    import_id = created.get("importId")
    require(valid_id(import_id) and created.get("chunkBytes") == CHUNK_BYTES)
    try:
        with weights.open("rb") as stream:
            for index, chunk in enumerate(iter(lambda: stream.read(CHUNK_BYTES), b"")):
                result = request("PUT", f"/imports/{import_id}/chunks/{index}", chunk, True)
                require(result.get("ok") is True)
        result = request("POST", f"/imports/{import_id}/finalize", {})
        require(result.get("state") == "model_ready" and result.get("model") == artifact)
        return result
    except Exception:
        # A lost finalize response may follow a committed activation. Check first.
        try:
            status = request("GET", "/model")
            if status.get("state") == "model_ready" and status.get("model") == artifact:
                return status
            request("POST", f"/imports/{import_id}/discard", {})
        except Exception:
            pass
        raise

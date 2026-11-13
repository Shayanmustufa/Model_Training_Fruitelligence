"""Outbound dataset receiver. This program never executes model training.

Use .connector.local.json beside this script, --config FILE, or set
WORKBENCH_APP_URL and WORKBENCH_CONNECTOR_TOKEN in the process environment.
Environment settings override the dedicated JSON file. Only the website knows
database credentials. Run with --once for one handoff.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import uuid

CHUNK_BYTES = 1048576
EXTENSIONS = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}


class ConnectorError(Exception):
    """A sanitized operational error, safe to display without credentials."""


def require(value, message="Invalid dataset metadata."):
    if not value:
        raise ConnectorError(message)


def valid_id(value):
    try:
        return isinstance(value, str) and str(uuid.UUID(value)) == value
    except (ValueError, AttributeError):
        return False


def integer(value):
    return isinstance(value, int) and not isinstance(value, bool)


def validate_manifest(manifest):
    require(isinstance(manifest, dict))
    require(manifest.get("version") == 1 and valid_id(manifest.get("draftId")))
    require(integer(manifest.get("revision")) and 0 <= manifest["revision"] <= 9007199254740991)
    varieties = manifest.get("varieties")
    require(isinstance(varieties, list) and 1 <= len(varieties) <= 50)
    ids, names, hashes = {manifest["draftId"]}, set(), set()
    total, count = 0, 0
    for variety in varieties:
        require(isinstance(variety, dict) and valid_id(variety.get("id")))
        require(variety["id"] not in ids)
        ids.add(variety["id"])
        name = variety.get("name")
        require(isinstance(name, str) and not any(ord(c) < 32 or ord(c) == 127 for c in name))
        normalized = " ".join(unicodedata.normalize("NFKC", name).split())
        require(0 < len(normalized.encode("utf-16-le")) // 2 <= 80 and normalized.lower() not in names)
        names.add(normalized.lower())
        images = variety.get("images")
        require(isinstance(images, list) and len(images) > 0)
        for image in images:
            require(isinstance(image, dict) and valid_id(image.get("id")))
            require(image["id"] not in ids)
            ids.add(image["id"])
            require(isinstance(image.get("name"), str) and 0 < len(image["name"]) <= 512)
            require(image.get("type") in EXTENSIONS)
            size, width, height = image.get("size"), image.get("width"), image.get("height")
            require(integer(size) and 0 < size <= 10 * CHUNK_BYTES)
            require(integer(width) and integer(height) and 64 <= width <= 8192 and 64 <= height <= 8192)
            require(width * height <= 25_000_000)
            digest = image.get("sha256")
            require(isinstance(digest, str) and re.fullmatch(r"[a-f0-9]{64}", digest) and digest not in hashes)
            hashes.add(digest)
            count += 1
            total += size
            require(count <= 500 and total <= 200 * CHUNK_BYTES)
    return manifest


def safe_path(root, *parts):
    """Refuse links (including Windows junctions) and anything outside our root."""
    path = root
    require(not root.is_symlink() and not (hasattr(root, "is_junction") and root.is_junction()), "Unsafe dataset directory.")
    for part in parts:
        require(isinstance(part, str) and part not in ("", ".", "..") and "/" not in part and "\\" not in part)
        path = path / part
        require(not path.is_symlink() and not (hasattr(path, "is_junction") and path.is_junction()), "Unsafe dataset directory.")
    require(path.resolve().is_relative_to(root.resolve()), "Unsafe dataset directory.")
    return path


def write_atomic(path, data):
    temporary = path.with_name(path.name + ".writing")
    require(not temporary.is_symlink() and not path.is_symlink(), "Unsafe dataset directory.")
    with temporary.open("wb") as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, path)


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ConnectorError("Website redirects are not accepted.")


class Connector:
    def __init__(self, origin, token, data_dir):
        parsed = urllib.parse.urlsplit(origin)
        require(parsed.scheme in ("http", "https") and parsed.hostname and parsed.path in ("", "/")
                and not parsed.query and not parsed.fragment and not parsed.username and not parsed.password,
                "WORKBENCH_APP_URL must be a website origin.")
        require(parsed.scheme == "https" or parsed.hostname in ("localhost", "127.0.0.1", "::1"),
                "HTTP is allowed only for loopback development.")
        require(isinstance(token, str) and len(token) >= 32 and not any(c.isspace() for c in token),
                "Set a valid WORKBENCH_CONNECTOR_TOKEN.")
        self.origin, self.token = origin.rstrip("/"), token
        original_root = Path(data_dir).absolute()
        # Refuse links in every existing ancestor, before resolve could conceal them.
        for candidate in (original_root, *original_root.parents):
            require(not candidate.is_symlink() and not (hasattr(candidate, "is_junction") and candidate.is_junction()),
                    "Unsafe dataset directory.")
        self.root = original_root
        self.root.mkdir(parents=True, exist_ok=True)
        for name in ("partial", "ready"):
            safe_path(self.root, name).mkdir(exist_ok=True)
        self.opener = urllib.request.build_opener(NoRedirect)
        self.last_heartbeat = 0

    def request(self, method, route, body=None, lease=None, limit=512 * 1024):
        headers = {"Authorization": "Bearer " + self.token, "Accept": "application/json"}
        if lease:
            headers["X-Workbench-Lease"] = lease
        payload = None if body is None else json_bytes(body)
        if payload is not None:
            headers["Content-Type"] = "application/json"
        try:
            request = urllib.request.Request(self.origin + "/api/internal/model-workbench/jobs" + route,
                                             data=payload, headers=headers, method=method)
            with self.opener.open(request, timeout=30) as response:
                require(response.status == 200, "Website request failed.")
                data = response.read(limit + 1)
                require(len(data) <= limit, "Website response exceeded its limit.")
                return data
        except ConnectorError:
            raise
        except Exception:
            raise ConnectorError("Website request failed; check connectivity and connector authorization.") from None

    def api(self, route, body):
        try:
            data = json.loads(self.request("POST", route, body))
            require(isinstance(data, dict))
            return data
        except (ValueError, UnicodeError):
            raise ConnectorError("Website returned invalid metadata.") from None

    def heartbeat(self, job, force=False):
        if force or time.monotonic() - self.last_heartbeat >= 60:
            self.api("/" + job["jobId"] + "/heartbeat", {"leaseId": job["leaseId"]})
            self.last_heartbeat = time.monotonic()

    def image_path(self, directory, variety, image):
        return safe_path(self.root, *directory.relative_to(self.root).parts,
                         "images", variety["id"], image["id"] + "." + EXTENSIONS[image["type"]])

    def verify_ready(self, directory, manifest):
        for variety in manifest["varieties"]:
            for image in variety["images"]:
                path = self.image_path(directory, variety, image)
                require(path.is_file() and path.stat().st_size == image["size"], "Local dataset is incomplete.")
                require(hashlib.sha256(path.read_bytes()).hexdigest() == image["sha256"], "Local dataset checksum mismatch.")

    def download_image(self, job, directory, variety, image):
        output = self.image_path(directory, variety, image)
        output.parent.mkdir(parents=True, exist_ok=True)
        chunk_dir = safe_path(self.root, "partial", job["jobId"], "chunks", image["id"])
        chunk_dir.mkdir(parents=True, exist_ok=True)
        chunk_count = math.ceil(image["size"] / CHUNK_BYTES)
        # A corrupt cached chunk has no trusted independent hash: whole-image
        # verification detects it; clear this image's own known chunks and retry.
        for attempt in range(2):
            digest = hashlib.sha256()
            assembled = output.with_name(output.name + ".writing")
            require(not assembled.is_symlink(), "Unsafe dataset directory.")
            with assembled.open("wb") as handle:
                for index in range(chunk_count):
                    self.heartbeat(job)
                    expected = min(CHUNK_BYTES, image["size"] - index * CHUNK_BYTES)
                    chunk = safe_path(self.root, "partial", job["jobId"], "chunks", image["id"], str(index))
                    if chunk.is_file() and chunk.stat().st_size == expected:
                        data = chunk.read_bytes()
                    else:
                        route = "/" + job["jobId"] + "/images/" + image["id"] + "/chunks/" + str(index)
                        data = self.request("GET", route, lease=job["leaseId"], limit=CHUNK_BYTES)
                        require(len(data) == expected, "Image chunk has an incorrect length.")
                        write_atomic(chunk, data)
                    handle.write(data)
                    digest.update(data)
                handle.flush()
                os.fsync(handle.fileno())
            if digest.hexdigest() == image["sha256"]:
                os.replace(assembled, output)
                return
            assembled.unlink()
            for index in range(chunk_count):
                safe_path(self.root, "partial", job["jobId"], "chunks", image["id"], str(index)).unlink(missing_ok=True)
        raise ConnectorError("Downloaded image checksum mismatch.")

    def once(self):
        if self.retry_pending_receipts():
            return True
        response = self.api("/claim", {})
        require("job" in response)
        job = response["job"]
        if job is None:
            return False
        require(isinstance(job, dict) and valid_id(job.get("jobId")) and valid_id(job.get("leaseId")))
        require(job.get("chunkBytes") == CHUNK_BYTES)
        manifest = validate_manifest(job.get("manifest"))
        require(isinstance(job.get("manifestSha256"), str) and re.fullmatch(r"[a-f0-9]{64}", job["manifestSha256"]))
        fingerprint = {"jobId": job["jobId"], "manifestSha256": job["manifestSha256"], "manifest": manifest}
        partial = safe_path(self.root, "partial", job["jobId"])
        ready = safe_path(self.root, "ready", job["jobId"])
        self.last_heartbeat = 0
        try:
            current = ready if ready.exists() else partial
            current.mkdir(exist_ok=True)
            metadata_path = safe_path(self.root, *current.relative_to(self.root).parts, "manifest.json")
            encoded = json_bytes(fingerprint)
            if metadata_path.exists():
                require(metadata_path.stat().st_size <= 512 * 1024 and metadata_path.read_bytes() == encoded,
                        "Stored dataset does not match the claimed revision.")
            else:
                require(current != ready, "Ready dataset metadata is missing.")
                write_atomic(metadata_path, encoded)
            if current != ready:
                for variety in manifest["varieties"]:
                    for image in variety["images"]:
                        self.download_image(job, partial, variety, image)
                self.verify_ready(partial, manifest)
                write_atomic(safe_path(self.root, "partial", job["jobId"], "receipt-pending.json"),
                             json_bytes({"jobId": job["jobId"], "leaseId": job["leaseId"], "manifestSha256": job["manifestSha256"]}))
                os.replace(partial, ready)
            else:
                self.verify_ready(ready, manifest)
            self.heartbeat(job, force=True)
            # Persist the current lease as well when a completed directory was
            # reclaimed after an earlier lease expired.
            write_atomic(safe_path(self.root, "ready", job["jobId"], "receipt-pending.json"),
                         json_bytes({"jobId": job["jobId"], "leaseId": job["leaseId"], "manifestSha256": job["manifestSha256"]}))
            self.api("/" + job["jobId"] + "/receipt", {"leaseId": job["leaseId"], "manifestSha256": job["manifestSha256"]})
            write_atomic(safe_path(self.root, "ready", job["jobId"], "receipt.json"), json_bytes({"jobId": job["jobId"], "received": True}))
            safe_path(self.root, "ready", job["jobId"], "receipt-pending.json").unlink(missing_ok=True)
            return True
        except Exception:
            try:
                self.api("/" + job["jobId"] + "/failure", {"leaseId": job["leaseId"]})
            except Exception:
                pass
            raise

    def retry_pending_receipts(self):
        """A successful receipt whose response was lost is no longer claimable.

        Resend the durable acknowledgement directly; receipt is idempotent even
        if this lease is expired after a successful prior acknowledgement.
        """
        ready_root = safe_path(self.root, "ready")
        for entry in ready_root.iterdir():
            require(valid_id(entry.name), "Unexpected dataset directory.")
            directory = safe_path(self.root, "ready", entry.name)
            require(directory.is_dir(), "Unexpected dataset directory.")
            pending_path = safe_path(self.root, "ready", entry.name, "receipt-pending.json")
            if not pending_path.exists():
                continue
            metadata_path = safe_path(self.root, "ready", entry.name, "manifest.json")
            require(pending_path.stat().st_size < 4096 and metadata_path.stat().st_size <= 512 * 1024)
            try:
                pending = json.loads(pending_path.read_bytes())
                metadata = json.loads(metadata_path.read_bytes())
                require(isinstance(pending, dict) and isinstance(metadata, dict))
                require(pending.get("jobId") == entry.name and metadata.get("jobId") == entry.name
                        and valid_id(pending.get("leaseId")))
                require(isinstance(pending.get("manifestSha256"), str)
                        and re.fullmatch(r"[a-f0-9]{64}", pending["manifestSha256"])
                        and pending["manifestSha256"] == metadata.get("manifestSha256"))
                manifest = validate_manifest(metadata.get("manifest"))
            except (ValueError, UnicodeError):
                raise ConnectorError("Invalid local receipt metadata.") from None
            self.verify_ready(directory, manifest)
            try:
                self.api("/" + entry.name + "/receipt", {
                    "leaseId": pending["leaseId"], "manifestSha256": pending["manifestSha256"]})
            except ConnectorError:
                # A stale unacknowledged lease may have been reclaimed. Let the
                # ordinary claim path obtain a fresh lease for verified files.
                continue
            write_atomic(safe_path(self.root, "ready", entry.name, "receipt.json"),
                         json_bytes({"jobId": entry.name, "received": True}))
            pending_path.unlink()
            return True
        return False


def read_config(path):
    """Read only the dedicated local connector configuration, never app env files."""
    path = Path(path)
    require(not path.is_symlink() and not (hasattr(path, "is_junction") and path.is_junction()),
            "Unsafe connector configuration file.")
    try:
        require(path.is_file() and path.stat().st_size <= 4096, "Invalid connector configuration file.")
        with path.open("rb") as handle:
            encoded = handle.read(4097)
        require(len(encoded) <= 4096, "Invalid connector configuration file.")
        config = json.loads(encoded)
        require(isinstance(config, dict) and not (set(config) - {"appUrl", "token", "dataDir"}),
                "Invalid connector configuration file.")
        require(all(isinstance(value, str) and value for value in config.values()),
                "Invalid connector configuration file.")
        return config
    except ConnectorError:
        raise
    except Exception:
        raise ConnectorError("Invalid connector configuration file.") from None


def load_settings(config_path=None, environ=None):
    environment = os.environ if environ is None else environ
    default_config = Path(__file__).resolve().parent / ".connector.local.json"
    selected = Path(config_path) if config_path is not None else default_config
    # A broken symlink also counts as an existing attempted configuration.
    config = read_config(selected) if config_path is not None or selected.exists() or selected.is_symlink() else {}
    default_dir = Path(__file__).resolve().parents[1] / ".workbench-runtime"
    return (
        environment.get("WORKBENCH_APP_URL", config.get("appUrl", "http://localhost:3000")),
        environment.get("WORKBENCH_CONNECTOR_TOKEN", config.get("token", "")),
        environment.get("WORKBENCH_DATA_DIR", config.get("dataDir", str(default_dir))),
    )


def main(argv=None):
    parser = argparse.ArgumentParser(description="Pull workbench datasets; does not start training.")
    parser.add_argument("--once", action="store_true", help="Attempt one handoff and exit.")
    parser.add_argument("--config", metavar="FILE", help="Dedicated local JSON configuration; environment values override it.")
    args = parser.parse_args(argv)
    try:
        connector = Connector(*load_settings(args.config))
        delay = 5
        while True:
            try:
                received = connector.once()
                if received:
                    print("Dataset received and verified. External training has not been started.", flush=True)
                if args.once:
                    return 0
                delay = 5 if received else min(60, delay * 2)
            except Exception:
                print("Dataset handoff failed; check website availability, authorization and local storage.", file=sys.stderr, flush=True)
                if args.once:
                    return 1
                delay = min(60, delay * 2)
            time.sleep(delay)
    except KeyboardInterrupt:
        return 0
    except Exception:
        print("Connector configuration failed; check its environment and dataset directory.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

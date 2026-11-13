"""Real HTTP contract tests. No model, cloud, or database is needed."""
import copy
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import struct
import tempfile
import threading
import unittest
import uuid
import zlib

from connector import CHUNK_BYTES, Connector, ConnectorError, load_settings, read_config, validate_manifest


def identifier():
    return str(uuid.uuid4())


def png():
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    header = struct.pack(">IIBBBBB", 64, 64, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress((b"\0" + b"\x11\x22\x33" * 64) * 64)) + chunk(b"IEND", b"")


class Server:
    def __init__(self):
        self.data = png()
        self.token = "test-connector-token-" + "a" * 32
        self.image_id, self.variety_id = identifier(), identifier()
        self.manifest = {"version": 1, "draftId": identifier(), "revision": 3,
                         "varieties": [{"id": self.variety_id, "name": "Aseel", "images": [{
                             "id": self.image_id, "name": "original photo.png", "type": "image/png",
                             "size": len(self.data), "width": 64, "height": 64,
                             "sha256": hashlib.sha256(self.data).hexdigest()}]}]}
        self.job = {"jobId": identifier(), "leaseId": identifier(), "leaseExpiresAt": "2099-01-01T00:00:00Z",
                    "manifest": self.manifest, "manifestSha256": "f" * 64, "chunkBytes": CHUNK_BYTES}
        self.claimable, self.short, self.corrupt = True, False, False
        self.fail_receipt, self.receipts, self.downloads, self.failures = False, 0, 0, 0
        self.lose_committed_receipt = False
        state = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def send(self, status, data):
                self.send_response(status)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def authorize(self):
                if self.headers.get("Authorization") != "Bearer " + state.token:
                    self.send(401, b"denied")
                    return False
                return True

            def do_POST(self):
                if not self.authorize():
                    return
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
                action = self.path.split("/")[-1]
                if action == "claim":
                    self.send(200, json.dumps({"job": state.job if state.claimable else None}).encode())
                    return
                expected_body = {"leaseId": state.job["leaseId"]}
                if action == "receipt":
                    expected_body["manifestSha256"] = state.job["manifestSha256"]
                if body != expected_body:
                    self.send(409, b"stale")
                    return
                if action == "receipt":
                    state.receipts += 1
                    if state.lose_committed_receipt:
                        state.claimable = False
                        state.lose_committed_receipt = False
                        self.send(503, b"response lost")
                        return
                    if state.fail_receipt:
                        self.send(503, b"try again")
                        return
                if action == "failure":
                    state.failures += 1
                self.send(200, b"{}")

            def do_GET(self):
                if not self.authorize():
                    return
                if self.headers.get("X-Workbench-Lease") != state.job["leaseId"]:
                    self.send(409, b"stale")
                    return
                expected = "/api/internal/model-workbench/jobs/" + state.job["jobId"] + "/images/" + state.image_id + "/chunks/"
                if not self.path.startswith(expected) or not self.path[len(expected):].isdigit():
                    self.send(404, b"missing")
                    return
                state.downloads += 1
                index = int(self.path[len(expected):])
                data = state.data[index * CHUNK_BYTES:(index + 1) * CHUNK_BYTES]
                data = data[:-1] if state.short else data
                if state.corrupt:
                    data = b"x" + data[1:]
                self.send(200, data)

        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.http.serve_forever, daemon=True)
        self.thread.start()
        self.origin = "http://127.0.0.1:" + str(self.http.server_port)

    def close(self):
        self.http.shutdown()
        self.http.server_close()
        self.thread.join()


class ConnectorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.server = Server()
        self.connector = Connector(self.server.origin, self.server.token, self.temp.name)

    def tearDown(self):
        self.server.close()
        self.temp.cleanup()

    def ready_image(self):
        return Path(self.temp.name) / "ready" / self.server.job["jobId"] / "images" / self.server.variety_id / (self.server.image_id + ".png")

    def test_exact_dataset_and_manifest(self):
        self.assertTrue(self.connector.once())
        self.assertEqual(self.ready_image().read_bytes(), self.server.data)
        metadata = json.loads((self.ready_image().parents[2] / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(metadata["manifest"], self.server.manifest)
        self.assertEqual(self.server.receipts, 1)

    def test_empty_queue(self):
        self.server.claimable = False
        self.assertFalse(self.connector.once())
        self.assertEqual(self.server.downloads, 0)

    def test_multichunk_original_is_exact(self):
        self.server.data += b"z" * (CHUNK_BYTES + 19)
        image = self.server.manifest["varieties"][0]["images"][0]
        image["size"] = len(self.server.data)
        image["sha256"] = hashlib.sha256(self.server.data).hexdigest()
        self.assertTrue(self.connector.once())
        self.assertEqual(self.ready_image().read_bytes(), self.server.data)
        self.assertEqual(self.server.downloads, 2)

    def test_invalid_token(self):
        connector = Connector(self.server.origin, "wrong-token-" + "x" * 32, self.temp.name)
        with self.assertRaises(ConnectorError):
            connector.once()
        self.assertEqual(self.server.downloads, 0)

    def test_short_chunk_preserves_partial(self):
        self.server.short = True
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertFalse(self.ready_image().exists())
        self.assertEqual(self.server.receipts, 0)
        self.server.short = False
        self.assertTrue(self.connector.once())

    def test_corrupt_chunk_rejected_and_retry(self):
        self.server.corrupt = True
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertEqual(self.server.downloads, 2)
        self.assertEqual(self.server.receipts, 0)
        self.server.corrupt = False
        self.assertTrue(self.connector.once())

    def test_lost_receipt_new_lease_reuses_verified_ready(self):
        self.server.fail_receipt = True
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertTrue(self.ready_image().exists())
        self.assertTrue((self.ready_image().parents[2] / "receipt-pending.json").exists())
        self.server.fail_receipt = False
        self.server.job["leaseId"] = identifier()
        self.assertTrue(Connector(self.server.origin, self.server.token, self.temp.name).once())
        self.assertEqual(self.server.downloads, 1)
        self.assertEqual(self.server.receipts, 2)
        self.assertTrue(self.connector.once())
        self.assertEqual(self.server.downloads, 1)

    def test_successful_receipt_response_lost_no_longer_claimable(self):
        self.server.lose_committed_receipt = True
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertFalse(self.server.claimable)
        self.assertTrue(Connector(self.server.origin, self.server.token, self.temp.name).once())
        self.assertEqual(self.server.receipts, 2)
        self.assertEqual(self.server.downloads, 1)
        self.assertFalse(self.connector.once())
        self.assertEqual(self.server.downloads, 1)

    def test_tampered_ready_never_acknowledged(self):
        self.connector.once()
        self.ready_image().write_bytes(b"x" * len(self.server.data))
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertEqual(self.server.receipts, 1)

    def test_changed_manifest_refuses_cached_data(self):
        self.connector.once()
        self.server.manifest["revision"] += 1
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertEqual(self.server.receipts, 1)

    def test_path_traversal_in_id_rejected(self):
        self.server.job["jobId"] = "../../outside"
        with self.assertRaises(ConnectorError):
            self.connector.once()
        self.assertEqual(self.server.downloads, 0)

    def test_user_filename_is_never_used_as_path(self):
        self.server.manifest["varieties"][0]["images"][0]["name"] = "../../original.png"
        self.assertTrue(self.connector.once())
        self.assertTrue(self.ready_image().exists())
        self.assertFalse((Path(self.temp.name) / "original.png").exists())

    def test_manifest_limits_and_duplicate_labels(self):
        manifest = copy.deepcopy(self.server.manifest)
        manifest["varieties"].append({"id": identifier(), "name": " ASEEL ", "images": []})
        with self.assertRaises(ConnectorError):
            validate_manifest(manifest)
        manifest = copy.deepcopy(self.server.manifest)
        manifest["varieties"][0]["images"][0]["width"] = True
        with self.assertRaises(ConnectorError):
            validate_manifest(manifest)

    def test_origin_does_not_allow_credentials_remote_http_or_paths(self):
        for origin in ("http://example.com", "https://user:secret@example.com", "https://example.com/path", "https://example.com/#fragment"):
            with self.subTest(origin=origin), self.assertRaises(ConnectorError):
                Connector(origin, self.server.token, self.temp.name)

    def test_offline_is_sanitized(self):
        connector = Connector("http://127.0.0.1:1", self.server.token, self.temp.name)
        with self.assertRaises(ConnectorError) as caught:
            connector.once()
        self.assertNotIn(self.server.token, str(caught.exception))
        self.assertNotIn("127.0.0.1", str(caught.exception))

    def test_existing_chunks_resume_without_download(self):
        job_id = self.server.job["jobId"]
        partial = Path(self.temp.name) / "partial" / job_id
        chunks = partial / "chunks" / self.server.image_id
        chunks.mkdir(parents=True)
        (chunks / "0").write_bytes(self.server.data)
        self.assertTrue(self.connector.once())
        self.assertEqual(self.server.downloads, 0)

    def test_config_rejects_malformed_unknown_fields_and_oversized(self):
        path = Path(self.temp.name) / "connector.json"
        for encoded in (b"not JSON", b"[]", b'{"DATABASE_URL":"secret"}', b'{"token":123}', b"x" * 4097):
            with self.subTest(encoded=encoded[:40]):
                path.write_bytes(encoded)
                with self.assertRaises(ConnectorError):
                    read_config(path)

    def test_environment_overrides_dedicated_config(self):
        path = Path(self.temp.name) / "connector.json"
        path.write_text(json.dumps({"appUrl": self.server.origin, "token": self.server.token,
                                   "dataDir": str(Path(self.temp.name) / "configured")}), encoding="utf-8")
        self.assertEqual(load_settings(path, {}),
                         (self.server.origin, self.server.token, str(Path(self.temp.name) / "configured")))
        overrides = {"WORKBENCH_APP_URL": "http://localhost:4000", "WORKBENCH_CONNECTOR_TOKEN": "env-token-" + "b" * 32,
                     "WORKBENCH_DATA_DIR": str(Path(self.temp.name) / "environment")}
        self.assertEqual(load_settings(path, overrides), tuple(overrides.values()))


if __name__ == "__main__":
    unittest.main()

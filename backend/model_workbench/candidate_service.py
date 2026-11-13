"""Run one worker: python -m uvicorn backend.model_workbench.candidate_service:app --host 127.0.0.1 --port 8001"""
from __future__ import annotations
import hmac
import os
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from .candidate_receiver import CandidateError, CandidateStore, CHUNK_BYTES, MAX_IMAGE, strict_json


async def read_bounded(request, limit):
    length = request.headers.get("content-length")
    if length is not None:
        try:
            if int(length) < 0 or int(length) > limit:
                raise CandidateError("request_size", 413)
        except ValueError:
            raise CandidateError("request_size", 413) from None
    data = bytearray()
    async for block in request.stream():
        if len(data) + len(block) > limit:
            raise CandidateError("request_size", 413)
        data.extend(block)
    return bytes(data)


def load_token():
    token = os.environ.get("WORKBENCH_CANDIDATE_TOKEN", "")
    if not token:
        path = Path(__file__).parent / ".candidate.local.json"
        try:
            if path.is_file() and not path.is_symlink() and path.stat().st_size <= 4096:
                config = strict_json(path.read_bytes())
                token = config.get("token", "") if isinstance(config, dict) else ""
        except (CandidateError, OSError):
            return ""
    return token if isinstance(token, str) and 32 <= len(token) <= 1024 and token.isascii() else ""


def create_app(store=None, token=None):
    application = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    candidate_token = load_token() if token is None else token
    candidate_store = store or CandidateStore(os.environ.get("WORKBENCH_CANDIDATE_DIR") or
                                              Path(__file__).parents[1] / ".workbench-runtime" / "candidates")

    @application.middleware("http")
    async def authorize(request, call_next):
        if not candidate_token or len(candidate_token) < 32:
            response = JSONResponse({"code": "candidate_not_configured"}, status_code=503)
        elif not hmac.compare_digest(request.headers.get("authorization", "").encode(), ("Bearer " + candidate_token).encode()):
            response = JSONResponse({"code": "unauthorized"}, status_code=401)
        else:
            try:
                response = await call_next(request)
            except Exception:
                response = JSONResponse({"code": "candidate_unavailable"}, status_code=503)
        response.headers["Cache-Control"] = "no-store, private"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @application.exception_handler(CandidateError)
    async def candidate_error(_request, exc):
        return JSONResponse({"code": exc.code}, status_code=exc.status)

    @application.post("/workbench/{job}/imports")
    async def create(job: str, request: Request):
        body = strict_json(await read_bounded(request, 64 * 1024))
        if not isinstance(body, dict) or set(body) != {"artifact", "binding"}:
            raise CandidateError("invalid_artifact")
        return await run_in_threadpool(candidate_store.create, job, body["artifact"], body["binding"])

    @application.put("/workbench/{job}/imports/{import_id}/chunks/{index}")
    async def chunk(job: str, import_id: str, index: int, request: Request):
        return await run_in_threadpool(candidate_store.put_chunk, job, import_id, index, await read_bounded(request, CHUNK_BYTES))

    @application.post("/workbench/{job}/imports/{import_id}/finalize")
    async def finalize(job: str, import_id: str, request: Request):
        await read_bounded(request, 1024)
        return await run_in_threadpool(candidate_store.finalize, job, import_id)

    @application.post("/workbench/{job}/imports/{import_id}/discard")
    async def discard(job: str, import_id: str, request: Request):
        await read_bounded(request, 1024)
        return await run_in_threadpool(candidate_store.discard, job, import_id)

    @application.get("/workbench/{job}/model")
    async def status(job: str):
        return await run_in_threadpool(candidate_store.status, job)

    @application.post("/workbench/{job}/classify")
    async def classify(job: str, request: Request, modelId: str):
        return await run_in_threadpool(candidate_store.classify, job, modelId, await read_bounded(request, MAX_IMAGE))

    return application


app = create_app()

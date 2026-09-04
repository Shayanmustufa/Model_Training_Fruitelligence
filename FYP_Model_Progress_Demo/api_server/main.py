"""
Agrovisoon — Date Variety Classifier API
FastAPI inference server for ResNet-50 Fold 2 checkpoint.

Local:  uvicorn main:app --reload --port 8000
Render: auto-started via Procfile
"""

from __future__ import annotations

import io
import os
import json
import datetime
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Dict, Any

import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image, UnidentifiedImageError
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from profile_store import save_profile, load_profile
from fastapi.middleware.cors import CORSMiddleware

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("classifier")

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
CLASS_NAMES = ["Ajwa", "Amber", "Kalmi", "Mabroom", "Mazafati", "Rabbi", "Sagai", "Zahedi"]
NUM_CLASSES = len(CLASS_NAMES)

# Inference transform — must match training preprocessing exactly
INFERENCE_TRANSFORM = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

# ---------------------------------------------------------------------------
# Model resolution helpers
# ---------------------------------------------------------------------------

def _local_checkpoint_path() -> Path | None:
    """
    Returns the local .pth path relative to this file's location
    (works when running locally from the api_server/ directory).
    """
    here = Path(__file__).parent
    candidate = here.parent / "ResNet50" / "Fold_2" / "resnet50_fold2_finetuned_best.pth"
    if candidate.exists():
        log.info("Local checkpoint found: %s", candidate)
        return candidate
    return None


def _download_from_gdrive(gdrive_id: str, dest: Path) -> Path:
    """
    Downloads the checkpoint from Google Drive using gdown.
    Requires GDRIVE_MODEL_ID env var to be set.
    """
    try:
        import gdown  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "gdown is not installed. Add 'gdown' to requirements.txt."
        ) from exc

    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://drive.google.com/uc?id={gdrive_id}"
    log.info("Downloading checkpoint from Google Drive → %s", dest)
    gdown.download(url, str(dest), quiet=False)
    if not dest.exists():
        raise RuntimeError("Google Drive download failed — file not found after download.")
    return dest


def resolve_checkpoint() -> Path:
    """
    Resolves the checkpoint path:
    1. Local file (relative sibling directory) — used in local dev
    2. MODEL_PATH env var — explicit override
    3. Download from Google Drive using GDRIVE_MODEL_ID env var — used on Render
    """
    # Env var override (highest priority)
    env_path = os.getenv("MODEL_PATH")
    if env_path:
        p = Path(env_path)
        if p.exists():
            log.info("Using MODEL_PATH env override: %s", p)
            return p
        raise FileNotFoundError(f"MODEL_PATH set to '{env_path}' but file not found.")

    # Local file next to this server
    local = _local_checkpoint_path()
    if local:
        return local

    # Google Drive download (Render / cloud)
    gdrive_id = os.getenv("GDRIVE_MODEL_ID")
    if gdrive_id:
        cache_dir = Path(os.getenv("MODEL_CACHE_DIR", "/tmp/agrovisoon_model"))
        dest = cache_dir / "resnet50_fold2_finetuned_best.pth"
        if dest.exists():
            log.info("Using cached download: %s", dest)
            return dest
        return _download_from_gdrive(gdrive_id, dest)

    raise FileNotFoundError(
        "Cannot locate model checkpoint. Set MODEL_PATH or GDRIVE_MODEL_ID env var."
    )

# ---------------------------------------------------------------------------
# MobileNetV4 Gate Resolution & Builder
# ---------------------------------------------------------------------------

def resolve_gate_assets() -> tuple[Path | None, Path | None, float]:
    """
    Resolves MobileNetV4 Gate checkpoint, ONNX model, and calibrated threshold.
    """
    here = Path(__file__).parent
    gate_dir = here.parent / "Gate"

    # 1. Calibrated Threshold
    t_gate = 0.0100  # Default calibrated threshold
    config_path = Path(os.getenv("GATE_CONFIG_PATH", str(gate_dir / "gate_config.json")))
    if config_path.exists():
        try:
            with open(config_path, "r") as f:
                cfg = json.load(f)
            t_gate = float(cfg.get("calibrated_threshold", 0.0100))
            log.info("Loaded calibrated gate threshold: %.4f", t_gate)
        except Exception as e:
            log.warning("Could not read gate_config.json: %s", e)

    # 2. PyTorch Checkpoint
    pth_path = Path(os.getenv("GATE_MODEL_PATH", str(gate_dir / "mobilenetv4_gate_best.pth")))
    resolved_pth = pth_path if pth_path.exists() else None

    # 3. ONNX Model
    onnx_path = Path(os.getenv("GATE_ONNX_PATH", str(gate_dir / "mobilenetv4_gate.onnx")))
    resolved_onnx = onnx_path if onnx_path.exists() else None

    return resolved_pth, resolved_onnx, t_gate


def build_gate_model(pth_path: Path | None, onnx_path: Path | None, device: torch.device):
    """
    Builds the MobileNetV4 gate model.
    Prefers PyTorch checkpoint (timm), falls back to ONNX Runtime.
    """
    # 1. Try PyTorch + timm first
    if pth_path is not None:
        try:
            import timm
            model = timm.create_model("mobilenetv4_conv_small.e2400_r224_in1k", pretrained=False, num_classes=2)
            ckpt = torch.load(pth_path, map_location=device, weights_only=False)
            model.load_state_dict(ckpt["model_state"] if "model_state" in ckpt else ckpt)
            model.to(device)
            model.eval()
            log.info("MobileNetV4 Gate loaded via PyTorch (timm) from %s", pth_path)
            return {"type": "pytorch", "model": model}
        except Exception as e:
            log.warning("Failed to load PyTorch gate (%s). Attempting ONNX fallback...", e)

    # 2. Fallback to ONNX Runtime
    if onnx_path is not None:
        try:
            import onnxruntime as ort
            providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if device.type == "cuda" else ["CPUExecutionProvider"]
            session = ort.InferenceSession(str(onnx_path), providers=providers)
            log.info("MobileNetV4 Gate loaded via ONNX Runtime from %s", onnx_path)
            return {"type": "onnx", "model": session}
        except Exception as e:
            log.error("Failed to load ONNX gate: %s", e)

    log.warning("No Gate model available. Gate will pass all images through.")
    return None

# ---------------------------------------------------------------------------
# Model builder
# ---------------------------------------------------------------------------

def build_model(checkpoint_path: Path, device: torch.device) -> nn.Module:
    """
    Reconstructs the exact ResNet-50 architecture used during training
    and loads the saved weights.
    """
    model = models.resnet50(weights=None)

    # Recreate the same Sequential FC head (Identity + Linear) as in training
    in_features = model.fc.in_features
    model.fc = nn.Sequential(
        nn.Identity(),
        nn.Linear(in_features, NUM_CLASSES),
    )

    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
    model.load_state_dict(checkpoint["model_state_dict"])
    model.to(device)
    model.eval()

    val_acc = checkpoint.get("val_accuracy", "N/A")
    epoch = checkpoint.get("epoch", "N/A")
    log.info(
        "Model loaded — fold=%s epoch=%s val_accuracy=%.2f%%",
        checkpoint.get("fold", "?"),
        epoch,
        val_acc if isinstance(val_acc, float) else 0.0,
    )
    return model

# ---------------------------------------------------------------------------
# App state
# ---------------------------------------------------------------------------

app_state: Dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load models once at startup; release on shutdown."""
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    log.info("Device: %s", device)

    # 1. Load Variety Classifier (ResNet-50)
    checkpoint_path = resolve_checkpoint()
    variety_model = build_model(checkpoint_path, device)
    app_state["model"] = variety_model
    app_state["device"] = device

    # 2. Load MobileNetV4 Date Verification Gate
    pth_path, onnx_path, t_gate = resolve_gate_assets()
    gate_data = build_gate_model(pth_path, onnx_path, device)
    app_state["gate"] = gate_data
    app_state["t_gate"] = t_gate

    log.info("Classifier ready — Gate threshold=%.4f, serving %d classes: %s", t_gate, NUM_CLASSES, CLASS_NAMES)
    yield
    app_state.clear()
    log.info("Models unloaded.")

# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Agrovisoon Date Variety Classifier",
    description="ResNet-50 Fold 2 — 8-class date variety classification",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow Next.js dev server and Vercel deployments
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://*.vercel.app",
        # Add your specific Vercel domain below after deploying:
        # "https://agrovision-app.vercel.app",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    """Health check — used by Render and proxy."""
    return {
        "status": "ok",
        "model_loaded": "model" in app_state,
        "classes": CLASS_NAMES,
    }


# ---------------------------------------------------------------------------
# Non-Date Detection & Out-of-Distribution (OOD) Filtering
# ---------------------------------------------------------------------------
NON_DATE_CONFIDENCE_THRESHOLD = 45.0  # Threshold in percentage (0 - 100)


def is_date_image(
    probabilities: torch.Tensor,
    confidence_pct: float,
    entropy_threshold: float = 2.0,
) -> tuple[bool, str | None]:
    """
    Determines whether the input image is a recognized date fruit.

    Logic:
    1. Confidence threshold: If top-1 confidence < 45%, the image is flagged as OOD / non-date.
    2. Shannon entropy: High entropy indicates uniform uncertainty across all classes (non-date).
    3. Extensibility: Replace or supplement with a dedicated binary classifier or CLIP zero-shot score.

    Returns:
        (is_date: bool, reason: str | None)
    """
    # Non-date checking logic commented out as requested
    """
    # 1. Top-1 Confidence Check
    if confidence_pct < NON_DATE_CONFIDENCE_THRESHOLD:
        return (
            False,
            f"Prediction confidence ({confidence_pct:.1f}%) is below the minimum date variety threshold ({NON_DATE_CONFIDENCE_THRESHOLD}%)."
        )

    # 2. Shannon Entropy Check (high entropy indicates uniform confusion / non-date)
    probs_clamped = torch.clamp(probabilities, min=1e-7)
    entropy = -torch.sum(probs_clamped * torch.log(probs_clamped)).item()

    if entropy > entropy_threshold:
        return (
            False,
            f"High prediction entropy detected ({entropy:.2f}). Features do not match date varieties."
        )
    """

    return (True, None)


@app.post("/classify")
async def classify(image: UploadFile = File(...)):
    """
    Classify an uploaded date image.

    Returns:
        {
            "variety": "Ajwa",
            "confidence": 97.57,
            "all_probabilities": { "Ajwa": 97.57, "Amber": 0.21, ... },
            "is_date": true,
            "non_date_reason": null
        }
    """
    model: nn.Module = app_state.get("model")
    device: torch.device = app_state.get("device")

    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded yet. Try again shortly.")

    # ── Read and validate image ────────────────────────────────────────────
    content = await image.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        pil_image = Image.open(io.BytesIO(content)).convert("RGB")
    except UnidentifiedImageError:
        raise HTTPException(status_code=400, detail="Could not decode image. Upload a valid JPG/PNG/WebP.")

    # ── Preprocess ────────────────────────────────────────────────────────
    tensor = INFERENCE_TRANSFORM(pil_image).unsqueeze(0).to(device)

    # ── Stage 1: MobileNetV4 Date Verification Gate ─────────────────────────
    gate_data = app_state.get("gate")
    t_gate = app_state.get("t_gate", 0.0100)
    p_date = 1.0  # Default if gate is disabled

    if gate_data is not None:
        if gate_data["type"] == "pytorch":
            gate_model = gate_data["model"]
            with torch.no_grad():
                gate_logits = gate_model(tensor)
                gate_probs = torch.softmax(gate_logits, dim=1).squeeze(0)
                p_date = float(gate_probs[1].item())
        elif gate_data["type"] == "onnx":
            gate_session = gate_data["model"]
            import numpy as np
            tensor_np = tensor.cpu().numpy()
            gate_out = gate_session.run(None, {"input": tensor_np})[0][0]
            exp_l = np.exp(gate_out - np.max(gate_out))
            gate_probs = exp_l / np.sum(exp_l)
            p_date = float(gate_probs[1])

        # Early rejection if image fails gate verification
        if p_date < t_gate:
            log.info("Image rejected by Gate: P(Date)=%.4f < T_gate=%.4f", p_date, t_gate)
            return {
                "variety": None,
                "confidence": 0.0,
                "all_probabilities": None,
                "is_date": False,
                "p_date": round(p_date * 100, 2),
                "t_gate": round(t_gate * 100, 2),
                "message": "Please Enter a Correct Date Image.",
                "non_date_reason": "The uploaded image does not appear to be a recognized date fruit (verified by MobileNetV4 gate).",
            }

    # ── Stage 2: ResNet-50 Variety Classification ───────────────────────────
    with torch.no_grad():
        outputs = model(tensor)
        probabilities = torch.softmax(outputs, dim=1).squeeze(0)

    confidence_val, predicted_idx = probabilities.max(dim=0)
    predicted_class = CLASS_NAMES[predicted_idx.item()]
    confidence_pct = round(confidence_val.item() * 100, 2)

    all_probs = {
        name: round(prob.item() * 100, 2)
        for name, prob in zip(CLASS_NAMES, probabilities)
    }

    return {
        "variety": predicted_class,
        "confidence": confidence_pct,
        "all_probabilities": all_probs,
        "is_date": True,
        "p_date": round(p_date * 100, 2),
        "t_gate": round(t_gate * 100, 2),
        "message": f"Successfully identified {predicted_class} date.",
        "non_date_reason": None,
    }


# ---------------------------------------------------------------------------
# Health Profile Endpoints
# ---------------------------------------------------------------------------

class UserProfile(BaseModel):
    """Schema for the user health questionnaire (FYP-Work.docx)."""
    country: str = ""
    diabetes: bool = False
    hypertension: bool = False
    anemia: bool = False
    constipation: bool = False
    weight_management: bool = False


@app.post("/profile", status_code=200)
async def post_profile(profile: UserProfile):
    """Save the user's health questionnaire answers to a local JSON file."""
    # Data persistence to JSON commented out as requested
    # save_profile(profile.model_dump())
    return {"status": "persistence_disabled"}


@app.get("/profile")
async def get_profile():
    """Return the saved health questionnaire answers, or an empty profile if none exist."""
    # Data loading from JSON commented out as requested
    # data = load_profile()
    # if data is None:
    #     return JSONResponse(content={"exists": False})
    # return JSONResponse(content={"exists": True, **data})
    return JSONResponse(content={"exists": False})


class SubscribeRequest(BaseModel):
    email: str


@app.post("/subscribe", status_code=200)
async def post_subscribe(req: SubscribeRequest):
    """Save newsletter subscriber email to local JSON and text files."""
    email = req.email.strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")

    here = Path(__file__).parent
    json_path = here / "subscribers.json"
    txt_path = here / "subscribers.txt"
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    subscribers = []
    if json_path.exists():
        try:
            subscribers = json.loads(json_path.read_text(encoding="utf-8"))
            if not isinstance(subscribers, list):
                subscribers = []
        except Exception:
            subscribers = []

    existing = any(
        isinstance(item, dict) and item.get("email") == email
        for item in subscribers
    )

    if not existing:
        subscribers.append({"email": email, "subscribedAt": now_iso})
        json_path.write_text(json.dumps(subscribers, indent=2, ensure_ascii=False), encoding="utf-8")
        with open(txt_path, "a", encoding="utf-8") as f:
            f.write(f"[{now_iso}] {email}\n")

    # Cloud Google Sheet Webhook Sync (optional fallback)
    webhook_url = os.environ.get("GOOGLE_SHEET_WEBHOOK_URL")
    if webhook_url:
        try:
            import urllib.request
            payload = json.dumps({
                "email": email,
                "timestamp": now_iso,
                "source": "FastAPI Backend Direct",
            }).encode("utf-8")
            h_req = urllib.request.Request(
                webhook_url,
                data=payload,
                headers={"Content-Type": "text/plain;charset=utf-8"},
            )
            urllib.request.urlopen(h_req, timeout=5)
        except Exception as exc:
            log.warning("Google Sheet webhook forward failed: %s", exc)

    return {
        "status": "ok",
        "message": "Thank you! You are subscribed.",
        "email": email,
    }


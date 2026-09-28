---
name: Render RAM reduction
overview: Cut Render RAM by running the date-verification gate as ONNX-only (no timm / second PyTorch graph), freeing leftover checkpoint tensors after load, and sending a 224×224 JPEG from the browser so the server never decodes full-resolution uploads.
todos:
  - id: onnx-gate
    content: ONNX-only gate load, drop timm path/dep, resolve ONNX via local/env/gdown, health reports gate status
    status: done
  - id: ram-hygiene
    content: Delete checkpoint after load, drop upload bytes, exif_transpose, 2MB cap, torch threads=1, single worker
    status: done
  - id: client-224
    content: Canvas/createImageBitmap stretch to 224x224 JPEG in handleClassify; keep full-res preview
    status: done
  - id: gate-asset
    content: Ensure mobilenetv4_gate.onnx exists for Render (commit or GDRIVE_GATE_ONNX_ID)
    status: done
isProject: false
---

# Render RAM reduction (ONNX gate + 224×224 uploads)

## Why it crashes

Render free tier is ~512 MB. The process currently pays for:

- **PyTorch + torchvision** (unavoidable while ResNet-50 stays in PyTorch)
- **ResNet-50 weights** (~90 MB on disk; extra copies if the checkpoint dict is not deleted after `load_state_dict`)
- **Peak request RAM** from `await image.read()` + PIL decode of phone photos (often 3–12 MB compressed, 20–80+ MB uncompressed RGB)
- **Optional explosion:** [`build_gate_model`](FYP_Model_Progress_Demo/api_server/main.py) prefers **timm + a second PyTorch MobileNetV4**, and `requirements.txt` installs **timm and onnxruntime**. You chose **ONNX-only gate**.

Idle RAM after this work: PyTorch + one ResNet-50 + one small ONNX Runtime session. Request RAM: decode a ~20–40 KB 224×224 JPEG, not a 12 MP photo.

```mermaid
flowchart LR
  browser["Browser preview full image"]
  canvas["Canvas stretch 224x224 JPEG"]
  nextProxy["Next.js POST /api/classify"]
  fastapi["FastAPI"]
  gate["ONNX gate"]
  resnet["ResNet-50 PyTorch"]
  browser --> canvas --> nextProxy --> fastapi
  fastapi --> gate
  gate -->|"P_date >= T_gate"| resnet
  gate -->|"reject"| jsonReject["is_date false"]
  resnet --> jsonOk["variety JSON"]
```

## 1. Gate: ONNX only, never a second PyTorch model

**Files:** [`FYP_Model_Progress_Demo/api_server/main.py`](FYP_Model_Progress_Demo/api_server/main.py), [`FYP_Model_Progress_Demo/api_server/requirements.txt`](FYP_Model_Progress_Demo/api_server/requirements.txt)

- Rewrite `build_gate_model` to load **only** ONNX Runtime with `providers=["CPUExecutionProvider"]` (no CUDA list).
- Delete the `timm.create_model` / `torch.load` gate path entirely.
- Remove **timm** from `requirements.txt`. Keep `onnxruntime`.
- Resolve ONNX like the classifier checkpoint: local [`FYP_Model_Progress_Demo/Gate/mobilenetv4_gate.onnx`](FYP_Model_Progress_Demo/Gate) (code already looks here), then `GATE_ONNX_PATH`, then optional `GDRIVE_GATE_ONNX_ID` into `MODEL_CACHE_DIR`.
- Keep `gate_config.json` for `calibrated_threshold`.
- `/health` should report `gate: "onnx" | "missing"` so a silent pass-through is obvious.

**Asset you must have:** the repo currently has **only** [`gate_config.json`](FYP_Model_Progress_Demo/Gate/gate_config.json) — no `.onnx` / `.pth`. Before Render stays gated, add the ONNX file (commit if small, or Google Drive ID). If you still only have a `.pth` locally, export once on your machine (`torch` + `timm` locally, **not** on Render) to `mobilenetv4_gate.onnx` with input name `input` shape `[1,3,224,224]` so existing `session.run(None, {"input": tensor_np})` keeps working.

If ONNX is missing at startup, log a warning and pass all images to ResNet-50 (same as today), rather than crashing boot.

## 2. Free large tensors already sitting in RAM

Still in [`main.py`](FYP_Model_Progress_Demo/api_server/main.py) `build_model` / `lifespan` / `classify`:

- After `model.load_state_dict(checkpoint["model_state_dict"])`, **`del checkpoint`** and `gc.collect()` so the extra weight copy is not retained.
- In `classify`: after `Image.open(io.BytesIO(content))`, drop `content` (`del content`) so the raw upload is not held through inference.
- Apply `ImageOps.exif_transpose` then convert RGB (correct orientation for leftover full-size uploads).
- Cap uploads (e.g. **reject > 2 MB**) so a client that skips resize cannot dump a 20 MB file into RAM. 224×224 JPEG will be well under this.
- `torch.set_num_threads(1)` at startup (fewer OpenMP copies on a 512 MB box).
- Confirm start command stays **one worker** ([`render.yaml`](FYP_Model_Progress_Demo/api_server/render.yaml) / Procfile): extra uvicorn workers multiply the whole model footprint.

Keep ResNet-50 in PyTorch. Do not load `resnet50_fold2_head_best.pth`.

## 3. Client: send 224×224, keep full-res preview

**Files:** [`agrovision-app/src/components/sections/AIClassifierDemo.tsx`](agrovision-app/src/components/sections/AIClassifierDemo.tsx) (new small helper in `src/lib/` if it stays clean)

Today `handleClassify` does `form.append("image", rawFile, rawFile.name)` — the original file.

- Keep `uploadedImage` / `rawFile` for the on-page preview.
- Before fetch, **stretch** (not center-crop) to **224×224** so it matches training `transforms.Resize((224, 224))` in `INFERENCE_TRANSFORM`.
- Prefer `createImageBitmap(file, { resizeWidth: 224, resizeHeight: 224, resizeQuality: "high", imageOrientation: "from-image" })` then canvas `toBlob("image/jpeg", 0.9)`. Fallback: `Image` + canvas; if that fails, send original (server still resizes and enforces the 2 MB cap).
- Append as `image` with a name like `inference.jpg`.
- Do **not** change the Next.js proxy ([`agrovision-app/src/app/api/classify/route.ts`](agrovision-app/src/app/api/classify/route.ts)); it already forwards FormData.

Server still runs `Resize((224, 224))` so local/API clients that skip the canvas remain correct.

## 4. What this will not fix

PyTorch itself is still the largest resident set. If Render still OOM **on boot before any upload**, the next step is exporting **ResNet-50 to ONNX** and dropping torch — out of scope unless this pass is not enough.

## 5. Verify

- Local: classify with a large phone photo; Network tab shows ~20–50 KB JPEG, UI still shows original preview.
- Gate reject still returns `is_date: false` with existing frontend handling.
- Render logs: ResNet loaded, gate `onnx`, no `timm` import; `/health` shows both.
- After deploy, watch Render memory during cold start and one classify.
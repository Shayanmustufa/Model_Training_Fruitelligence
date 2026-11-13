# Candidate model artifact contract

The Phase 3 workbench accepts two files inside the authenticated Model demo:
one JSON metadata file and one `.safetensors` state dictionary. It supports
MobileViT-S (`timm==1.0.29`) and EfficientNetV2-S (`torchvision==0.28.0`), each
with a classifier head matching the exact ordered classes in a received
submission. Training and accuracy evaluation are
external. A successful import proves compatibility, not accuracy.

## Metadata version 1

```json
{
  "version": 1,
  "modelId": "c2b46ccb-d8db-4628-8bd8-a4adc08a18fe",
  "submissionId": "cb36403e-945c-4c23-9763-6f742519b1ac",
  "revision": 3,
  "manifestSha256": "REPLACE_WITH_THE_SUBMISSION_MANIFEST_SHA256",
  "architecture": "mobilevit_s",
  "architectureVersion": "timm-1.0.29",
  "format": "safetensors",
  "classCount": 2,
  "classes": [
    { "id": "f3afc0aa-3731-4890-a806-aa5d2c8dd11f", "name": "Ajwa" },
    { "id": "875d58ee-ae68-4959-b023-c21bb2df3df8", "name": "Rabbi" }
  ],
  "inputSize": 224,
  "resizeMode": "stretch",
  "normalization": "imagenet",
  "weightsBytes": 1,
  "weightsSha256": "REPLACE_WITH_THE_WEIGHTS_SHA256"
}
```

This is a shape example, not an importable artifact. Replace all IDs, revision,
hashes, byte count and labels with real values. Use a new model UUID for every
model version. Obtain the submission ID, revision, manifest hash and ordered
class IDs/names from the connector's delivered manifest and receipt; do not copy
the current editable browser draft. Preserve names exactly, including Unicode.
The public classifier's eight classes are never appended automatically.

The weights file must be a plain tensor state dictionary exported using
`safetensors.torch.save_file`, matching its supported constructor's exact keys,
shapes and dtypes.

| Architecture | Version | Constructor / output head | Resize mode | Maximum weights |
| --- | --- | --- | --- | --- |
| `mobilevit_s` | `timm-1.0.29` | `timm.create_model("mobilevit_s", pretrained=False, num_classes=classCount)` | `stretch` | 64 MiB |
| `torchvision.efficientnet_v2_s` | `torchvision-0.28.0` | `torchvision.models.efficientnet_v2_s(weights=None)`, replace `classifier[1]` with `torch.nn.Linear(in_features, classCount)` | `aspectfit-blackpad` | 128 MiB |

Pickle checkpoints, optimizer state, arbitrary architectures and executable
model objects are unsupported. Model weights travel
in 1 MiB chunks directly through the authorized website proxy to local disk;
they are never staged in the dataset's Neon tables.

`inputSize` is initially restricted to 224. `normalization` is either
`imagenet` (mean 0.485/0.456/0.406 and standard deviation 0.229/0.224/0.225)
or `none` (RGB values scaled to 0–1). MobileViT uses EXIF orientation, RGB conversion
and bilinear resize to 224×224. EfficientNet requires `imagenet` and uses the
shared [standardize helper](../../backend/model_workbench/preparation/images.py):
EXIF transpose, transparency composited onto black, RGB conversion, then
`ImageOps.pad` with LANCZOS, black padding and centering `(0.5, 0.5)`. Its metadata
mode `aspectfit-blackpad` maps to the preparation configuration
`aspect_fit_lanczos_black_pad`. The preparation helper belongs to the coordinated
pipeline increment and must be present for EfficientNet inference.

Supply date photographs: this initial candidate contract
has no date/non-date gate, so its probabilities are conditional on the supplied
image belonging to a submitted class.

## Import and activation

The website independently checks enabled administrator access, submission
ownership and verified dataset receipt before every candidate operation. It
derives an immutable binding from the saved submission and compares it with the
artifact. Image-byte cleanup after receipt does not remove this binding.

The receiver verifies file size/hash, safe tensor structure, supported tensor
keys/shapes/dtypes, finite values and a finite warm-up output with the required
class count. Activation is atomic. An invalid replacement leaves the previous
valid candidate available. Predictions identify the model version, submission,
revision and ordered class probabilities. Editing a draft cannot rename a
loaded model. Results stay outside public scan history and health guidance.

See [setup and operating limits](model-workbench-setup.md). Random/test weights
can verify this integration but cannot establish the real retraining handoff
or model accuracy; that requires an externally retrained artifact.

## Trusted local producer protocol

A local producer can use the receiver directly with the separate candidate bearer
token. It needs no database credentials or browser administrator cookies. Treat
that credential as trusted model-publisher access: it supplies the immutable
binding from the connector's verified local manifest/receipt. Website operations
independently check this binding against the owner-scoped Neon submission.

All receiver routes require `Authorization: Bearer <candidate token>` and start
with `/workbench/{submissionId}` on the configured receiver origin. Remote access
requires authenticated HTTPS; loopback HTTP is supported locally.

| Method / suffix | Request | Successful response |
| --- | --- | --- |
| POST `/imports` | JSON `{artifact, binding}` | `{importId, chunkBytes: 1048576}` |
| PUT `/imports/{importId}/chunks/{index}` | Binary bytes; zero-based index; final chunk may be shorter | `{ok: true}` |
| POST `/imports/{importId}/finalize` | `{}` | `{state: "model_ready", model: artifact}` |
| POST `/imports/{importId}/discard` | `{}` | `{ok: true}` |
| GET `/model` | No body | `{state, model, lastError?}` |
| POST `/classify?modelId={modelId}` | Original JPEG/PNG/WebP bytes, at most 2 MiB | `{modelId, submissionId, revision, prediction, probabilities}` |

`binding` has exactly `submissionId`, `revision`, `manifestSha256`, and ordered
`classes: [{id, name}]`. A repeated identical chunk is accepted, a conflicting
chunk is rejected, and finalizing the current activated import is idempotent.
Use a fresh model UUID for a new import; historical UUIDs cannot identify new
weights. Errors use a stable `code` string and HTTP failure status. Never forward
credentials across redirects or put them in logs, URLs or artifact metadata.

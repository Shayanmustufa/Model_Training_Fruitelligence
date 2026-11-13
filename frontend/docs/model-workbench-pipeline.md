# Dataset preparation and model publishing script

The local [pipeline CLI](../../backend/model_workbench/pipeline.py) fetches a
received Phase 2 snapshot, prepares training data according to the Fruitelligence
preprocessing/augmentation/labelling report, and publishes externally trained
weights to the separate admin candidate receiver. It does not execute training.

Run commands below from the repository root. Original photographs and generated
assets remain under the ignored `backend/.workbench-runtime` directory. Derived
assets are not uploaded into the limited Neon staging allocation.

| Module | Responsibility |
| --- | --- |
| [pipeline.py](../../backend/model_workbench/pipeline.py) | CLI, receipt checks, and command dispatch. |
| [Preparation pipeline](../../backend/model_workbench/preparation/pipeline.py) | Source verification, review records, grouped splits, immutable dataset builds. |
| [Image operations](../../backend/model_workbench/preparation/images.py) | Shared deterministic preprocessing, pHash, quality measurements, augmentation. |
| [publishing.py](../../backend/model_workbench/publishing.py) | `package_model` and `publish_model`; no training or public inference changes. |

## 1. Fetch a submitted dataset

Configure the Phase 2 connector using the existing
[setup instructions](model-workbench-setup.md), then:

```powershell
python backend/model_workbench/pipeline.py fetch
```

This makes one authenticated connector attempt. It reuses the dedicated connector
configuration, resumable chunks, exact-file checks, and verified receipt. It prints
received submission IDs. Repeat later if the queue is empty. The website must be
reachable; the script receives no database credentials. `--config FILE` selects
another dedicated connector configuration.

## 2. Review and prepare originals

Replace the example UUID with a received submission ID:

```powershell
python backend/model_workbench/pipeline.py prepare --submission 00000000-0000-4000-8000-000000000001
```

The first attempt writes a review JSON under the runtime's `prepared` directory
and exits with code 2. Inspect the original photographs using the IDs and classes
in that report. Verify the date-fruit subject and supervisor-selected label;
review small, low-contrast, blurry, corrupt, and duplicate candidates. The script
does not claim to recognize subjects automatically. Corrupt files receive an
explicit rejection record. Input byte/hash mismatches stop preparation.

Create a separate decisions JSON, replacing the example image UUIDs:

```json
{
  "images": {
    "00000000-0000-4000-8000-000000000011": "accept",
    "00000000-0000-4000-8000-000000000012": "reject"
  },
  "pairs": {},
  "groups": {}
}
```

Every retained original needs an explicit `accept`. Pair IDs come from the review
report, with sorted image UUIDs joined by a colon. Use `keep_grouped` for useful
near-matches, or `reject_left`/`reject_right` to remove a redundant endpoint.
Exact duplicates and conflicting cross-class matches require rejecting an
endpoint; they cannot be accepted as independent evidence. `groups` maps image
UUIDs to a shared capture/session name when photos show the same fruit or burst.
Known related images remain together in one split. Re-run with the decisions:

```powershell
python backend/model_workbench/pipeline.py prepare --submission 00000000-0000-4000-8000-000000000001 --decisions review-decisions.json
```

The script verifies the immutable manifest and originals, applies EXIF orientation,
converts grayscale/alpha images to RGB, and fits images into 224 × 224 with black
padding and Lanczos resampling. Original bytes are never overwritten. A real
64-bit DCT pHash flags similarity candidates; it is not proof of redundancy.
Default distance threshold 6 is a starting value to calibrate on real photos.
Set it with `--phash-threshold`; `--train-target` changes the default 55 training views per class.

Original groups are split before augmentation toward 70% training, 15% validation,
and 15% testing **original photographs** per class. Related photos stay together;
each class requires at least three independent groups so every split contains
originals. The split is deterministic for the seed, and the manifest records
actual original counts, percentages, and group counts per class and overall.
Indivisible groups and small samples can prevent exact percentages. The reviewed
10-image revision 12 has only two groups per class, so this three-way preparation
requires more independent originals. Canonical names are
allocated deterministically within the immutable dataset namespace, under an
exclusive build lock; original filenames never determine classes or paths.

Training-only PNG views bring each class to 55 examples by default, including
its training originals. If more originals already exist, they are retained.
Validation/testing images receive deterministic preprocessing only. Saved variants
use the report's conservative rotation, horizontal flip, brightness/contrast,
crop, HSV, and 3 × 3 blur settings through a versioned Pillow/NumPy implementation.
Every asset records its parent image, authoritative class ID/index, split, seed,
recipe, and checksum. Inspect generated examples before training. Augmented views
do not increase the number of independently collected photographs.

The completed directory contains `manifest.json` and
`training|validation|testing/<label folder>/<canonical filename>.png`, for example
`training/Ajwa/Ajwa_001.png`. `classFolderById` records sanitized, collision-safe
label folders, while stable class IDs and indices remain in `manifest.classes`
in submission order. Do not use an alphabetical folder loader without this
mapping. The manifest
also records rejections, review decisions, grouping, library versions, and configuration.
Repeated identical builds verify existing asset hashes and reuse their version.
A stale `.preparation.lock` after an interrupted process requires checking that
no build is running before removing that lock and retrying.

## 3. Train externally and publish the result

Use EfficientNetV2-S from `torchvision==0.28.0` with a classifier head matching
`manifest.classes` exactly. Train on the prepared 224-pixel inputs. Convert pixels
to floating point in 0–1 and apply ImageNet mean `(0.485, 0.456, 0.406)` and standard
deviation `(0.229, 0.224, 0.225)` once; normalization is not baked into the PNGs.
Avoid applying a second random augmentation pipeline to the already generated
views unless that is an intentional training experiment.

This is the report's explicit 224-pixel fine-tuning recipe. The stock torchvision
EfficientNetV2-S pretrained evaluation transform uses 384 pixels; do not substitute
it at inference. See the [torchvision weight documentation](https://docs.pytorch.org/vision/0.19/models/generated/torchvision.models.efficientnet_v2_s.html).
Training settings, weight selection, metrics, and model accuracy remain the
external trainer's responsibility. Compatibility checks cannot prove that a
trainer used the declared class order or achieved useful accuracy.

Export only the resulting tensor state dictionary as Safetensors:

```python
from safetensors.torch import save_file

state = {name: value.detach().cpu().contiguous()
         for name, value in model.state_dict().items()}
save_file(state, "retrained.safetensors")
```

Package the weights against the completed preparation manifest, then publish the
printed package directory. Replace the example paths with your actual files:

```powershell
python backend/model_workbench/pipeline.py package --prepared backend/.workbench-runtime/prepared/dataset-VERSION/manifest.json --weights retrained.safetensors
python backend/model_workbench/pipeline.py publish --package backend/.workbench-runtime/artifacts/MODEL-UUID
```

The script validates weights before creating the immutable package. Publishing
packages contain `artifact.json`, `model.safetensors`, and the preparation manifest.
The first two files can also be imported through the website's Model demo.
The publish command
rechecks the packaged bytes and uses the receiver's authenticated 1 MiB import
protocol. `--receiver` or `WORKBENCH_CANDIDATE_URL` selects the receiver origin;
`--candidate-config` selects its dedicated token JSON, otherwise the local
`.candidate.local.json` is used. `WORKBENCH_CANDIDATE_TOKEN` overrides the token.
The receiver must be running; its setup, origin, separate token,
and model contract are documented in [workbench operations](model-workbench-setup.md)
and the [artifact contract](model-workbench-artifact.md).

Weights are validated for supported architecture, exact tensor keys/shapes/dtypes,
finite values and a finite warm-up output. Publishing activates an immutable model
version only after successful validation. The previous candidate remains usable
if a replacement fails. The admin Model demo reads the receiver's active model for
that submission; public date/fruit classifiers and scan history are independent.
The script is a trusted local producer: protect the candidate credential just as
the website does. Remote receivers require HTTPS and an explicitly reachable origin.

An external trainer can invoke the same functions immediately after exporting
its weights, so the admin candidate is updated at the end of that training run:

```python
from backend.model_workbench.publishing import package_model, publish_model

package = package_model(prepared_manifest_path, "retrained.safetensors",
                        "backend/.workbench-runtime/artifacts")
publish_model(package)  # Receiver validates and activates; failure keeps prior candidate.
```

Publishing an already active identical package succeeds without another import.
If the finalize response is lost, the script checks model status before reporting
failure. Other known failed imports are discarded on a best-effort basis. A lost
create response may leave an import whose ID was never received; it expires under
the receiver's 24-hour staging policy. Model UUIDs cannot be reused for different
artifacts. An unreachable receiver does not change the active candidate.

No model has been trained or activated merely by installing this script. A real
retrained artifact is required to validate accuracy and the final training handoff.

## Verification

From the repository root:

```powershell
python -m unittest discover -s backend/model_workbench -p test_pipeline.py
python -m unittest backend.model_workbench.preparation.test_preparation
python -m unittest backend.model_workbench.test_publishing
```

The publishing tests use temporary directories, a temporary authenticated HTTP
receiver, and a randomly initialized two-class EfficientNetV2-S. They exercise
packaging, exact bytes, chunk size, activation, inference, repeated publication,
authentication rejection, relabelling/preprocessing rejection, failed replacement,
and lost activation responses. They do not activate anything in the real registry.
One CLI symlink test is skipped when Windows does not grant symlink creation.

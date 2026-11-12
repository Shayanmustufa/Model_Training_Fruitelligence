# Model storage and purpose

| Location (relative to repository root) | Use |
| --- | --- |
| `backend/Classifier`, `backend/Gate`, `backend/FruitModels` | Backend model storage; kept at existing paths. |
| `frontend/public/models`, `frontend-local/public/models` | Browser detector assets, required separately by each frontend. |
| `research/models/fruit-checkpoint-references` | Original `pathfiles` checkpoints; byte-identical copies of the corresponding backend checkpoints. |
| `research/models/fruit-quality-keras` | Supplied Keras quality-model export, ZIP, and class labels; research/source artifacts. |
| `research/models/date-detector-reference` | Former loose root ONNX detector; byte-identical to both browser copies. |
| `research/models/resnet50-archive` | Inactive historical ResNet checkpoints and demonstration artifact. |

Reference and experimental files in `research/models` are ignored by Git.
They are not loaded by either frontend or by the active backend. Their local
inventory and checksums are retained in `.dev-runtime/cleanup/manifest.json`.
Active backend files and browser model bundles have not been moved or deduplicated.

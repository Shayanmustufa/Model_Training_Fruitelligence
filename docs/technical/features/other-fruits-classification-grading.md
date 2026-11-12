# Other Fruits: Classification and Quality Labels

The fruit path identifies Apple, Banana, or Guava and reports an image-based quality label (`A_grade`, `B_grade`, or `Rotten`). These labels are model outputs, not a certified commercial grading or food-safety assessment. The current frontend-local app exposes this path through manual upload and capture; its live detector remains dates-only.

## Architecture and key files

| Part | Responsibility |
| --- | --- |
| [main.py](../../../backend/api_server/main.py) | Host the fruit gate, nine-class ONNX model, probability aggregation, and `POST /classify/fruits`. |
| [fruit_quality_efficientnetv2_b0.onnx](../../../backend/FruitModels/fruit_quality_efficientnetv2_b0.onnx), [fruit_quality_class_names.json](../../../backend/FruitModels/fruit_quality_class_names.json) | Store the model and exact Apple/Banana/Guava × A/B/Rotten class order. |
| [fruit API route](../../../frontend-local/src/app/api/classify/fruits/route.ts), [classifyProxy.ts](../../../frontend-local/src/lib/classifyProxy.ts) | Forward same-origin browser requests to FastAPI and enforce local upload bounds. |
| [AIClassifierDemo.tsx](../../../frontend-local/src/components/sections/AIClassifierDemo.tsx), [healthRecommendations.ts](../../../frontend-local/src/lib/healthRecommendations.ts) | Switch between dates and fruits, show identity and quality separately, and suppress nutrition and health suggestions when the predicted label is `Rotten`. |
| [test_fruit_quality.py](../../../backend/api_server/test_fruit_quality.py) | Check output aggregation, rejection, and malformed responses. |

`frontend-local/` is a git-ignored standalone review app. The tracked `frontend/` does not currently expose `/api/classify/fruits`, although the backend route and model are versioned.

## API and data flow

`POST /classify/fruits` accepts multipart `image` (JPG/PNG/WebP, at most 2 MiB at the backend). The local app calls same-origin `POST /api/classify/fruits`, which forwards only that field to FastAPI. Invalid/empty images return 400, oversized images 413, and unavailable model or failed inference 503; the local proxy can return 502/504 for malformed or timed-out upstream responses.

The backend applies EXIF orientation and RGB conversion. An optional EfficientNet-B0 binary gate uses 224×224 ImageNet-normalized input and rejects `P(fruit) < 0.50`. Accepted images go to the EfficientNetV2-B0 ONNX model as raw 0–255 RGB float32 NHWC `[1,224,224,3]`. Its nine probabilities are summed by fruit for `variety`, `confidence`, and `all_probabilities`; the chosen fruit's three probabilities are normalized again for `quality: {label, confidence, all_probabilities}`. The response also includes `is_fruit`, `p_gate`, `t_gate`, `message`, and `non_fruit_reason`. Rejection returns null variety/probabilities/quality.

## Configuration and dependencies

- The committed ONNX model and ordered labels are required; startup validates `[1,224,224,3]` input and `[1,9]` output. ONNX Runtime runs inference on the backend.
- `FRUIT_GATE_PATH` can override the local `ood_gate_best.pth` gate checkpoint; if the gate is absent, the backend skips that verification. `FRUIT_CLASSIFIER_PATH` belonged to the retired three-class model and is not used by this route.
- `CLASSIFY_API_URL` configures the standalone app's server-side proxy. Its 4-MiB client/proxy image boundary is looser than the backend's 2-MiB cap.

## Journey

- **Problem and first approach:** The project wanted identification beyond dates and a quality signal for Apple, Banana, and Guava. The earlier backend used a three-class PyTorch EfficientNet-B0 classifier plus an optional fruit gate; it identified fruit but produced no quality label.
- **Model change and trade-off:** `cc57669` replaced the three-class stage with a bundled nine-class EfficientNetV2-B0 ONNX export while keeping fruit-level response fields for clients. The [integration record](../../../frontend-local/docs/fruit_quality_integration.md) describes removal of a training-only augmentation layer and Keras-versus-ONNX consistency checks. Those checks establish export consistency, not accuracy. The original Keras artifact is present only as an untracked local file; training code and labeled evaluation metrics are not in Git.
- **Bugs and limits:** The backend now validates class order, tensor shape, and probability output instead of producing a grade from malformed data. `Rotten` is its own label, not Grade C. The local integration record notes that one decorative apple image was identified as Guava; no held-out real-image accuracy or commercial grading standard has been established. The older [scope note](../../../frontend-local/docs/scope.md) still says quality integration is pending and is superseded by the current code and integration record.

Journey evidence comes from `cc57669`, its parent code, and the local integration record. PR descriptions were unavailable during this review.

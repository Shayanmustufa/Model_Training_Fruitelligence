> **Reference copy, 2026-11-08.** The [original in the independent pitching repository](../../../../frontend-local/docs/user_registration_sequence.md) is authoritative. Links are rebased for this catalogue; refresh explicitly when the original changes.

# Registration, profiles, models and classification data flow

This document describes the current code in `frontend-local/` and `backend/`.
There is no account registration, password handling, authentication provider,
user table, or database service in these folders. The implemented signup is
newsletter subscription. Its storage participant below represents actual local
files, not a database. Health profile setup is a separate browser-only flow.
The classification sections describe model startup, manual image classification,
and live camera detection and classification. Inference results are returned to
the browser; these routes do not save images or results to a database.

## Newsletter signup sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Frontend component: Footer.tsx (React)
    participant API as API controller: Next.js POST /api/subscribe
    participant Config as backend.ts: getBackendBaseUrl()
    participant Controller as Backend controller: FastAPI POST /subscribe
    participant Schema as Pydantic: SubscribeRequest
    participant Storage as File storage: subscribers.json and subscribers.txt
    participant Sheets as Optional Google Sheets webhook

    User->>UI: Enter email and submit
    UI->>UI: Validate trimmed email with regex
    alt Invalid email in browser
        UI-->>User: Show localized invalid-email message
    else Browser validation passes
        UI->>UI: Set loading state and disable form
        UI->>API: fetch POST JSON containing email
        API->>API: Parse JSON, trim, lowercase, validate regex
        alt Malformed JSON or invalid email
            API-->>UI: 400 with success=false
            UI-->>User: Show localized invalid-email message
        else Valid request
            API->>Config: Resolve and validate backend URL
            Note over API,Config: CLASSIFY_API_URL; local fallback http://localhost:8000<br/>VERCEL=1 requires a configured non-loopback URL
            alt Missing or invalid backend configuration
                Config-->>API: BackendConfigurationError
                API-->>UI: 503 with success=false
                UI-->>User: Show localized failure message
            else Backend URL available
                Config-->>API: Backend base URL
                API->>Controller: POST /subscribe with normalized email (15s timeout)
                Controller->>Schema: Validate request body and email string type
                alt Schema validation fails
                    Schema-->>Controller: Validation error
                    Controller-->>API: 422
                    API-->>UI: 422 with success=false
                    UI-->>User: Show localized failure message
                else Schema valid
                    Schema-->>Controller: SubscribeRequest
                    Controller->>Controller: Trim, lowercase, check nonempty and contains @
                    alt Backend email check fails
                        Controller-->>API: 400
                        API-->>UI: 400 with success=false
                        UI-->>User: Show localized invalid-email message
                    else Backend email check passes
                        Controller->>Storage: Read subscribers.json if present
                        Storage-->>Controller: Existing records, or empty list if absent/unreadable/invalid
                        Controller->>Controller: Check duplicate normalized email; generate UTC timestamp
                        alt New subscriber
                            Controller->>Storage: Rewrite JSON with email and subscribedAt
                            Controller->>Storage: Append timestamp and email to text log
                            Note over Controller,Storage: Writes are sequential and not transactional.<br/>Unhandled write failure returns a server error.
                        else Existing subscriber
                            Note over Controller,Storage: Skip both local writes; continue with success path
                        end
                        opt GOOGLE_SHEET_WEBHOOK_URL is set in backend environment
                            Controller->>Sheets: urllib.request POST (5s timeout)<br/>email, timestamp, source; text/plain JSON body
                            alt Webhook completes
                                Sheets-->>Controller: HTTP response
                            else Webhook raises an error
                                Controller->>Controller: Log warning and continue
                            end
                            Note over Controller,Sheets: Runs for duplicate emails too.<br/>Destination behavior is external to this repository.
                        end
                        Controller-->>API: 200 with status=ok, message, email
                        API->>API: Verify JSON response contains status=ok
                        API-->>UI: 200 with success=true, message, email
                        UI->>UI: Clear email and mark subscribed
                        UI-->>User: Show localized success message
                    end
                end
            end
        end
    end
    Note over UI,API: Other response paths: backend 4xx is preserved; backend 5xx or invalid success payload becomes 502;<br/>timeout becomes 504; transport/configuration errors become 503.<br/>Footer shows failure for non-400 API errors, network message for browser fetch/JSON errors,<br/>and resets loading in finally.
```

## Health profile setup sequence

Health profiles are not accounts and are not linked to subscriber emails.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Demo as Frontend component: AIClassifierDemo.tsx
    participant Modal as Frontend component: HealthProfileModal.tsx
    participant Service as healthProfileStorage.ts
    participant Storage as Browser localStorage

    Demo->>Service: loadHealthProfile() after hydration
    Service->>Storage: getItem(fruitelligence_health_profile)
    Storage-->>Service: Saved JSON or null
    Service->>Service: Parse and validate version, country, answers and booleans
    Note over Service,Storage: Invalid stored profiles are removed when possible.<br/>Read errors are treated as no saved profile.
    Service-->>Demo: StoredHealthProfile or null
    User->>Demo: Open profile setup or start classification without a profile
    Demo->>Modal: Open with existing profile, if any
    User->>Modal: Submit country and health questionnaire answers
    Modal->>Service: createHealthProfile(country, answers)
    Service-->>Modal: version=1, exists=true, country, raw_answers, condition booleans
    Modal->>Service: saveHealthProfile(profile)
    Service->>Storage: setItem(key, JSON.stringify(profile))
    alt Storage write succeeds
        Storage-->>Service: Complete
        Service-->>Modal: Complete
        Modal->>Demo: onSaved(profile)
        Demo->>Demo: Update profile state and applicable recommendations
        Modal-->>User: Show saved state and close after 1.2s
    else Storage write throws
        Storage-->>Modal: Error propagated through service
        Modal-->>User: Show localized storage error
    end
    opt User removes profile
        User->>Modal: Remove saved profile
        Modal->>Service: removeHealthProfile()
        Service->>Storage: removeItem(fruitelligence_health_profile)
        alt Removal succeeds
            Modal->>Demo: onRemoved()
            Demo->>Demo: Clear profile and recommendation; stop live demo
        else Removal throws
            Modal-->>User: Show localized removal error
        end
    end
    Note over Demo,Storage: No API request or backend database write occurs in this UI flow.
```

The remaining profile API handlers exist but are not called by this setup flow:

```mermaid
sequenceDiagram
    participant Caller as API caller (not current profile UI)
    participant API as Next.js /api/profile
    participant Backend as FastAPI /profile
    participant Store as profile_store.py (disabled)

    alt POST through Next.js
        Caller->>API: POST /api/profile
        API-->>Caller: 200 with status=ok, message=Persistence disabled
        Note over API,Backend: No forwarding and no persistence
    else GET through Next.js
        Caller->>API: GET /api/profile
        API->>Backend: GET /profile (10s timeout, no-store)
        Backend-->>API: exists=false
        API-->>Caller: Forward JSON and backend status
        Note over Caller,API: Configuration errors return 503 with exists=false.<br/>Other caught errors return 200 with exists=false.
    else Direct backend POST
        Caller->>Backend: POST /profile with UserProfile JSON
        Backend->>Backend: Pydantic validates UserProfile
        Backend-->>Caller: 200 with status=persistence_disabled (or 422 if invalid)
    end
    Note over Backend,Store: save_profile invocation is commented out; save_profile is a no-op.<br/>load_profile returns None; user_profile.json is not written.
```

## Backend model loading sequence

Models load during FastAPI lifespan startup, before requests are served. They
remain in `app_state` and are reused across classification requests.

```mermaid
sequenceDiagram
    autonumber
    participant Server as Uvicorn / FastAPI lifespan
    participant Resolver as Model resolvers in main.py
    participant Files as Backend model files and cache
    participant Drive as Optional Google Drive download (gdown)
    participant Torch as PyTorch / timm / torchvision
    participant ORT as ONNX Runtime CPU
    participant State as In-memory app_state

    Server->>Server: Select CPU; torch.set_num_threads(1)
    Server->>Resolver: resolve_checkpoint()
    Resolver->>Files: MODEL_PATH override, otherwise local date checkpoint
    opt No local date checkpoint and GDRIVE_MODEL_ID configured
        Resolver->>Files: Check MODEL_CACHE_DIR for cached checkpoint
        opt Cache missing
            Resolver->>Drive: Download date checkpoint
            Drive-->>Files: mobilevit_fold4_stage2_best.pth
        end
    end
    Resolver-->>Server: Date checkpoint path or startup error
    Server->>Torch: Validate checkpoint metadata and labels; build timm mobilevit_s
    Torch->>Files: Read checkpoint; load weights strictly
    Torch->>Torch: Move to CPU; eval()
    Torch-->>State: Store date model and device
    Server->>Resolver: resolve_gate_onnx() and calibrated threshold
    Resolver->>Files: GATE_CONFIG_PATH or Gate/gate_config.json<br/>GATE_ONNX_PATH or Gate/mobilenetv4_gate.onnx
    opt Gate file missing and GDRIVE_GATE_ONNX_ID configured
        Resolver->>Files: Check model cache
        opt Cache missing
            Resolver->>Drive: Download mobilenetv4_gate.onnx
            Drive-->>Files: Cached gate artifact
        end
    end
    Server->>ORT: Build MobileNetV4 gate session if available
    ORT-->>State: Store gate session or None, and t_gate
    Note over Server,State: Missing or unloadable date gate becomes pass-through.<br/>Threshold comes from calibrated_threshold; default is 0.40.
    Server->>Resolver: resolve_fruit_gate_checkpoint()
    Resolver->>Files: FRUIT_GATE_PATH or FruitModels/ood_gate_best.pth
    Server->>Torch: Build EfficientNet-B0 with single-logit head if file found
    Torch->>Files: Load fruit gate weights
    Torch-->>State: Store fruit gate or None; threshold=0.50
    Note over Server,State: Missing fruit gate becomes pass-through.<br/>An error loading an existing fruit checkpoint is not caught here.
    Server->>Resolver: resolve_fruit_quality_model()
    Resolver->>Files: FruitModels/fruit_quality_efficientnetv2_b0.onnx<br/>and fruit_quality_class_names.json
    Server->>ORT: Validate label order; create quality model CPU session
    ORT->>ORT: Validate float32 input [1,224,224,3] and output [1,9]
    ORT-->>State: Store fruit model session and input name
    Server-->>Server: Startup complete; serve requests
    Note over Server,State: Date checkpoint and fruit quality model failures abort startup.<br/>On shutdown app_state is cleared and garbage collection runs.
```

## Manual date and fruit classification sequence

The diagram shares the frontend and proxy path, then branches by classifier
mode. The profile comes from browser storage as described above; it is used for
local recommendations and is not included in the inference upload.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as AIClassifierDemo.tsx
    participant Resize as resizeForInference.ts / resize.worker.ts
    participant API as Next.js classify routes / classifyProxy.ts
    participant Backend as FastAPI classification controller
    participant Prep as Pillow / torchvision / NumPy
    participant DateGate as MobileNetV4 gate (ONNX CPU)
    participant DateModel as MobileViT-S (PyTorch CPU)
    participant FruitGate as EfficientNet-B0 gate (PyTorch CPU)
    participant FruitModel as EfficientNetV2-B0 (ONNX CPU)
    participant Advice as Local variety data / healthRecommendations.ts

    User->>UI: Select date or fruit mode; upload image; classify
    UI->>UI: Validate selected file and require health profile if missing
    Note over User,UI: Profile setup completes before a pending classification proceeds.
    UI->>Resize: resizeImageForInference(rawFile)
    Resize->>Resize: Transfer bitmap to Worker; stretch to 224x224; JPEG quality 0.95
    Note over UI,Resize: Worker failure falls back to main-thread canvas.<br/>If resizing fails completely, UI tries original file after size validation.
    Resize-->>UI: Inference Blob
    UI->>UI: Reject empty Blob or Blob larger than 4 MiB
    UI->>API: POST multipart image to /api/classify or /api/classify/fruits
    API->>API: Bound total request to 4,400,000 bytes; require image Blob at most 4 MiB
    API->>API: Resolve CLASSIFY_API_URL using backend.ts
    API->>Backend: Forward only image to /classify or /classify/fruits (55s timeout)
    Backend->>Backend: Require loaded classifier; reject empty upload or upload over 2 MiB
    Backend->>Prep: Decode image, apply EXIF orientation, convert RGB
    alt Date mode: POST /classify
        Prep->>Prep: Gate tensor: 224x224, NCHW, ImageNet normalization<br/>Date tensor: DATE_IMAGE_SIZE and DATE_NORMALIZATION
        Prep-->>Backend: Gate tensor and date classifier tensor
        opt Date gate available
            Backend->>DateGate: session.run(gate tensor)
            DateGate-->>Backend: Binary logits
            Backend->>Backend: Softmax; extract P(date) at index 1
        end
        alt P(date) below calibrated t_gate
            Backend-->>API: 200 with is_date=false, variety=null, rejection reason<br/>Server-Timing: classify=0
        else Gate passes or is missing
            Backend->>DateModel: model(date tensor) under torch.no_grad()
            DateModel-->>Backend: Eight variety logits
            Backend->>Backend: Softmax, top variety, percentage confidence and all probabilities
            Backend-->>API: 200 with variety, confidence, all_probabilities, is_date=true,<br/>p_date, t_gate, message, non_date_reason=null; Server-Timing
        end
    else Fruit mode: POST /classify/fruits
        Prep->>Prep: Gate: 224x224 NCHW ImageNet-normalized tensor<br/>Quality: bilinear 224x224 float32 NHWC RGB array (0 to 255)
        Prep-->>Backend: Gate tensor and quality input [1,224,224,3]
        opt Fruit gate available
            Backend->>FruitGate: model(gate tensor) under torch.no_grad()
            FruitGate-->>Backend: Scalar logit
            Backend->>Backend: Sigmoid gives P(fruit)
        end
        alt P(fruit) below 0.50
            Backend-->>API: 200 with is_fruit=false, variety=null, quality=null, rejection reason
        else Gate passes or is missing
            Backend->>FruitModel: session.run(quality input)
            FruitModel-->>Backend: Nine joint fruit and grade probabilities
            Backend->>Backend: Validate output; reshape 3x3; sum grades for each fruit<br/>Choose fruit; normalize its grade row for conditional quality
            Backend-->>API: 200 with variety, confidence, all_probabilities, is_fruit=true,<br/>quality, p_gate, t_gate, message, non_fruit_reason=null
        end
    end
    API->>API: Validate response is a JSON object; forward status and Server-Timing if present
    API-->>UI: Classification JSON
    alt Explicit is_date=false or is_fruit=false
        UI-->>User: Show image rejection message
    else Successful classification
        UI->>Advice: Date variety lookup or fruit entry; evaluate local health profile
        Advice-->>UI: Variety details and applicable recommendations
        Note over UI,Advice: Rotten fruit suppresses health recommendations.<br/>Fruit mode requires a valid quality label in the response.
        UI-->>User: Show identity, confidence, fruit quality when applicable, and recommendations
    end
    Note over UI,Backend: Invalid multipart/missing image: 400; size limits: 413; backend missing model: 503.<br/>Invalid upstream JSON/object: 502; proxy timeout: 504; configuration/network failure: 503.<br/>Proxy preserves backend error status and sanitizes error text; UI clears scan timers and loading state.
```

The backend date OOD confidence/entropy helper is disabled and is not an
additional inference stage. The frontend rejection helper relies on explicit
backend non-date/non-fruit flags. Date responses include `Server-Timing` values
for `preprocess`, `gate`, and `classify`; the fruit endpoint currently does not
emit those metrics. Animated scan-step text in the UI is timer-driven and does
not represent progress events from the backend.

## Live camera detection and date classification sequence

The current live UI is for dates and is enabled on desktop screens at least
1024 pixels wide. Detection finds a date region in the browser; the backend
classifies a crop of that region through the same date pipeline above.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as LiveDemoPanel / LiveDemoLayout
    participant Camera as CameraFeed / getUserMedia
    participant Detector as useDateDetector.ts
    participant Assets as Next.js public model and ORT assets
    participant YOLO as onnxruntime-web WASM session
    participant Control as LiveClassificationController
    participant Crop as captureLiveFrame (native crop JPEG)
    participant API as Next.js POST /api/classify
    participant Backend as FastAPI date gate and MobileViT-S pipeline

    User->>UI: Enable live demo after health profile setup
    UI->>Camera: Request camera and attach stream to video
    Camera-->>UI: Camera ready or permission/device error
    UI->>Detector: Activate when live mode and camera are ready
    Detector->>Assets: HEAD /models/date-detector.onnx
    Detector->>YOLO: Dynamically import onnxruntime-web; initialize single-thread WASM
    YOLO->>Assets: Load /models/date-detector.onnx and /ort/ runtime assets
    YOLO-->>Detector: Session with model input dimensions (640x640 fallback)
    loop While camera and detector remain active
        Detector->>Camera: Read video frame
        Detector->>Detector: Letterbox RGB frame; scale channels to 0 to 1; prepare float32 NCHW input
        Detector->>YOLO: Run detector inference
        YOLO-->>Detector: Detection predictions
        Detector->>Detector: Filter class 0, confidence at least 0.40, plausible size/aspect<br/>Map to display coordinates; retain at most one stable box
        Note over Detector,Control: Panel requires 2 stable frames and retains a lost box up to 600ms.
        Detector-->>UI: onBoxes([] or one box)
        UI->>Control: setTarget(box or null, false)
        alt Stable target and camera available
            Control->>Control: Wait at least 500ms between captures; one encode/request owner
            Control->>Crop: Capture target from video with 10 percent padding
            Crop->>Crop: Map displayed box to natural video coordinates<br/>Encode native padded crop once at JPEG quality 0.85
            Crop-->>Control: Original crop Blob and dimensions after size validation
            Control->>API: POST multipart image with abort signal (10s client timeout)
            API->>Backend: Forward crop through shared classification proxy
            Backend-->>API: Date gate rejection or eight-class variety result
            API-->>Control: JSON and optional Server-Timing
            Control->>Control: Ignore stale generation/lifecycle responses; validate result
            alt Valid result and confidence at least 75 percent with margin at least 20 points
                Control-->>UI: Publish variety immediately
            else Same valid variety in at least 2 consecutive samples
                Control-->>UI: Publish confirmed variety
            else Valid result needs another confirmation
                Control->>Control: Retain proposal; schedule next sample
            else Rejection, invalid response, transport error or timeout
                Control-->>UI: Clear variety result and show retry state
            end
            UI-->>User: Keep drawing detected candidate box; show accepted variety when available
            Note over UI,Control: Stable detector candidates are boxed immediately and used for crops.<br/>Classification changes the label; detector target loss clears the box.
        else No target
            Note over UI,Control: Wait for a real detected box; do not upload full scene
        end
    end
    opt Detector initialization fails or repeated inference failures reach limit
        Detector-->>UI: Error state and cleared real boxes
        UI-->>User: Draw dashed fallback box; show detector error and retry action
        UI->>Control: Switch to full-frame fallback classification
    end
    opt Exit, hidden document, camera switch or target replacement/loss
        UI->>Control: Stop or invalidate current target as appropriate
        Control->>Control: Abort pending client fetch; discard stale responses
        Note over Control,Backend: Client cancellation does not guarantee already-running server inference stops.
    end
```

Live capture uses the same native crop and single JPEG encode as `frontend/`;
`resizeImageForInference` and its worker are used for manual classification only.
The backend resizes live crops for its gate and variety models.

As in `frontend/`, `LiveDemoPanel` passes the detector's fallback state to the
controller. Healthy detection uses real boxes and does not upload with no target;
detector failure shows a dashed mock box and captures the full frame. Retry
remounts the camera and detector session. Hook cleanup cancels its loop and
releases the ONNX session; camera cleanup stops media tracks.

## Model artifacts, contracts and dependencies

| Stage | Artifact / source | Runtime and contract |
| --- | --- | --- |
| Browser date detector | `frontend-local/public/models/date-detector.onnx` | YOLO ONNX via `onnxruntime-web` single-thread WASM; model-sized letterboxed NCHW float input; boxes, not variety predictions |
| Browser runtime assets | `frontend-local/public/ort/`, populated by `scripts/copy-ort.mjs` | WASM assets served at `/ort/`; copy script runs on postinstall and before production build |
| Date verification | `backend/Gate/mobilenetv4_gate.onnx` | MobileNetV4 ONNX CPU binary logits; softmax P(date); 224x224 ImageNet-normalized NCHW input |
| Date threshold | `backend/Gate/gate_config.json` or `GATE_CONFIG_PATH` | `calibrated_threshold`, otherwise 0.40 |
| Date variety | `backend/Classifier/mobilevit_fold4_stage2_best.pth` or other resolver location/override | `timm` MobileViT-S on PyTorch CPU; Ajwa, Amber, Kalmi, Mabroom, Mazafati, Rabbi, Sagai, Zahedi in fixed order |
| Date preprocessing | `DATE_IMAGE_SIZE=224`, `DATE_NORMALIZATION=imagenet` defaults | Size supports 32 through 1024; normalization is `imagenet` or `none`; these settings affect only the backend date variety input, and do not change the client's fixed 224x224 resize |
| Fruit verification | `backend/FruitModels/ood_gate_best.pth` or `FRUIT_GATE_PATH` | torchvision EfficientNet-B0 on PyTorch CPU; scalar logit followed by sigmoid; threshold 0.50; 224x224 ImageNet-normalized NCHW input |
| Fruit identity and quality | `backend/FruitModels/fruit_quality_efficientnetv2_b0.onnx` and `fruit_quality_class_names.json` | EfficientNetV2-B0 ONNX CPU; raw float32 RGB NHWC [1,224,224,3]; nine probabilities ordered Apple, Banana, Guava, each with A_grade, B_grade, Rotten |
| Model discovery/download | `MODEL_PATH`, `GATE_ONNX_PATH`, `GDRIVE_MODEL_ID`, `GDRIVE_GATE_ONNX_ID`, `MODEL_CACHE_DIR` | Date checkpoint/gate overrides and optional cached downloads; default download cache `/tmp/agrovisoon_model` |
| Inference transport | Browser `fetch`, FormData, Next.js API controllers, `python-multipart`, FastAPI | Browser to Next.js to FastAPI; `image` is the only forwarded multipart field |
| Model processing | `torch`, `torchvision`, `timm`, `pillow`, `onnxruntime`, `numpy` | Backend preprocessing and inference; NumPy is imported directly but is not explicitly declared in requirements |
| Local interpretation | `healthRecommendations.ts`, `classifierDisplay.ts`, variety constants in `AIClassifierDemo.tsx` | Local recommendations and presentation; no extra model call or database query |

## Dependencies and configuration

The table covers all declared packages in `frontend-local/package.json` and
`backend/api_server/requirements.txt`. The diagrams show the dependencies used
by each flow; presentation and development packages are included below for
repository context. Versions below are manifest declarations, not a resolved
lockfile inventory.

| Layer | Dependencies | Role |
| --- | --- | --- |
| Frontend runtime | Node `24.x`, `next` `16.2.11`, `react` and `react-dom` `19.2.4` | Components, state, portals and Next.js API controllers |
| Localization | `next-intl` `^4.14.9` | Localized form status and error text |
| Presentation | `@gsap/react` `^2.1.2`, `gsap` `^3.15.0`, `framer-motion` `^11.18.0`, `lucide-react` `^0.474.0`, `clsx` `^2.1.1`, `tailwind-merge` `^3.7.0` | Animation, icons and styles; no persistence role |
| Browser inference | `onnxruntime-web` `1.20.1` | Date detection; no signup/profile storage role |
| Frontend development | `@tailwindcss/postcss` `^4`, `tailwindcss` `^4`, `typescript` `^5`, `@types/node` `^20`, `@types/react` and `@types/react-dom` `^19`, `eslint` `^9`, `eslint-config-next` `16.2.11` | Build, styling, type checking and linting |
| Backend HTTP runtime | `fastapi` `>=0.111.0`, `uvicorn[standard]` `>=0.29.0` | Backend routes, request handling and server |
| Request schemas | `pydantic.BaseModel` | `SubscribeRequest` and `UserProfile`; Pydantic is supplied through FastAPI's dependencies, not explicitly pinned in requirements |
| Backend inference | `torch` `>=2.2.0`, `torchvision` `>=0.17.0`, `pillow` `>=10.0.0`, `onnxruntime` `>=1.18.0`, `timm` `==1.0.29` | Classifier models and image processing; no registration role |
| Model download and upload | `gdown` `>=5.1.0`, `python-multipart` `>=0.0.9` | Model download and multipart image input; no registration role |
| Native frontend APIs | `fetch`, `Request`, `URL`, `AbortSignal.timeout`, `JSON`, `localStorage` | HTTP transport, URL validation, timeout, serialization and browser profile persistence |
| Python standard library | `pathlib.Path`, `json`, `datetime`, `os`, `open`, `urllib.request`, logging | Subscriber files, UTC timestamps, environment, optional webhook and warnings |
| Backend URL configuration | `CLASSIFY_API_URL`, `VERCEL` | Server-side URL resolution and deployment validation in `src/lib/backend.ts` |
| Optional external integration | Backend `GOOGLE_SHEET_WEBHOOK_URL` | Receives subscriber email, timestamp and source after local processing; errors are logged without failing signup |
| Actual persistence | `backend/api_server/subscribers.json`, `backend/api_server/subscribers.txt`, browser key `fruitelligence_health_profile` | Subscriber files and independent local health profile; no database driver or ORM is declared |

Backend package installation also declares the PyTorch CPU extra index
`https://download.pytorch.org/whl/cpu`. The dependency manifests remain the source
of truth for package changes.

## Code references

- Frontend signup component: [`Footer.tsx`](../../../../frontend-local/src/components/layout/Footer.tsx)
- Frontend signup controller: [`api/subscribe/route.ts`](../../../../frontend-local/src/app/api/subscribe/route.ts)
- Backend URL dependency: [`backend.ts`](../../../../frontend-local/src/lib/backend.ts)
- Backend routes and schemas: [`main.py`](../../../../backend/api_server/main.py)
- Frontend health profile component: [`HealthProfileModal.tsx`](../../../../frontend-local/src/components/sections/HealthProfileModal.tsx)
- Profile owner and callbacks: [`AIClassifierDemo.tsx`](../../../../frontend-local/src/components/sections/AIClassifierDemo.tsx)
- Browser profile service: [`healthProfileStorage.ts`](../../../../frontend-local/src/lib/healthProfileStorage.ts)
- Frontend profile controller: [`api/profile/route.ts`](../../../../frontend-local/src/app/api/profile/route.ts)
- Disabled backend profile service: [`profile_store.py`](../../../../backend/api_server/profile_store.py)
- Date API controller: [`api/classify/route.ts`](../../../../frontend-local/src/app/api/classify/route.ts)
- Fruit API controller: [`api/classify/fruits/route.ts`](../../../../frontend-local/src/app/api/classify/fruits/route.ts)
- Shared inference proxy: [`classifyProxy.ts`](../../../../frontend-local/src/lib/classifyProxy.ts)
- Inference upload limits: [`uploadLimits.ts`](../../../../frontend-local/src/lib/uploadLimits.ts)
- Image resizing: [`resizeForInference.ts`](../../../../frontend-local/src/lib/resizeForInference.ts), [`resize.worker.ts`](../../../../frontend-local/src/workers/resize.worker.ts)
- Live panel and detector settings: [`LiveDemoPanel.tsx`](../../../../frontend-local/src/components/sections/LiveDemoPanel.tsx)
- Camera lifecycle: [`CameraFeed.tsx`](../../../../frontend-local/src/components/sections/CameraFeed.tsx)
- Browser YOLO inference: [`useDateDetector.ts`](../../../../frontend-local/src/hooks/useDateDetector.ts)
- Live capture and confirmation: [`liveClassification.ts`](../../../../frontend-local/src/lib/liveClassification.ts)
- Shared live result state: [`LiveDemoLayout.tsx`](../../../../frontend-local/src/components/layout/LiveDemoLayout.tsx)
- Local health recommendations: [`healthRecommendations.ts`](../../../../frontend-local/src/lib/healthRecommendations.ts)
- Dependency manifests: [`package.json`](../../../../frontend-local/package.json), [`requirements.txt`](../../../../backend/api_server/requirements.txt)

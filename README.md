# ScamGuard AI

ScamGuard AI is an MSc dissertation prototype investigating whether a hybrid
Agentic AI approach improves scam-detection performance, reliability and
explainability compared with traditional machine learning and standalone
large language models.

## Current status

**Phase 4 complete: traditional-model prototype and local service
integration.** The Python service trains a majority baseline, Logistic
Regression and Random Forest from the existing training split, selecting the
model configurations with validation data only. It serves actual predictions
through FastAPI; the Express API and mobile scanner support explicit model
selection while retaining the rule-based demonstration option. The held-out
test split has not been used. Validation performance is unusually high and
must not be treated as evidence of real-world generalisation.

Scan history is disabled until authentication and per-user ownership checks
are implemented. Raw message text is not retained by the application backend.
MongoDB stores result metadata only when explicitly configured; local
development defaults to a bounded in-memory metadata adapter.

## Repository structure

- `mobile/`: React Native, Expo Router, TypeScript and Zustand application
- `backend/`: Express 5 API, Zod validation, Mongoose, OpenAPI and tests
- `ml-service/`: Python dataset pipeline, traditional classifiers and FastAPI service
- `research/`: research methodology, experiments and research diary
- `docs/`: architecture, API and security documentation
- `tests/`: cross-component tests
- `.github/workflows/`: CI configuration

## Run the backend (Windows PowerShell)

```powershell
cd D:\Dissertation\ScamGuard-AI\backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

By default the API listens on `http://127.0.0.1:5000`. The local, ignored
`backend\.env` is configured for the supplied development network at
`192.168.0.135`; it opts in to LAN access while binding only to that interface.
If the computer's IP changes, update `HOST` there. MongoDB is optional in
development. Do not commit real `.env` files.

## Run the mobile app

In another terminal:

```powershell
cd D:\Dissertation\ScamGuard-AI\mobile
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm install
npx expo start --lan
```

`EXPO_PUBLIC_API_URL` is public client configuration, not a secret. The local
`mobile\.env` uses `http://192.168.0.135:5000/api/v1`; the API client accepts
either a server origin or an origin already ending in `/api/v1` and adds that
prefix only once. Use the address matching the target platform:

| Target | `EXPO_PUBLIC_API_URL` |
|---|---|
| Web using localhost Expo dev server | `http://192.168.0.135:5000/api/v1` |
| Android emulator using current LAN-bound host | `http://192.168.0.135:5000/api/v1` |
| Android emulator with backend bound to loopback/all interfaces | `http://10.0.2.2:5000/api/v1` |
| Physical iPhone or Android device | `http://<computer-LAN-IPv4>:5000/api/v1` |

For physical-device testing, see [the iPhone/LAN setup](docs/architecture/README.md#physical-device-development).
The backend binds to loopback by default. LAN binding requires
`ENABLE_LAN_ACCESS=true` and a development-only host setting. Prefer the
specific private LAN address (`192.168.0.135`) used here. `HOST=0.0.0.0` is
also supported only with that explicit opt-in, but binds all interfaces and
must be protected by a private-network-only firewall rule. Never expose the
development server to the public internet. Restart Expo after changing `.env`.

Before testing from the phone, open
`http://192.168.0.135:5000/api/v1/health` in iPhone Safari. If it does not
load, check same-Wi-Fi access, client isolation and Windows Firewall before
debugging Expo. Do not turn the firewall off. Permit inbound TCP 5000 only on
the trusted Private profile and only from the local subnet; some managed
Windows installations require an administrator to apply that rule through
Group Policy.

## API and tests

Root status: `http://192.168.0.135:5000/`  
Health: `http://192.168.0.135:5000/api/v1/health`  
OpenAPI UI: `http://192.168.0.135:5000/api-docs`

```powershell
cd D:\Dissertation\ScamGuard-AI\backend
npm test
npm run build
npm run lint
```

## Run all three local services

Use three PowerShell terminals from the project directory. Keep the ML API
bound to loopback; the Express backend calls it locally.

**Terminal 1 — Python ML service**

```powershell
cd D:\Dissertation\ScamGuard-AI\ml-service
.\.venv\Scripts\python.exe -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Express backend**

```powershell
cd D:\Dissertation\ScamGuard-AI\backend
npm run dev
```

**Terminal 3 — Expo mobile app**

```powershell
cd D:\Dissertation\ScamGuard-AI\mobile
npx expo start --lan
```

The backend's `ML_SERVICE_URL` defaults to `http://127.0.0.1:8000`.
`mobile/.env` must set `EXPO_PUBLIC_API_URL` to the backend URL for the
selected platform, as described above. Start the Python service before
requesting ML analysis. If it is unavailable, the API reports an error; it
does not silently replace an ML result with a rule-based result.

## Phase 3 dataset pipeline

The pipeline uses the public Mendeley SMS Phishing Dataset and the UCI SMS
Spam Collection under their stated CC BY 4.0 licences. Raw archives, processed
messages and split files are ignored by Git. The aggregate statistics,
acquisition manifest and charts under `ml-service\reports` contain no message
text.

The primary research task is **Mendeley HAM versus explicitly labelled
SMISHING**. Generic SPAM is retained as a distinct source label and excluded
from the primary task; it is not assumed to be confirmed phishing. UCI is used
for corpus comparison and overlap analysis, not as a source of confirmed
smishing labels. No model is trained in Phase 3.

```powershell
cd D:\Dissertation\ScamGuard-AI\ml-service
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe preprocessing\download_data.py
.\.venv\Scripts\python.exe preprocessing\validate_data.py
.\.venv\Scripts\python.exe preprocessing\clean_data.py
.\.venv\Scripts\python.exe preprocessing\split_data.py
.\.venv\Scripts\python.exe -m pytest -q
```

The currently configured isolated environment uses Python 3.14.3. To create a
fresh one on Windows, run `py -3.14 -m venv .venv` before installing the pinned
requirements. `download_data.py --force` refreshes the archives. If automated
downloads are blocked, download the `Dataset_5971.zip` file from the
[Mendeley dataset page](https://data.mendeley.com/datasets/f45bkkt8pr/1) and
the ZIP from the [UCI dataset page](https://archive.ics.uci.edu/dataset/228/sms+spam+collection);
save them as `datasets\raw\mendeley_sms_phishing_v1.zip` and
`datasets\raw\uci_sms_spam_collection.zip`, respectively.

Validation results and exact reproduction commands are in the
[ML service guide](ml-service/README.md), with the detailed protocol in
[research/experimental-protocol-phase-4.md](research/experimental-protocol-phase-4.md)
and the results diary in
[research/research-diary/phase-4-model-development.md](research/research-diary/phase-4-model-development.md).
See also [dataset selection](research/dataset-selection.md),
[preprocessing methodology](research/data-preprocessing-methodology.md), and
[ethics and limitations](research/ethics-and-limitations.md).

```powershell
cd D:\Dissertation\ScamGuard-AI\mobile
npm run typecheck
npm run lint
```

## Security and research limitations

- API inputs are size-limited and validated; URLs are parsed but never fetched.
- Helmet, CORS allowlisting and rate limiting are enabled.
- Logs exclude bodies, query strings, and scanned text.
- History endpoints return `501 HISTORY_AUTH_REQUIRED`; do not enable history
  for unauthenticated users.
- Rule-based outputs are demonstrative and not calibrated probabilities.
- Model scores are uncalibrated classifier scores, not scam probabilities.
- Validation metrics are from one historical, OCR-derived corpus and split;
  final test evaluation remains untouched and is still required.
- Dataset-derived files remain local and may contain residual personal data
  despite email/phone redaction; aggregate outputs alone are intended for
  version control.
- Near-duplicate search is approximate (SimHash candidate blocking followed
  by edit similarity), and the downloaded corpora have substantial overlap.
- Microsoft Foundry, standalone LLMs, Agentic AI, RAG, authenticated history
  and deployment remain out of scope.

## Web development console errors

- An error mentioning `window.ethereum.selectedAddress` has no matching
  reference in ScamGuard source or installed app dependencies. `window.ethereum`
  is commonly injected by a browser wallet extension; check the error's
  stack URL for a `chrome-extension://` or `moz-extension://` origin and
  retry with extensions disabled before attributing it to the app.
- The app does not call `navigator.clipboard`. Expo Router's development
  error overlay imports `@expo/log-box`, whose web copy action calls
  `navigator.clipboard.writeText` directly. That API may be absent on an
  insecure HTTP LAN origin. This affects copying error-overlay text, not
  ScamGuard scan requests. For web on the same computer, use `localhost`;
  otherwise use a trusted HTTPS development origin. No `node_modules`
  override or global clipboard shim is used.
#   S c a m G u a r d  
 
# API documentation

Interactive OpenAPI documentation is served at `/api-docs`.
`GET /` is a convenience endpoint returning the application name, API status
and relative documentation URL.

## Endpoints

| Method | Path | Behaviour |
|---|---|---|
| GET | `/api/v1/health` | Health and service status |
| POST | `/api/v1/scans/analyse` | Analyse a message or URL; optionally select a detector |
| GET | `/api/v1/scans` | Disabled; returns `501 HISTORY_AUTH_REQUIRED` |
| GET | `/api/v1/scans/:id` | Disabled; returns `501 HISTORY_AUTH_REQUIRED` |
| DELETE | `/api/v1/scans/:id` | Disabled; returns `501 HISTORY_AUTH_REQUIRED` |
| DELETE | `/api/v1/scans` | Disabled; returns `501 HISTORY_AUTH_REQUIRED` |
| GET | `/api/v1/awareness` | UK awareness guidance and official source links |

`contentType` may be `message` or `url`. Optional `modelId` selects
`rule_based`, `logistic_regression` or `random_forest`; the default remains
`rule_based`. ML models accept message scans only. Input text is limited to
5,000 characters; JSON bodies default to a 16 KB limit. URL scans accept only
absolute HTTP(S) URLs (or `www.` URLs); the API parses but never requests the
URL.

## Response envelope

Successful responses contain `success: true`, a typed `data` object and
`requestId`. Errors contain `success: false`, an `error` with `code` and
safe `message`, and `requestId`. Validation errors may include field-level
details, never input values or stack traces.

All analysis data includes `scanId`, `risk`, `warningSigns`, `evidence`,
`recommendations`, `analysedAt` and `detectionMethod`. Rule-based analysis is
labelled `"rule-based demonstration"` and returns no confidence score. ML
responses include `modelPrediction` with the actual `HAM` or `SMISHING`
class, the requested model identifier and an uncalibrated score. That score
must not be interpreted as a probability. Logistic Regression explanations
are message-specific feature contributions; Random Forest explanations are
global feature importances, not evidence specific to the message.

The local Python service exposes `GET /health`, `GET /models` and `POST
/predict` on port 8000. Express calls it at `ML_SERVICE_URL` (default
`http://127.0.0.1:8000`). A Python service/model error is reported to the
client; the API does not silently fall back to another detector.

History remains disabled until authentication and per-user ownership
verification are implemented.

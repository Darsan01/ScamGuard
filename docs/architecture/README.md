# Architecture overview

## Current analysis request flow

1. The Expo application submits user-approved message text or a URL to the
   configured Express API.
2. The API applies request-size limits, Zod validation, rate limiting and
   CORS policy.
3. `DetectionService` routes the explicitly selected method. Rule-based
   demonstration analysis runs in Express; Logistic Regression and Random
   Forest analysis is requested from the local Python service. URL-only
   analysis remains rule-based. Neither service opens submitted URLs or
   treats message content as instructions.
4. The Python service redacts contact-like data consistently with
   preprocessing, applies a locally loaded TF-IDF/classifier pipeline, and
   returns its class and scoped feature explanation. Scores are uncalibrated
   and are not probabilities of fraud.
5. The response includes the selected detection method, actual model
   prediction where applicable, warning signs/evidence, recommendations and
   timestamp. A repository stores result metadata only; raw submitted text
   is neither logged nor persisted.

The Python service is served by FastAPI on `127.0.0.1:8000` by default. The
Express backend uses `ML_SERVICE_URL` to call it and fails explicitly if the
selected model is unavailable; it never substitutes a rule-based result.
FastAPI loads trusted local Joblib artifacts at startup. Keep the ML service
off public interfaces and regenerate artifacts only from the documented
training and validation files.

## Storage and history decision

The Mongoose schema and repository can persist analysis metadata when
`MONGODB_URI` is supplied. Development without MongoDB uses a bounded,
process-local metadata adapter. Production startup requires MongoDB.

History endpoints are intentionally implemented as disabled routes returning
`501 HISTORY_AUTH_REQUIRED`. There is no user identity or authorization in
this phase; exposing a shared scan list would leak metadata between users.
The repository includes list/delete operations for future authenticated
history implementation, but the API does not expose them before ownership
checks exist.

## Mobile routing and API configuration

Expo Router remains the mobile router and the `scamguard` link scheme is
preserved. The mobile API client reads `EXPO_PUBLIC_API_URL`; the value is
public and must never contain a secret.

## Physical device development

1. Connect the phone and development computer to the same trusted Wi-Fi.
2. In `backend/.env`, set `ENABLE_LAN_ACCESS=true` and bind `HOST` to the
   computer's active private LAN IPv4 address. The current local config uses
   `192.168.0.135`, avoiding a wildcard bind.
3. If using `HOST=0.0.0.0`, restrict Windows Firewall access to the private
   development network; do not port-forward this service.
4. In `mobile/.env`, set
   `EXPO_PUBLIC_API_URL=http://<computer-LAN-IPv4>:5000/api/v1`.
5. Restart the backend and Expo (`npx expo start --lan --clear`), then open
   the project in Expo Go on the phone.

Do not use `localhost` on a physical phone: it points to the phone itself.
The mobile API client accepts either an origin or a URL ending in `/api/v1`,
normalizing the prefix to prevent duplicate path segments. If iOS or a managed
network blocks cleartext HTTP, use a trusted local HTTPS development setup
rather than exposing the API publicly.

If the phone cannot load `http://<computer-LAN-IPv4>:5000/api/v1/health`,
check that Wi-Fi client isolation is off and that the Windows network is a
trusted Private profile. Keep the firewall enabled; allow TCP 5000 only on
that Private profile and only from the local subnet. Managed devices may
require an administrator to configure the firewall rule through Group Policy.

## Later components

The traditional classifiers are functional research prototypes, not the
final research contribution. The held-out test data have not been evaluated.
Microsoft Foundry, RAG, a hybrid agent, deployment infrastructure and
authenticated persistence remain future phases.

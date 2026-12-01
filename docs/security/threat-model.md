# Phase 2 threat model

## Scope and assumptions

This model covers the local development mobile-to-Express-to-Python flow,
the rule-based demonstration detector and the traditional text classifiers.
It does not claim production readiness. The backend binds to loopback unless
the developer explicitly opts into LAN binding. API traffic may be
unencrypted on a trusted local network.

## Assets and trust boundaries

- User-submitted message or URL while in transit and in process memory.
- Analysis metadata and results.
- MongoDB credentials and configuration, held only in server environment.
- Boundary between mobile client, network, Express API and optional MongoDB.
- Boundary between Express and the local FastAPI model service and its
  trusted local model artifacts.
- Scanned text, which is untrusted data and never executable instructions.

## Threats and mitigations

| Threat | Mitigation in Phase 2 | Residual risk |
|---|---|---|
| Oversized or malformed input | 16 KB JSON default limit; Zod non-empty, 5,000 character and URL-scheme validation | No distributed request quotas or WAF |
| XSS or unsafe browser defaults | Helmet security headers; JSON API responses | Swagger UI should be checked in deployed CSP environment |
| Cross-origin browser requests | Explicit origin allowlist; no credentialed CORS | CORS is not authentication; native requests are not constrained by browser CORS |
| Brute-force/resource abuse | Per-IP express-rate-limit | In-memory limit is per process and client IP may be shared |
| SSRF via user-provided URL | URL parsing only; no fetch, DNS, reputation lookup or redirect following | Future URL reputation service requires a separate SSRF-safe design |
| Prompt or instruction injection | No LLM/agent is used; detector treats input only as text | Future AI phases need prompt isolation and tool allowlists |
| Sensitive content in logs | Logger records method, route path, status, duration and request ID only; errors omit body and stack | Host-level process/runtime logging is outside this app |
| Cross-user history disclosure | History list/read/delete endpoints return 501 until auth and ownership are implemented | No history UX or authenticated retention yet |
| Database compromise or accidental persistence | No raw message field in schema; only analysis metadata stored | Metadata may still be sensitive; MongoDB access control and TLS are operator responsibilities |
| Development server exposed on LAN/public network | Loopback default, explicit `HOST=0.0.0.0` opt-in and firewall guidance | Developer misconfiguration can expose HTTP service |
| Unreliable classification | Explicit rule-based label; no confidence score; warnings state that low risk is not proof of safety | Rules can miss scams or flag benign content |
| ML service unavailable or response malformed | Strict response validation, bounded timeout, explicit error, no fallback to another detector | ML analysis is unavailable until the service is restored |
| Untrusted model artifact loaded | Joblib artifacts are generated locally and loaded from the configured models directory; service should remain loopback-only | Joblib deserialization is unsafe for untrusted artifacts; artifact provenance and filesystem access must be protected |
| Misinterpreted model score/explanation | Mark score uncalibrated; distinguish message-specific Logistic Regression contributions from global Random Forest importance | Features may be unstable or misleading and do not establish causal evidence |
| Dataset or model generalisation failure | Keep source labels distinct, exclude generic spam from the smishing task, and report validation-only results | Historical OCR-derived data and possible corpus artifacts can produce optimistic results; held-out test evaluation remains outstanding |

## Data minimization and retention

The API and local Python service transiently process submitted text to produce
the result. Neither persists or logs that text. Metadata repositories hold scan ID, content type,
classification, rule descriptions/evidence, recommendations, timestamp and
detection method. In-memory metadata is capped at 500 records per process.
MongoDB metadata has no TTL policy in this phase and requires an approved
retention decision before real user data is used.

## Deferred controls

Implement authentication and per-record ownership before enabling history.
Before real-world use, assess TLS, secret rotation, audit policy, database
retention/deletion, privacy notice/consent, UK GDPR lawful basis and DPIA,
security testing and production rate limiting.

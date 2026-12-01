# Security and privacy notes

Phase 2 applies request validation and size limits, Helmet headers, configurable
CORS, rate limiting, safe request logging and centralized errors. Scan content
is submitted only after an in-app disclosure; the backend does not persist or
log the raw message. URLs are parsed locally and never fetched, preventing
server-side request forgery through this detector.

MongoDB stores only analysis metadata. A bounded in-memory adapter is used
only in development/test when MongoDB is not configured. Production requires
`MONGODB_URI`. No credentials are committed; `.env.example` contains
placeholders.

Unauthenticated history routes are disabled. JWT authentication, account
ownership, secure persisted history, deployment TLS, a DPIA/legal review and
formal UK GDPR assessment remain unresolved and must be designed before
retaining identifiable scan data. See [the threat model](threat-model.md).

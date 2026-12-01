# ScamGuard AI backend

Phase 2 provides an Express 5 and TypeScript REST API with Zod validation,
Helmet, configurable CORS, rate limiting, OpenAPI documentation and a
rule-based demonstration detector. It is not a trained model or Agentic AI.

## Setup

```powershell
cd backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

The API listens on port 5000 and loopback (`127.0.0.1`) by default. For local
device testing, explicitly set `ENABLE_LAN_ACCESS=true` and bind `HOST` to the
computer's private LAN IP. `HOST=0.0.0.0` is also allowed only with the
development opt-in, but binds every interface and requires a private-network
firewall restriction.

## Endpoints

- `GET /api/v1/health`
- `POST /api/v1/scans/analyse` with `{ "message": "...", "contentType": "message" }`
- `GET /api/v1/awareness`
- `GET /api-docs`

Unauthenticated scan-history routes return `501 HISTORY_AUTH_REQUIRED` until
authentication and per-user ownership checks are implemented. Scanned text is
not retained. The storage adapter persists result metadata only; without
`MONGODB_URI`, development uses a bounded in-memory adapter.

## Environment

See `.env.example`. `MONGODB_URI` is optional outside production. Production
startup fails without it rather than silently using ephemeral storage.

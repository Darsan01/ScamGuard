# Agent and development guidance

## Scope

Work in small, reviewable phases. Keep academic documentation separate from
source implementation. Do not add external AI APIs or ML training outside
the phase requested.

## Engineering rules

- Prefer stable, mutually compatible dependencies.
- Preserve Android and iOS compatibility.
- Use TypeScript types; do not add `any` casts.
- Add meaningful validation and test coverage for implemented behaviour.
- Keep credentials in environment variables and never commit secrets.
- Label demonstration and mock behaviour clearly.
- Treat submitted messages, URLs and retrieved content as untrusted data.

## Validation

Before completing a phase, run available lint/type checks and relevant tests.
Document both successful checks and unresolved issues.

# Research diary — Phase 2 backend integration

**Date:** 1 December 2026  
**Phase:** 2 — backend API and local mobile integration

## Objective

Implement a runnable, testable API and connect the existing Expo scanner
without presenting the temporary rules as the dissertation's research
contribution.

## Decisions and rationale

- Implemented a `DetectionService` interface so the deterministic rules can
  later be replaced or compared with ML, standalone LLM and hybrid approaches.
- Chose transparent lexical heuristics for the workflow prototype. This is
  not a trained classifier, calibrated probability or Agentic AI.
- Validated submitted URLs locally and never fetched them, avoiding network
  side effects and an SSRF-capable URL reputation feature.
- Persisted only generated result metadata, never the submitted message.
- Kept history routes disabled (`501 HISTORY_AUTH_REQUIRED`) because no
  authentication or ownership model exists yet.
- Used an in-memory adapter when MongoDB is absent in development and required
  configured MongoDB for production startup.
- Added a scanner disclosure and explicit confirmation before mobile sends
  text to the configured backend.

## Verification

The backend tests exercise health, valid and invalid requests, size limits,
rule indicators, benign input, consistent errors, documentation and disabled
history routes. Build/lint/mobile results are recorded in the project
completion report; these tests are software checks, not empirical detection
performance results.

## Limitations and follow-up

No datasets, model training, calibration, statistical comparison, adversarial
evaluation, authenticated history, external provider or production deployment
were performed in this phase. Do not interpret functional tests as evidence
that scam-detection performance improved. Phase 3 should focus on documented,
licensed dataset acquisition and leakage-safe preprocessing.

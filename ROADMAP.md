# Implementation roadmap

## Phase 1 — foundation and mobile UI
- [x] Initialise monorepository
- [x] Initialise Expo React Native TypeScript application
- [x] Configure Expo Router
- [x] Create reusable UI components and theme
- [x] Implement Home, Scan, History, Awareness and Settings
- [x] Add clearly labelled mock analysis results
- [x] Complete platform bundle verification

## Phase 2 — backend API and local integration (complete)
- [x] Implement modular Express 5 TypeScript API
- [x] Add Mongoose metadata schema and optional MongoDB connection
- [x] Add bounded in-memory development metadata adapter
- [x] Add Zod validation, Helmet, CORS, rate limiting and central errors
- [x] Add temporary rule-based detector and OpenAPI documentation
- [x] Connect mobile message and URL scanning to backend
- [x] Add backend API tests, build and lint checks
- [x] Disable history routes until authentication and ownership checks exist
- [ ] Implement authenticated scan history in a later security-approved phase

The detector is a functional workflow prototype only, not the dissertation's
final research contribution. No ML model or external AI service has been
implemented in Phase 2.

## Phase 3 — dataset acquisition and preprocessing (complete)
- [x] Pin compatible Python dependencies and use an isolated virtual environment
- [x] Acquire licensed Mendeley and UCI archives from their original repositories
- [x] Record source metadata, download date, hashes, labels and licences
- [x] Validate labels, missing/invalid rows, exact/near duplicates and conflicts
- [x] Preserve source labels; define Mendeley HAM versus SMISHING as the primary task
- [x] Produce aggregate EDA statistics and charts without exporting message text
- [x] Create seed-42 stratified group splits and test for leakage
- [x] Document data handling, limitations, citations and Phase 4 protocol
- [x] Add focused preprocessing tests

No final machine-learning model is trained in Phase 3. Generic SPAM is not
treated as confirmed phishing, and UCI records are not included in the primary
smishing split.

## Phase 4 — Logistic Regression and Random Forest (complete)
- [x] Add a seeded majority-class baseline and TF-IDF text pipeline
- [x] Train Logistic Regression and Random Forest using training data only
- [x] Select model configurations using validation metrics only
- [x] Save local model artifacts and metadata; provide initial explanations
- [x] Add FastAPI health, model-list and prediction endpoints
- [x] Integrate explicit model selection through Express and the mobile scanner
- [x] Test Python API and Express-to-Python prediction flow
- [x] Record validation metrics, timing and limitations

Validation results are development results, not final test results. The
held-out test split remains untouched. See the Phase 4 protocol and research
diary for the protocol and actual results.

## Phase 5 — Microsoft Foundry LLM integration
## Phase 6 — Hybrid Agentic AI
## Phase 7 — RAG and explainability
## Phase 8 — security, privacy and adversarial testing
## Phase 9 — comparative evaluation
## Phase 10 — deployment and dissertation documentation

# Research diary — Phase 4 model development

**Date:** 1 December 2026  
**Phase:** Traditional SMS classification and local service integration

## Work completed

- Implemented the majority-class Dummy baseline, word-level TF-IDF,
  Logistic Regression and Random Forest training pipeline.
- Fit the TF-IDF vocabulary on training messages only. Used the existing
  3,836 training and 822 validation rows; did not open or use the 824-row
  held-out test split.
- Compared candidate model settings using validation SMISHING F1, followed
  by balanced accuracy, macro-F1 and training duration. No decision-threshold
  tuning was performed.
- Saved the selected model pipelines and metadata locally, and generated
  validation CSV/JSON metrics and a comparison chart.
- Added FastAPI health, model-list and prediction endpoints, then connected
  explicit Logistic Regression and Random Forest selection through Express
  and the mobile scanner. Rule-based analysis remains separately available.
- Added scoped explanations: message-specific Logistic Regression
  contributions and global Random Forest feature importance.

## Actual validation results

Validation contains 726 HAM and 96 SMISHING records. The baseline, selected
Logistic Regression and selected Random Forest achieved:

| Model | Accuracy | Balanced accuracy | Precision | Recall | F1 | FPR | FNR |
|---|---:|---:|---:|---:|---:|---:|---:|
| Majority Dummy | 0.8832 | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 1.0000 |
| Logistic Regression | 0.9976 | 0.9986 | 0.9796 | 1.0000 | 0.9897 | 0.0028 | 0.0000 |
| Random Forest | 0.9927 | 0.9688 | 1.0000 | 0.9375 | 0.9677 | 0.0000 | 0.0625 |

These are development-stage validation results, not final held-out
evaluation. The scores are unexpectedly high for the task and must be
interpreted cautiously. A qualitative synthetic message was classified
SMISHING by Logistic Regression and HAM by Random Forest; it is a smoke-test
observation, not a measured result and was not used for model selection.

## Verification and limitations

Twelve Python tests passed, including the eight existing preprocessing tests
and four API tests. Twenty-four backend tests passed; backend lint and build,
and mobile lint and typecheck passed. FastAPI `/health`, `/models`, and
synthetic `/predict` calls worked; a real mobile API-client-to-Express-to-
Python request returned a model prediction. Repeating training with seed 42
produced identical class and probability prediction fingerprints on
validation.

The results do not establish performance on contemporary real-world scams.
The source corpus is historical and screenshot/OCR-derived; label quality,
collection artifacts, class imbalance and approximate duplicate screening
remain threats to validity. Model scores are uncalibrated, not fraud
probabilities. The held-out test set must remain unused until the evaluation
protocol and model selection are frozen.

## Next step

Before any final test evaluation, freeze the selected configurations and
evaluation protocol, document any changes, then evaluate the test set once.
Do not use the test results to tune models. Phase 5 external LLM integration
remains separate and has not been started.

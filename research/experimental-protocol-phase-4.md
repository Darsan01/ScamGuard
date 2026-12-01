# Phase 4 experimental protocol and development results

This documents the completed development-stage model comparison. These
validation results are not final test results and do not demonstrate
real-world scam-detection performance.

## Research question and data

Evaluate whether traditional text classifiers can distinguish explicitly
labelled Mendeley SMISHING from Mendeley HAM. Generic SPAM and UCI records
remain outside the primary binary task. Use the fixed seed-42,
duplicate-group-safe split produced in Phase 3:

- Training: 3,836 records
- Validation: 822 records
- Test: 824 records

Exact split contents and class counts are in the local
`ml-service/datasets/splits/split_manifest.json`.

## Models and feature pipeline

The fixed pipeline uses word-level TF-IDF unigrams and bigrams
(`min_df=2`, maximum 40,000 features) and is fitted on training text only.
Random seed 42 is used for model constructors. A majority-class
`DummyClassifier` provides the baseline. Logistic Regression uses
`class_weight=balanced`; Random Forest candidate settings were compared with
and without class weighting. The classifiers treat SMISHING as the positive
class. No threshold tuning was performed.

Candidate model configurations were selected using validation SMISHING F1,
then balanced accuracy, macro-F1 and training duration. Validation was used
for development and model selection only. The held-out test split has not
been read, evaluated, or used for training or tuning.

## Validation results

Validation contains 822 records (726 HAM, 96 SMISHING). Metrics below use
threshold 0.5 where applicable. Latency is an in-process batch-derived
average on the development machine, not a production benchmark.

| Model | Accuracy | Balanced accuracy | Precision | Recall | F1 | FPR | FNR | Confusion matrix (HAM/SMISHING rows) |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Majority Dummy | 0.8832 | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 1.0000 | `[[726, 0], [96, 0]]` |
| Logistic Regression | 0.9976 | 0.9986 | 0.9796 | 1.0000 | 0.9897 | 0.0028 | 0.0000 | `[[724, 2], [0, 96]]` |
| Random Forest | 0.9927 | 0.9688 | 1.0000 | 0.9375 | 0.9677 | 0.0000 | 0.0625 | `[[726, 0], [6, 90]]` |

Logistic Regression and Random Forest model artifacts, per-model metadata,
full candidate metrics, CSV/JSON results and a comparison plot are generated
by `training/train_all.py`. The selected Logistic Regression configuration
uses `C=1.0` and balanced class weights. The selected Random Forest has 100
trees, no maximum depth, minimum split 2, minimum leaf 1 and no class
weighting. The baseline and both selected classifiers are saved as local
Joblib artifacts.

Repeated seed-42 training produced identical Logistic Regression and Random
Forest class/probability prediction hashes on validation. Runtime measurements
are expected to vary across runs.

## Evaluation procedure and interpretation

Accuracy alone is insufficient for this imbalanced task. Validation metrics
are unusually high and require caution: the data are historical,
screenshot/OCR-derived, and may contain source or collection artifacts. A
synthetic suspicious message was labelled SMISHING by Logistic Regression
but HAM by Random Forest; this is a qualitative example only, not a measured
performance result or a basis for tuning.

Do not open or use the test split until model/configuration selection and
evaluation planning are frozen. The later final evaluation should be run once
with a documented protocol, report class-specific metrics and uncertainty,
and must not be used to revise model choices.

## Limitations to report

The dataset is historical, screenshot/OCR-derived and source-labelled. The
results measure only this corpus and validation split, not contemporary
real-world scam detection. Near-duplicate candidate blocking is approximate,
and data provenance, label quality, corpus overlap, class imbalance and
generalisation remain threats to validity. Model scores are uncalibrated and
must not be presented as fraud probabilities.

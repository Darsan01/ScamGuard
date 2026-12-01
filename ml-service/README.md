# ScamGuard AI machine-learning service workspace

This workspace contains the Phase 3 dataset pipeline and Phase 4 development
models. The training pipeline compares a majority baseline, Logistic
Regression and Random Forest using training and validation data only. It
does not evaluate or use the held-out test split.

## Environment

The repository currently has an isolated `.venv` using Python 3.14.3. The
top-level packages and versions are pinned in `requirements.txt`.

```powershell
cd D:\Dissertation\ScamGuard-AI\ml-service
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

If `.venv` is already configured, do not recreate it; install the requirements
into that environment.

## Dataset sources and acquisition

The scripts download from the original public repositories:

| Dataset | DOI | Licence | Source-reported records |
|---|---|---|---:|
| SMS PHISHING DATASET FOR MACHINE LEARNING AND PATTERN RECOGNITION | `10.17632/f45bkkt8pr.1` | CC BY 4.0 | 5,971 |
| SMS Spam Collection | `10.24432/C5CC84` | CC BY 4.0 | 5,574 |

```powershell
.\.venv\Scripts\python.exe preprocessing\download_data.py
```

The downloaded archives go to `datasets\raw`; `reports\dataset_acquisition_manifest.json`
records the acquisition timestamp, source metadata, checksums and publisher
record totals. Add `--force` to download fresh copies.

If automatic acquisition is unavailable:

1. Download `Dataset_5971.zip` from the
   [original Mendeley page](https://data.mendeley.com/datasets/f45bkkt8pr/1).
2. Download the ZIP from the
   [original UCI page](https://archive.ics.uci.edu/dataset/228/sms+spam+collection).
3. Keep the files zipped and save them as
   `datasets\raw\mendeley_sms_phishing_v1.zip` and
   `datasets\raw\uci_sms_spam_collection.zip`.

The source labels and text are parsed locally. Message-embedded URLs are never
visited. Raw archives, processed text and split files are excluded from Git.

## Reproduce validation, preprocessing and splits

Run from this directory, in order:

```powershell
.\.venv\Scripts\python.exe preprocessing\validate_data.py
.\.venv\Scripts\python.exe preprocessing\clean_data.py
.\.venv\Scripts\python.exe preprocessing\split_data.py
.\.venv\Scripts\python.exe -m pytest -q
```

`validate_data.py` exports aggregate JSON/CSV statistics and PNG figures to
`reports`. It does not write message examples. `clean_data.py` writes
redacted message-level records and a decision report under the ignored
`datasets\processed` directory. `split_data.py` writes local-only CSV files and
a count-only manifest under the ignored `datasets\splits` directory.

## Initial research task

The proposed initial classification is **Mendeley HAM versus explicitly
labelled SMISHING**. Mendeley `SPAM` and UCI `spam` remain distinct generic
spam labels and are excluded from the primary task. The UCI collection does
not identify smishing separately and is used only for corpus comparison,
overlap analysis and secondary context. This avoids silently relabelling
generic spam as phishing or merging a highly overlapping corpus into the
primary evaluation set.

The initial split target is 70% training, 15% validation and 15% test, using
seed 42 and `StratifiedGroupKFold` over exact/near-duplicate groups. Actual
record proportions are written to `datasets\splits\split_manifest.json`.
Duplicate groups detected on both source and redacted text are unioned so
contact-detail masking cannot introduce exact duplicates across splits.
No learned text transformation is fit in this phase; the test set is not used
for tuning or model evaluation.

See the research documents in `..\research` for selection rationale,
preprocessing decisions, ethics, limitations and the Phase 4 protocol.

## Train the Phase 4 development models

Run from this directory after the Phase 3 split files exist:

```powershell
.\.venv\Scripts\python.exe training\train_all.py
```

The TF-IDF vocabulary is fit on training text only. Seed 42 is used for
reproducibility; model choice is based on validation SMISHING F1, followed by
balanced accuracy, macro-F1 and training duration. The script writes trusted
local Joblib models and metadata into `models`, validation metrics to
`reports/model_validation_metrics.csv` and `.json`, and a comparison figure to
`reports/figures/model_validation_comparison.png`. Generated models and
message-level data must remain local and ignored by Git.

Observed validation results (822 rows: 726 HAM, 96 SMISHING):

| Model | Accuracy | Balanced accuracy | Precision | Recall | F1 | FPR | FNR |
|---|---:|---:|---:|---:|---:|---:|---:|
| Majority Dummy | 0.8832 | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 1.0000 |
| Logistic Regression | 0.9976 | 0.9986 | 0.9796 | 1.0000 | 0.9897 | 0.0028 | 0.0000 |
| Random Forest | 0.9927 | 0.9688 | 1.0000 | 0.9375 | 0.9677 | 0.0000 | 0.0625 |

These are validation-only development metrics, unusually high and not
evidence of real-world performance. A qualitative synthetic example was
missed by Random Forest; do not treat synthetic messages as evaluation data.
See `..\research\experimental-protocol-phase-4.md` for the confusion matrices,
selection procedure and limitations.

## Run the FastAPI model service

The model files must already exist. Run from this directory:

```powershell
.\.venv\Scripts\python.exe -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Endpoints are `GET /health`, `GET /models`, and `POST /predict`. Example
request:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/predict `
  -ContentType 'application/json' `
  -Body '{"message":"Your account needs review","model_id":"logistic_regression"}'
```

Only select `logistic_regression` or `random_forest` for prediction. Responses
include the actual HAM/SMISHING class, an uncalibrated score and explanation;
Random Forest importance is global, not message-specific. The API does not
use a rule-based fallback if a model is unavailable.

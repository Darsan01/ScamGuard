# Phase 3 verification report

**Verification date:** 1 December 2026  
**Scope:** Dataset acquisition, preprocessing, exploratory analysis and
seed-42 train/validation/test preparation. No models were trained.

## Assessment summary

**Overall: PASS, with documented methodological limitations.** All 15 checks
below pass after fixing a redaction-related split leakage defect. The final
splits have no shared canonical redacted message or identified duplicate-group
ID across partitions. The data are ready for Phase 4 baseline model
development, but do not support claims of contemporary real-world performance.

## Verification checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Downloaded dataset archives exist and match recorded checksums | **PASS** | Both archives exist. Mendeley SHA-256 `9bbf3188fdad81495d8e82825648b9b63b53fc86841a3d26c02629990b233cc3` matches both the acquisition manifest and publisher checksum. UCI SHA-256 `1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3` matches its manifest entry. |
| 2 | Dataset licences and source documentation | **PASS** | Mendeley DataCite DOI metadata lists CC BY 4.0; the official UCI repository page lists CC BY 4.0. Titles, authors, DOI, dates, collection descriptions, labels, and source URLs are recorded in [dataset selection](dataset-selection.md) and the [acquisition manifest](../ml-service/reports/dataset_acquisition_manifest.json). |
| 3 | Existing Python automated tests | **PASS** | `pytest -q`: **8 passed**. `pip check`: **No broken requirements found**. |
| 4 | Complete preprocessing pipeline | **PASS** | Re-ran dataset acquisition, validation/EDA, cleaning, and splitting successfully after the fix. |
| 5 | Seed-42 reproducibility | **PASS** | Ran the split generator twice. SHA-256 values for `training.csv`, `validation.csv`, `test.csv`, and `split_manifest.json` were identical between runs. Seed: 42. |
| 6 | Exact and identified near-duplicate leakage | **PASS after fix** | The first independent audit found one exact match across validation/test after redaction. Duplicate groups are now unioned across source and redacted text before splitting. The final audit found **0** canonical exact-text overlaps and **0** shared duplicate-group IDs in every pair of splits. |
| 7 | Missing values, invalid labels and conflicting labels | **PASS** | Across 11,545 loaded rows: 0 missing/blank messages, 0 missing labels, and 0 unknown labels. The merged-corpus cleaner flags 213 conflicting duplicate groups (891 records); **0** of these mix the primary HAM and SMISHING labels. |
| 8 | Separation of HAM, SPAM and SMISHING | **PASS** | Normalized source counts are HAM 9,671, generic SPAM 1,236, and SMISHING 638. The primary task and all three final splits contain only Mendeley HAM and explicitly labelled SMISHING. UCI supplies HAM/SPAM labels, not a smishing label. |
| 9 | Generic spam is not treated as confirmed phishing | **PASS** | Generic SPAM remains a separate label and is excluded from the primary binary task; it is not relabelled as SMISHING. |
| 10 | Per-split class distributions | **PASS** | Counts and proportions below match the generated split manifest. |
| 11 | Statistical reports and visualisations contain actual data | **PASS** | Statistics JSON reports 11,545 records; statistics CSV has 44 populated rows. Three non-empty PNG charts were verified: class distribution (1440×800), message length distribution (1440×800), and URL presence by label (1600×800). |
| 12 | Raw datasets and sensitive files excluded from Git | **PASS** | `git check-ignore` confirms raw archives, processed messages, split CSVs and `backend/.env` are ignored. `git ls-files` returned no tracked paths in those data locations. The `.env` file was not opened. |
| 13 | No learned feature transformation fitted using the test set | **PASS** | No vectorizer, `fit_transform`, or `.fit(` implementation exists in the Phase 3 Python source. No model or learned transformation was trained in this phase. |
| 14 | Methodological weaknesses, leakage and ethics assessed | **PASS** | Remaining limitations and privacy risks are documented below and in [ethics and limitations](ethics-and-limitations.md). |
| 15 | Verification report with actual results and limitations | **PASS** | This report records the rerun, corrected defect, measurable results, limitations, and Phase 4 readiness decision. |

### Final split distributions

| Split | Records | HAM | SMISHING | Approx. share |
|---|---:|---:|---:|---:|
| Training | 3,836 | 3,390 | 446 | 69.97% |
| Validation | 822 | 726 | 96 | 14.99% |
| Test | 824 | 728 | 96 | 15.03% |
| **Total** | **5,482** | **4,844** | **638** | **100%** |

All three splits have zero missing or blank text and zero missing labels.
Only `ham` and `smishing` occur in these files. The input corpus is class
imbalanced: 4,844 HAM to 638 SMISHING (about 7.59:1).

## Defect found and correction

The initial split guard grouped duplicate source messages before contact
redaction. Two messages with different phone details consequently became
identical after redaction but were placed in validation and test separately.
The preprocessing helper now unions duplicate assignments computed on both
original and redacted text before conflict analysis and splitting. A regression
test covers messages that differ only by phone number. The cleaning report
records 32 redaction-collision groups in the full combined corpus.

After correction, acquisition, validation, cleaning and splitting were rerun.
The final exact-text and duplicate-group intersection audit returned zero for
all split pairs, and a second seed-42 split run reproduced all four split
artifacts byte-for-byte. The processed text retains URL patterns and urgency
indicators while redacting phone-like values and email addresses.

The aggregate EDA conflict counts (220 exact/near groups, 886 records) and
the cleaner counts (213 merged groups, 891 records) use different grouping
definitions. The cleaner unions source-text and redacted-text duplicate
edges; its counts govern primary-task exclusions and split preparation. These
metrics should not be compared as if they were calculated from identical
groups.

## Dataset and analysis results

| Source | Records | HAM | Generic SPAM | SMISHING |
|---|---:|---:|---:|---:|
| Mendeley SMS Phishing Dataset | 5,971 | 4,844 | 489 | 638 |
| UCI SMS Spam Collection | 5,574 | 4,827 | 747 | Not provided |
| **Combined normalized labels** | **11,545** | **9,671** | **1,236** | **638** |

The raw-text screening reports 4,929 exact duplicate groups, 298 approximate
near-duplicate groups (similarity threshold 0.90), and 4,886 exact messages
overlapping across sources. It also reports 285 conflicting exact-label keys
and 220 conflicting exact/near groups (886 records). The cleaned grouping
used for splitting identifies 213 conflicting groups (891 records) after
source and redacted duplicate assignments are unioned, with no HAM/SMISHING
conflict groups. Generic SPAM conflicts are not evidence that SPAM is
SMISHING.

The generated [statistics report](../ml-service/reports/dataset_statistics.json)
and charts are:

- [Class distribution](../ml-service/reports/figures/class_distribution.png)
- [Message length distribution](../ml-service/reports/figures/message_length_distribution.png)
- [URL presence by label](../ml-service/reports/figures/url_presence_by_label.png)

The local [split manifest](../ml-service/datasets/splits/split_manifest.json)
records the final counts and seed. Dataset messages and split files remain
local and ignored by Git.

## Limitations and ethical considerations

- The Mendeley source reports messages transcribed from Internet images and
  screenshots using Python, with labels based on the source. OCR and source
  label errors are possible; it is not a prospective, representative sample
  of current carrier SMS traffic.
- The SMISHING class is substantially smaller than HAM. Later evaluation
  must report class-specific metrics and must not rely on accuracy alone.
- The two sources share 4,886 exact messages. UCI's generic SPAM label is not
  a smishing ground truth, so UCI is not pooled into the primary task.
- Near-duplicate search is approximate (SimHash candidate blocking followed
  by SequenceMatcher at 0.90) and can miss variants or group different short
  messages. Duplicate grouping reduces leakage risk but does not prove
  statistical independence.
- The sources do not provide reliable per-message timestamps; a chronological
  evaluation split is not available.
- Redaction targets email addresses and phone-like sequences, not every
  possible identifier. Raw archives may contain personal data; they are
  retained locally, ignored by Git, and must not be published or sent to
  external services without a separate privacy/legal review. Embedded URLs
  were not visited.
- No model was trained, no learned text transformation was fit, and no
  model-performance result is claimed.

## Phase 4 readiness

**Ready to begin Phase 4 baseline development**, with the limitations above
carried forward. Use the fixed group-safe split; fit vectorizers and any other
learned transformations on training data only; tune against validation only;
and reserve test data for the final, single evaluation. Do not interpret
corpus performance as proof of real-world scam detection.

## References

Mishra, S. and Soni, D. (2022) *SMS PHISHING DATASET FOR MACHINE LEARNING AND
PATTERN RECOGNITION* [Data set], version 1. Mendeley Data.
https://doi.org/10.17632/f45bkkt8pr.1. Licence metadata: DataCite DOI record,
CC BY 4.0, https://api.datacite.org/dois/10.17632/f45bkkt8pr.1.

Almeida, T. and Hidalgo, J. (2011) *SMS Spam Collection* [Dataset]. UCI
Machine Learning Repository. https://doi.org/10.24432/C5CC84. Licence:
CC BY 4.0, https://archive.ics.uci.edu/dataset/228/sms+spam+collection.

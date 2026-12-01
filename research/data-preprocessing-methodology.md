# Phase 3 data preprocessing methodology

## Reproduction

From `ml-service`, run:

```powershell
.\.venv\Scripts\python.exe preprocessing\download_data.py
.\.venv\Scripts\python.exe preprocessing\validate_data.py
.\.venv\Scripts\python.exe preprocessing\clean_data.py
.\.venv\Scripts\python.exe preprocessing\split_data.py
```

The dependency versions are pinned in `ml-service/requirements.txt`. The
download manifest records source metadata and archive hashes. The raw archives
and message-level outputs remain local-only.

## Loading and label handling

The loader supports the official Mendeley ZIP containing `Dataset_5971.csv`
and the official UCI ZIP containing the tab-delimited `SMSSpamCollection`.
UTF-8 decoding is used with replacement for invalid bytes; each source record
gets a stable source-qualified row identifier. The source's original label is
preserved alongside its normalized label.

Normalization maps HAM/Legitimate to `ham`, `Smishing` to `smishing`, and
generic `Spam` to `spam`. Unrecognised or missing labels are reported and not
silently assigned. Missing/blank text is also reported. The downloaded
archives contained no missing text, missing labels or unknown labels.
The loader checks the required standardized columns and reports non-string
labels/messages. The Mendeley file's publisher-extracted URL/email/phone
columns are deliberately not used as model features; the Phase 4 task is
message-text-only.

## Duplicate and conflict analysis

Exact-text canonicalization applies Unicode NFKC, case-folding and whitespace
normalization; punctuation, URLs and message wording remain intact. Near
duplicate candidates are generated with 64-bit character-trigram SimHash
locality-sensitive blocking, then verified with `difflib.SequenceMatcher` at
similarity >= 0.90 and a maximum 12% length difference. This candidate search
is approximate and can miss near duplicates; all discovered duplicate groups
are kept within one data split.

Exact label conflicts and broader exact/near-group label conflicts are
reported separately. For the primary task, only groups containing both HAM
and explicitly labelled SMISHING are excluded. Generic SPAM is not one of
the primary binary labels; a SMISHING/SPAM overlap alone does not erase the
explicit source label. In the acquired data there were no groups mixing the
primary HAM and SMISHING labels.

Duplicate groups are detected on both original source text and redacted text,
then unioned before conflict checks and splitting. This is necessary because
masking different phone numbers or email addresses can make distinct source
messages identical in the text that a later model would receive.

## Privacy treatment

Processed local text redacts email addresses and phone-like sequences as
`[EMAIL]` and `[PHONE]`; URL patterns and wording such as urgency remain,
although contact-like components inside a URL can be masked. This is a limited
syntactic redaction, not a guarantee of full anonymisation. Names, addresses
and other indirect identifiers may remain. Raw, processed and split datasets
are ignored by Git. EDA outputs contain counts and figures, not message
examples. URLs in messages are only analysed as text and are never visited.

## Research task and split protocol

The primary task is Mendeley HAM versus explicitly labelled SMISHING.
Mendeley generic SPAM and all UCI records are excluded from primary training,
validation and test data. This prevents generic spam from being represented
as confirmed smishing and avoids exploiting the extensive cross-dataset
overlap as if it were independent evidence.

The seed-42 split uses `StratifiedGroupKFold(n_splits=20, shuffle=True)`.
Three folds are reserved for test, three for validation and fourteen for
training. Exact and detected near-duplicate groups are the grouping unit.
The test data are saved separately and remain untouched for final evaluation.
No TF-IDF or other learned text transformation is fit during Phase 3.

The actual split sizes are 3,836 training, 822 validation and 824 test records
(69.97%, 14.99% and 15.03%). The class counts are:

| Split | HAM | SMISHING | Total |
|---|---:|---:|---:|
| Training | 3,390 | 446 | 3,836 |
| Validation | 726 | 96 | 822 |
| Test | 728 | 96 | 824 |

The manifest at `ml-service/datasets/splits/split_manifest.json` is local and
contains only counts, proportions, seed and method. The pipeline checks that
no duplicate-group identifier crosses a split boundary.

## Generated EDA

Statistics are exported to `ml-service/reports/dataset_statistics.json` and
`dataset_statistics.csv`. Charts are saved under `ml-service/reports/figures`:

- `class_distribution.png`
- `message_length_distribution.png`
- `url_presence_by_label.png`

All reported values are generated from the downloaded source archives; no
statistics are manually inserted into the generated report.

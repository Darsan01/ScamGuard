# Research diary — Phase 3 dataset preparation

**Date:** 1 December 2026  
**Phase:** Dataset acquisition, preprocessing and split preparation

## Work completed

- Verified metadata and licences against the original Mendeley Data and UCI
  repository pages.
- Downloaded both CC BY 4.0 ZIP archives from their official repositories.
- Recorded UTC acquisition time and SHA-256 checksums in the generated
  acquisition manifest.
- Implemented source-aware loading, original-label preservation, validation,
  redaction, duplicate/conflict analysis, EDA and stratified group splitting.
- Defined the primary task as Mendeley HAM versus explicitly labelled
  SMISHING. Generic SPAM remains separate and UCI does not provide a
  smishing-specific label.
- Added tests for loading, labels, invalid records, duplicate conflicts,
  redaction collisions, meaningful feature preservation, split determinism
  and leakage.

## Observed results

The downloaded archives contain 5,971 Mendeley and 5,574 UCI records. The
merged source set has 11,545 rows, 0 missing/blank messages, 0 missing labels
and 0 unknown labels. The actual merged normalized label counts are 9,671 HAM,
1,236 generic SPAM and 638 SMISHING. EDA found 4,929 repeated exact-message
groups, 298 approximate near-duplicate groups, 285 exact message keys with
conflicting source labels and 4,886 exact messages shared by both datasets.

The primary split contains 5,482 Mendeley HAM/SMISHING records, with no
duplicate group mixing those two target labels. Actual split sizes are 3,836
training, 822 validation and 824 test. The requested proportions are met
closely. Eight focused automated tests pass.

## Decisions and limitations

The UCI data are not pooled with Mendeley in the primary task because UCI does
not distinguish smishing, and the datasets have high exact overlap. Generic
spam is not relabelled as phishing. Direct email/phone patterns are redacted
from processed local text; URL patterns and urgency language are kept, with
contact-like URL components masked.
Raw and message-level files are ignored by Git.

The primary dataset originates from Internet screenshots and OCR; the
near-duplicate search is approximate; and the files do not provide reliable
timestamps for chronological evaluation. No model training, external AI
integration or performance evaluation took place.

## QA follow-up — 1 December 2026

An independent audit found an exact duplicate across validation and test
after phone/email redaction. The original source messages had different
contact details, so grouping only before redaction did not prevent the
processed-text collision. The split preparation was corrected to union
duplicate groups identified on both source and redacted text. The regression
test now covers this case.

After rerunning acquisition, validation, cleaning and splitting, the cleaning
report identifies 32 redaction-collision groups in the combined sources.
Reproducibility was confirmed by identical SHA-256 hashes for all split CSVs
and the split manifest on a second seed-42 split run. The regenerated splits
have no shared canonical redacted message and no shared duplicate-group ID
between any pair of partitions. Each partition has zero missing/blank text,
zero missing labels and only HAM/SMISHING labels. No primary HAM/SMISHING
conflict groups remain.

## Next phase

Phase 4 implemented the Logistic Regression and Random Forest development
baselines. The protocol is documented in
`phase-4-model-development.md`; the held-out test split remains reserved for
future final evaluation.

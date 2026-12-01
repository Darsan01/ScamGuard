# Phase 3 dataset selection and comparison

## Research scope

The initial research task is SMS **smishing detection**, not generic spam
filtering. For the primary dataset, the proposed binary labels are:

- `ham` → non-smishing reference class
- `smishing` → explicitly labelled smishing class

Generic `spam` is retained as a separate source label and excluded from this
binary task. It is not assumed that every spam message is a scam or phishing
attempt. The primary train/validation/test data use only the Mendeley dataset,
which provides an explicit `Smishing` label. The UCI corpus is used to
characterise dataset overlap and as secondary context; it does not identify
smishing separately.

## Dataset comparison

| Property | Mendeley SMS Phishing Dataset | UCI SMS Spam Collection |
|---|---|---|
| Authors | Sandhya Mishra and Devpriya Soni | Tiago Almeida and Jos Hidalgo (as listed by UCI) |
| Original source | [Mendeley Data, version 1](https://data.mendeley.com/datasets/f45bkkt8pr/1) | [UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/228/sms+spam+collection) |
| DOI | `10.17632/f45bkkt8pr.1` | `10.24432/C5CC84` |
| Publication/repository date | 20 June 2022 | Dataset cited as 2011; donated to UCI on 21 June 2012 |
| Licence | CC BY 4.0 | CC BY 4.0 |
| Source-reported records | 5,971 | 5,574 |
| Source-reported labels | 4,844 HAM; 489 SPAM; 638 SMISHING | UCI describes HAM/SPAM; the downloaded archive contains 4,827 HAM and 747 SPAM records |
| Collection method | Images/screenshots from Internet sources were converted to text with Python, labelled by source, cleaned and given URL/email/phone attributes | 425 spam messages manually extracted from Grumbletext; 3,375 HAM messages from NUS SMS Corpus; 450 HAM messages from Caroline Tagg's thesis; and 1,002 HAM plus 322 SPAM messages from SMS Spam Corpus v.0.1 Big |
| Role in this study | Primary source for explicitly labelled SMISHING vs HAM | Dataset comparison and overlap analysis; not a primary smishing-labelled source |

The Mendeley publisher describes image/screenshot text extraction and source
based labelling. The UCI description notes that the collection is not
chronologically sorted. The downloaded files contain no reliable timestamps
for prospective chronological evaluation.

## Acquisition and observed corpus characteristics

Both original archives were downloaded on 1 December 2026 under the published
CC BY 4.0 licences. The exact UTC timestamp, SHA-256 checksums, source links
and publisher metadata are recorded in
`ml-service/reports/dataset_acquisition_manifest.json`.

The downloaded archives contain 5,971 Mendeley rows and 5,574 UCI rows
(11,545 combined). After case/whitespace/Unicode normalization, the pipeline
found 4,886 distinct exact messages in both sources. This large overlap makes
naively merging the corpora a substantial leakage risk and can entangle label
definitions with source provenance.

## Selection rationale and limitations

The Mendeley dataset is selected for the primary task because it distinguishes
`Smishing` from `Ham`, while the UCI dataset only distinguishes `ham` and
`spam`. The 4,844:638 Mendeley HAM/SMISHING source distribution is imbalanced
(about 7.59:1). The source is based on Internet-derived screenshots and OCR,
not a documented prospective sample of current carrier SMS traffic; OCR and
source-based label errors are possible. The data are historical and may not
represent current scam tactics.

The UCI dataset is valuable for comparison and for revealing duplicated
messages, but its generic spam category is not a verified phishing label.
Therefore UCI records are not included in the primary split. This is a
deliberate scope decision, not an assertion that the UCI corpus is unsuitable
for every spam-filtering experiment.

## Harvard-style dataset references

Mishra, S. and Soni, D. (2022) *SMS PHISHING DATASET FOR MACHINE LEARNING AND
PATTERN RECOGNITION* [Data set], version 1. Mendeley Data.
https://doi.org/10.17632/f45bkkt8pr.1.

Almeida, T. and Hidalgo, J. (2011) *SMS Spam Collection* [Dataset]. UCI
Machine Learning Repository. https://doi.org/10.24432/C5CC84.

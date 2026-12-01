# Dataset ethics, privacy and limitations

## Licensing and attribution

Both selected datasets state a Creative Commons Attribution 4.0 International
(CC BY 4.0) licence on their original repository pages. Their metadata and
Harvard-style citations are recorded in
[dataset selection](dataset-selection.md). Attribution must be retained for
any future redistribution or adaptation, and the original source terms should
be rechecked before publication or redistribution.

## Privacy and safe handling

Publicly available SMS corpora may still contain personal or identifying
content. Source archives are stored only under the ignored
`ml-service/datasets/raw` directory. Processed and split message files are
also ignored and are not intended for version control. The preprocessing
script redacts email addresses and phone-like sequences but does not guarantee
complete anonymisation; names, addresses, identifiers and unusual formats may
remain. Do not publish raw records or message-level outputs without a separate
privacy and licence review.

Aggregate EDA contains counts, class ratios, URL-pattern rates and message
length summaries only. The pipeline does not access URLs contained in a
message, execute message content, or send messages to an external AI service.
Downloaded text is treated as untrusted data.

## Label and sampling limitations

- The Mendeley source was built from Internet screenshots/images converted to
  text with Python. OCR errors, source selection bias and source-based label
  assignment may affect reliability.
- Mendeley generic `Spam` is not treated as confirmed phishing. Only explicit
  `Smishing` labels form the positive class.
- UCI labels are generic `ham` and `spam`; it is not a smishing ground truth.
- The observed exact cross-source overlap is substantial (4,886 canonical
  messages). The UCI corpus is therefore not pooled into the primary data.
- The primary Mendeley HAM/SMISHING data have a source class ratio of about
  7.59:1. This class imbalance should be considered in Phase 4 and later
  evaluation.
- Both corpora are historical, and neither provides suitable reliable
  timestamps for chronological holdout evaluation.
- Near-duplicate detection is approximate. SimHash blocking may miss some
  near duplicates; thresholded edit similarity may also group semantically
  different short messages.
- Redacting contact-like tokens can collapse distinct messages to identical
  processed text. Groups are therefore unioned across original and redacted
  text before splitting; this can reduce effective group independence.
- The URL statistic measures explicit `http://`, `https://` and `www.` text
  patterns, not every possible bare domain, and does not indicate maliciousness.
- Dataset counts and performance findings describe these corpora only; they
  are not evidence of real-world deployment performance.

## Research integrity

No model was trained, no result was fabricated and no confidence score or
performance metric was generated in Phase 3. The prepared splits are inputs
for a later, separately validated experimental phase.

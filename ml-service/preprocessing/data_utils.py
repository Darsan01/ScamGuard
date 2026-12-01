"""Shared loading, validation, redaction, and duplicate-detection helpers."""

from __future__ import annotations

import hashlib
import io
import json
import re
import unicodedata
import zipfile
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

import pandas as pd


ML_SERVICE_DIR = Path(__file__).resolve().parents[1]
RAW_DIR = ML_SERVICE_DIR / "datasets" / "raw"
PROCESSED_DIR = ML_SERVICE_DIR / "datasets" / "processed"
SPLITS_DIR = ML_SERVICE_DIR / "datasets" / "splits"
REPORTS_DIR = ML_SERVICE_DIR / "reports"

MENDELEY_ARCHIVE = "mendeley_sms_phishing_v1.zip"
UCI_ARCHIVE = "uci_sms_spam_collection.zip"

URL_PATTERN = re.compile(r"(?i)\b(?:https?://|www\.)[^\s<>]+")
EMAIL_PATTERN = re.compile(
    r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b"
)
PHONE_PATTERN = re.compile(r"(?<!\w)\+?\d[\d\s().-]{5,}\d(?!\w)")


def normalize_label(value: Any) -> str | None:
    """Map known source labels without equating generic spam to smishing."""
    if value is None or pd.isna(value):
        return None
    label = str(value).strip().casefold()
    if label in {"ham", "legitimate", "legit"}:
        return "ham"
    if label == "spam":
        return "spam"
    if label == "smishing":
        return "smishing"
    return None


def canonicalize_text(text: str) -> str:
    """Normalize only Unicode, case, and whitespace for duplicate comparison."""
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def _read_mendeley_archive(path: Path) -> pd.DataFrame:
    with zipfile.ZipFile(path) as archive:
        candidates = [
            name for name in archive.namelist()
            if name.casefold().endswith(".csv")
        ]
        if not candidates:
            raise ValueError(f"No CSV file found inside {path.name}")
        payload = archive.read(candidates[0])

    source = pd.read_csv(
        io.BytesIO(payload),
        encoding="utf-8-sig",
        encoding_errors="replace",
        dtype=str,
        keep_default_na=True,
    )
    columns = {str(column).strip().casefold(): column for column in source.columns}
    label_column = next(
        (columns[name] for name in ("label", "class", "category") if name in columns),
        None,
    )
    text_column = next(
        (columns[name] for name in ("text", "message", "sms", "body") if name in columns),
        None,
    )
    if label_column is None or text_column is None:
        raise ValueError(
            "Mendeley CSV must contain a label column and a text/message column; "
            f"found {list(source.columns)}"
        )

    result = pd.DataFrame({
        "dataset": "mendeley_smishing",
        "source_record_id": [f"mendeley-{index + 1:06d}" for index in range(len(source))],
        "original_label": source[label_column],
        "text": source[text_column],
    })
    return result


def _read_uci_archive(path: Path) -> pd.DataFrame:
    with zipfile.ZipFile(path) as archive:
        candidates = [
            name for name in archive.namelist()
            if Path(name).name.casefold() == "smsspamcollection"
        ]
        if not candidates:
            raise ValueError(f"SMSSpamCollection not found inside {path.name}")
        payload = archive.read(candidates[0]).decode("utf-8", errors="replace")

    rows: list[tuple[str | None, str | None]] = []
    for line in payload.splitlines():
        if not line.strip():
            rows.append((None, None))
            continue
        label, separator, message = line.partition("\t")
        rows.append((label or None, message if separator else None))

    return pd.DataFrame({
        "dataset": "uci_sms_spam",
        "source_record_id": [f"uci-{index + 1:06d}" for index in range(len(rows))],
        "original_label": [row[0] for row in rows],
        "text": [row[1] for row in rows],
    })


def load_datasets(raw_dir: Path = RAW_DIR) -> pd.DataFrame:
    """Load both supported publisher archives into one source-preserving frame."""
    mendeley_path = raw_dir / MENDELEY_ARCHIVE
    uci_path = raw_dir / UCI_ARCHIVE
    missing = [path.name for path in (mendeley_path, uci_path) if not path.is_file()]
    if missing:
        raise FileNotFoundError(
            f"Missing source archive(s): {', '.join(missing)}. "
            "Run `python preprocessing/download_data.py` or follow the manual "
            "download instructions in ml-service/README.md."
        )
    return pd.concat(
        [_read_mendeley_archive(mendeley_path), _read_uci_archive(uci_path)],
        ignore_index=True,
    )


def redact_personal_information(text: str) -> str:
    """Redact contact-like tokens while retaining URL structure."""
    def redact_contact_details(segment: str) -> str:
        segment = EMAIL_PATTERN.sub("[EMAIL]", segment)

        def redact_phone(phone_match: re.Match[str]) -> str:
            digits = sum(character.isdigit() for character in phone_match.group())
            return "[PHONE]" if digits >= 7 else phone_match.group()

        return PHONE_PATTERN.sub(redact_phone, segment)

    output: list[str] = []
    cursor = 0
    for match in URL_PATTERN.finditer(text):
        output.append(redact_contact_details(text[cursor:match.start()]))
        output.append(redact_contact_details(match.group()))
        cursor = match.end()
    output.append(redact_contact_details(text[cursor:]))
    return "".join(output)


def _character_ngrams(text: str, size: int = 3) -> set[str]:
    if len(text) < size:
        return {text} if text else set()
    return {text[index:index + size] for index in range(len(text) - size + 1)}


def _simhash(text: str, bits: int = 64) -> int:
    shingles = _character_ngrams(text)
    if not shingles:
        return 0
    weights = [0] * bits
    for shingle in shingles:
        fingerprint = int.from_bytes(
            hashlib.blake2b(shingle.encode("utf-8"), digest_size=8).digest(),
            "big",
        )
        for bit in range(bits):
            weights[bit] += 1 if fingerprint & (1 << bit) else -1
    return sum(1 << bit for bit, weight in enumerate(weights) if weight >= 0)


def assign_duplicate_groups(
    frame: pd.DataFrame,
    near_threshold: float = 0.90,
) -> tuple[list[str], dict[str, Any]]:
    """Group exact and candidate near duplicates using shingles and edit similarity."""
    texts = frame["text"].fillna("").astype(str).tolist()
    canonical = [canonicalize_text(text) for text in texts]

    unique_texts: list[str] = []
    unique_index: dict[str, int] = {}
    for text in canonical:
        if text not in unique_index:
            unique_index[text] = len(unique_texts)
            unique_texts.append(text)

    parents = list(range(len(unique_texts)))

    def find(index: int) -> int:
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    def union(first: int, second: int) -> None:
        root_first = find(first)
        root_second = find(second)
        if root_first != root_second:
            parents[root_second] = root_first

    fingerprints = [_simhash(text) for text in unique_texts]
    band_count = 8
    band_width = 64 // band_count
    band_mask = (1 << band_width) - 1
    band_index: dict[tuple[int, int], list[int]] = {}
    for index, text in enumerate(unique_texts):
        if not text:
            continue
        candidates: set[int] = set()
        fingerprint = fingerprints[index]
        for band in range(band_count):
            band_value = (fingerprint >> (band * band_width)) & band_mask
            candidates.update(band_index.get((band, band_value), ()))
        for candidate in candidates:
            other = unique_texts[candidate]
            max_length = max(len(text), len(other), 1)
            if abs(len(text) - len(other)) > max(4, int(max_length * 0.12)):
                continue
            if (fingerprint ^ fingerprints[candidate]).bit_count() > 14:
                continue
            similarity = SequenceMatcher(None, text, other, autojunk=False).ratio()
            if similarity >= near_threshold:
                union(index, candidate)
        for band in range(band_count):
            band_value = (fingerprint >> (band * band_width)) & band_mask
            band_index.setdefault((band, band_value), []).append(index)

    members: dict[int, list[str]] = {}
    for index, text in enumerate(unique_texts):
        members.setdefault(find(index), []).append(text)

    group_id_by_root: dict[int, str] = {}
    for root, grouped_texts in members.items():
        representative = min(grouped_texts)
        digest = hashlib.sha256(representative.encode("utf-8")).hexdigest()[:16]
        group_id_by_root[root] = f"dup-{digest}"

    row_group_ids = [
        group_id_by_root[find(unique_index[text])]
        for text in canonical
    ]
    exact_group_sizes = pd.Series(canonical).value_counts()
    unique_group_text_counts = {
        group_id_by_root[root]: len(grouped_texts)
        for root, grouped_texts in members.items()
    }
    summary = {
        "exact_duplicate_groups": int((exact_group_sizes > 1).sum()),
        "exact_duplicate_excess_records": int(
            sum(max(0, count - 1) for count in exact_group_sizes)
        ),
        "near_duplicate_groups": int(
            sum(1 for count in unique_group_text_counts.values() if count > 1)
        ),
        "near_similarity_threshold": near_threshold,
        "near_duplicate_candidate_method": (
            "64-bit character-trigram SimHash locality-sensitive blocking, "
            "verified with SequenceMatcher; candidate search is approximate."
        ),
    }
    return row_group_ids, summary


def merge_duplicate_group_assignments(*assignments: list[str]) -> list[str]:
    """Union groupings found on source text and on redacted model text."""
    if not assignments:
        return []
    row_count = len(assignments[0])
    if any(len(group_ids) != row_count for group_ids in assignments):
        raise ValueError("Duplicate group assignments must contain the same number of rows")

    parents = list(range(row_count))

    def find(index: int) -> int:
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    def union(first: int, second: int) -> None:
        root_first = find(first)
        root_second = find(second)
        if root_first != root_second:
            parents[root_second] = root_first

    for assignment_index, group_ids in enumerate(assignments):
        first_row_by_group: dict[str, int] = {}
        for row_index, group_id in enumerate(group_ids):
            previous = first_row_by_group.setdefault(group_id, row_index)
            union(previous, row_index)

    component_keys: dict[int, set[str]] = {}
    for row_index in range(row_count):
        root = find(row_index)
        component_keys.setdefault(root, set())
        for assignment_index, group_ids in enumerate(assignments):
            component_keys[root].add(f"{assignment_index}:{group_ids[row_index]}")

    group_id_by_root = {
        root: "dup-" + hashlib.sha256(
            "|".join(sorted(keys)).encode("utf-8")
        ).hexdigest()[:16]
        for root, keys in component_keys.items()
    }
    return [group_id_by_root[find(index)] for index in range(row_count)]


def build_cleaned_records(frame: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Validate labels, redact direct contact details, and mark research eligibility."""
    data = frame.copy().reset_index(drop=True)
    if not {"dataset", "source_record_id", "original_label", "text"}.issubset(data.columns):
        raise ValueError("Input records require dataset, source_record_id, original_label and text")

    data["normalized_label"] = data["original_label"].map(normalize_label)
    missing_text = data["text"].isna() | data["text"].astype("string").str.strip().eq("")
    missing_label = data["original_label"].isna() | data["original_label"].astype("string").str.strip().eq("")
    invalid_label = data["normalized_label"].isna() & ~missing_label
    valid = ~(missing_text | missing_label | invalid_label)
    clean = data.loc[valid].copy().reset_index(drop=True)

    original_texts = clean["text"].astype(str)
    redacted_texts = original_texts.map(redact_personal_information)
    source_group_ids, source_duplicate_summary = assign_duplicate_groups(clean)
    redacted_frame = pd.DataFrame({"text": redacted_texts})
    redacted_group_ids, redacted_duplicate_summary = assign_duplicate_groups(redacted_frame)
    group_ids = merge_duplicate_group_assignments(
        source_group_ids,
        redacted_group_ids,
    )
    clean["duplicate_group_id"] = group_ids
    raw_canonical = original_texts.map(canonicalize_text)
    redacted_canonical = redacted_texts.map(canonicalize_text)
    redaction_collisions = pd.DataFrame({
        "raw_canonical": raw_canonical,
        "redacted_canonical": redacted_canonical,
        "duplicate_group_id": group_ids,
    })
    collision_keys = set(
        redaction_collisions.groupby("redacted_canonical")["raw_canonical"]
        .nunique()
        .loc[lambda counts: counts > 1]
        .index
    )
    redaction_collision_groups = set(
        redaction_collisions.loc[
            redaction_collisions["redacted_canonical"].isin(collision_keys),
            "duplicate_group_id",
        ]
    )
    labels_per_group = clean.groupby("duplicate_group_id")["normalized_label"].nunique()
    conflicting_groups = set(labels_per_group[labels_per_group > 1].index)
    clean["conflicting_label_group"] = clean["duplicate_group_id"].isin(conflicting_groups)
    primary_labels_per_group = (
        clean.loc[clean["normalized_label"].isin(["ham", "smishing"])]
        .groupby("duplicate_group_id")["normalized_label"]
        .nunique()
    )
    primary_conflicting_groups = set(
        primary_labels_per_group[primary_labels_per_group > 1].index
    )
    clean["primary_task_conflicting_group"] = clean["duplicate_group_id"].isin(
        primary_conflicting_groups
    )

    clean["research_label"] = clean["normalized_label"].where(
        clean["normalized_label"].isin(["ham", "smishing"]),
        pd.NA,
    )
    clean["research_eligible"] = (
        clean["dataset"].eq("mendeley_smishing")
        & clean["research_label"].notna()
        & ~clean["primary_task_conflicting_group"]
    )
    clean["text"] = redacted_texts
    clean = clean[
        [
            "dataset",
            "source_record_id",
            "original_label",
            "normalized_label",
            "research_label",
            "research_eligible",
            "duplicate_group_id",
            "conflicting_label_group",
            "primary_task_conflicting_group",
            "text",
        ]
    ]

    report = {
        "input_records": int(len(data)),
        "valid_records": int(valid.sum()),
        "missing_or_blank_text_records": int(missing_text.sum()),
        "missing_label_records": int(missing_label.sum()),
        "unknown_label_records": int(invalid_label.sum()),
        "conflicting_label_groups": len(conflicting_groups),
        "records_in_conflicting_label_groups": int(
            clean["conflicting_label_group"].sum()
        ),
        "primary_task_conflicting_groups": len(primary_conflicting_groups),
        "records_in_primary_task_conflicting_groups": int(
            clean["primary_task_conflicting_group"].sum()
        ),
        "records_eligible_for_primary_research_task": int(
            clean["research_eligible"].sum()
        ),
        "excluded_generic_spam_records": int(clean["normalized_label"].eq("spam").sum()),
        "exact_duplicate_groups": source_duplicate_summary["exact_duplicate_groups"],
        "exact_duplicate_excess_records": source_duplicate_summary[
            "exact_duplicate_excess_records"
        ],
        "near_duplicate_groups": source_duplicate_summary["near_duplicate_groups"],
        "near_similarity_threshold": source_duplicate_summary[
            "near_similarity_threshold"
        ],
        "near_duplicate_candidate_method": source_duplicate_summary[
            "near_duplicate_candidate_method"
        ],
        "redacted_exact_duplicate_groups": redacted_duplicate_summary[
            "exact_duplicate_groups"
        ],
        "redacted_near_duplicate_groups": redacted_duplicate_summary[
            "near_duplicate_groups"
        ],
        "redaction_collision_groups": len(redaction_collision_groups),
        "duplicate_groups_used_for_splitting": int(
            clean["duplicate_group_id"].nunique()
        ),
        "decisions": [
            "Decode source text as UTF-8, replacing invalid byte sequences, and report missing or unknown labels/text before exclusion.",
            "Preserve each source's original label and store normalized labels separately.",
            "Use source labels and message text only; do not use publisher-extracted URL/email/phone columns as model features.",
            "Canonicalize duplicate keys with Unicode NFKC, case-folding and whitespace collapse while retaining punctuation and URL patterns.",
            "Candidate near duplicates use 64-bit character-trigram SimHash blocking and SequenceMatcher similarity >= 0.90.",
            "Union duplicate groups detected on original and redacted text so PII masking cannot create cross-split exact duplicates.",
            "Do not map generic spam to smishing; generic spam is excluded from the primary task.",
            "Use only Mendeley HAM and SMISHING records for the primary task.",
            "Exclude groups mixing HAM and SMISHING from primary splits; generic SPAM is not a primary task label.",
            "Redact email addresses and phone-like sequences while retaining URL patterns.",
            "Keep raw, processed and split message files outside version control.",
        ],
    }
    return clean, report


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, default=str) + "\n",
        encoding="utf-8",
    )

from __future__ import annotations

import zipfile
from pathlib import Path

import pandas as pd

from preprocessing.data_utils import (
    assign_duplicate_groups,
    build_cleaned_records,
    load_datasets,
    normalize_label,
    redact_personal_information,
)
from preprocessing.split_data import make_splits


def _write_zip(path: Path, entries: dict[str, bytes]) -> None:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, payload in entries.items():
            archive.writestr(name, payload)


def test_loads_supported_archives_and_preserves_source_labels(tmp_path: Path) -> None:
    mendeley_csv = (
        "LABEL,TEXT,URL,EMAIL,PHONE\n"
        "Smishing,URGENT click https://example.test,1,0,0\n"
        "ham,Hello there,0,0,0\n"
    ).encode("utf-8")
    _write_zip(tmp_path / "mendeley_sms_phishing_v1.zip", {
        "Dataset_5971.csv": mendeley_csv,
    })
    _write_zip(tmp_path / "uci_sms_spam_collection.zip", {
        "SMSSpamCollection": b"ham\tA legitimate message\nspam\tA generic advert\n",
        "readme": b"dataset notes",
    })

    frame = load_datasets(tmp_path)

    assert len(frame) == 4
    assert frame.loc[0, "original_label"] == "Smishing"
    assert frame.loc[2, "original_label"] == "ham"
    assert frame.loc[2, "text"] == "A legitimate message"
    assert set(frame["dataset"]) == {"mendeley_smishing", "uci_sms_spam"}


def test_label_mapping_keeps_generic_spam_distinct() -> None:
    assert normalize_label("Legitimate") == "ham"
    assert normalize_label("SMISHING") == "smishing"
    assert normalize_label("Spam") == "spam"
    assert normalize_label("phishing") is None


def test_missing_text_and_unknown_labels_are_reported() -> None:
    frame = pd.DataFrame([
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "1",
            "original_label": "ham",
            "text": "valid",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "2",
            "original_label": "smishing",
            "text": " ",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "3",
            "original_label": "unreviewed",
            "text": "unknown label",
        },
    ])

    cleaned, report = build_cleaned_records(frame)

    assert len(cleaned) == 1
    assert report["missing_or_blank_text_records"] == 1
    assert report["unknown_label_records"] == 1
    assert cleaned.loc[0, "original_label"] == "ham"


def test_duplicate_detection_flags_near_duplicates_and_conflicting_labels() -> None:
    frame = pd.DataFrame([
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "1",
            "original_label": "ham",
            "text": "URGENT click https://example.test now",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "2",
            "original_label": "smishing",
            "text": "URGENT click https://example.test now",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "3",
            "original_label": "ham",
            "text": "URGENT click https://example.test now!",
        },
    ])

    group_ids, summary = assign_duplicate_groups(frame)
    cleaned, report = build_cleaned_records(frame)

    assert len(set(group_ids)) == 1
    assert summary["exact_duplicate_groups"] == 1
    assert summary["near_duplicate_groups"] == 1
    assert cleaned["conflicting_label_group"].all()
    assert report["conflicting_label_groups"] == 1
    assert not cleaned["research_eligible"].any()


def test_generic_spam_overlap_does_not_invalidate_explicit_smishing_label() -> None:
    frame = pd.DataFrame([
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "1",
            "original_label": "smishing",
            "text": "Claim your prize at https://example.test",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "2",
            "original_label": "spam",
            "text": "Claim your prize at https://example.test",
        },
    ])

    cleaned, report = build_cleaned_records(frame)

    smishing = cleaned.loc[cleaned["normalized_label"].eq("smishing")].iloc[0]
    assert smishing["conflicting_label_group"]
    assert not smishing["primary_task_conflicting_group"]
    assert smishing["research_eligible"]
    assert report["primary_task_conflicting_groups"] == 0


def test_redaction_preserves_urgency_and_url_patterns() -> None:
    message = (
        "URGENT: call +1 212 555 0199, email help@example.test, "
        "then open https://example.test/claim?phone=2125550123"
    )

    redacted = redact_personal_information(message)

    assert "URGENT" in redacted
    assert "[PHONE]" in redacted
    assert "[EMAIL]" in redacted
    assert "https://example.test/claim" in redacted
    assert "phone=[PHONE]" in redacted


def test_redaction_collisions_are_grouped_before_splitting() -> None:
    frame = pd.DataFrame([
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "1",
            "original_label": "smishing",
            "text": "URGENT call 2125550199",
        },
        {
            "dataset": "mendeley_smishing",
            "source_record_id": "2",
            "original_label": "smishing",
            "text": "URGENT call 6465550182",
        },
    ])

    cleaned, report = build_cleaned_records(frame)

    assert cleaned.loc[0, "text"] == cleaned.loc[1, "text"]
    assert cleaned.loc[0, "duplicate_group_id"] == cleaned.loc[1, "duplicate_group_id"]
    assert report["redaction_collision_groups"] == 1


def test_group_splits_are_reproducible_and_have_no_duplicate_leakage() -> None:
    records = []
    for label in ("ham", "smishing"):
        for index in range(40):
            group_id = f"{label}-{index}"
            record = {
                "dataset": "mendeley_smishing",
                "source_record_id": f"{label}-{index}",
                "original_label": label,
                "normalized_label": label,
                "research_label": label,
                "research_eligible": "True",
                "duplicate_group_id": group_id,
                "conflicting_label_group": "False",
                "primary_task_conflicting_group": "False",
                "text": f"{label} message with unique token {index}",
            }
            records.append(record)
            if index < 3:
                records.append({**record, "source_record_id": f"{label}-{index}-duplicate"})
    frame = pd.DataFrame(records)

    first = make_splits(frame)
    second = make_splits(frame)

    for split_name in ("training", "validation", "test"):
        assert first[split_name]["source_record_id"].tolist() == second[split_name]["source_record_id"].tolist()
    group_sets = {
        name: set(part["duplicate_group_id"])
        for name, part in first.items()
    }
    assert not (group_sets["training"] & group_sets["validation"])
    assert not (group_sets["training"] & group_sets["test"])
    assert not (group_sets["validation"] & group_sets["test"])
    total = sum(len(part) for part in first.values())
    assert abs(len(first["training"]) / total - 0.70) < 0.05
    assert abs(len(first["validation"]) / total - 0.15) < 0.05
    assert abs(len(first["test"]) / total - 0.15) < 0.05
    assert set(first["training"]["research_label"]) == {"ham", "smishing"}
    assert set(first["validation"]["research_label"]) == {"ham", "smishing"}
    assert set(first["test"]["research_label"]) == {"ham", "smishing"}

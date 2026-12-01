"""Validate both datasets and generate non-message EDA statistics and charts."""

from __future__ import annotations

import json
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

if __package__:
    from .data_utils import (
        REPORTS_DIR,
        assign_duplicate_groups,
        canonicalize_text,
        load_datasets,
        normalize_label,
        write_json,
    )
else:
    from data_utils import (
        REPORTS_DIR,
        assign_duplicate_groups,
        canonicalize_text,
        load_datasets,
        normalize_label,
        write_json,
    )


def summarize(frame: pd.DataFrame) -> dict[str, object]:
    required_columns = {
        "dataset",
        "source_record_id",
        "original_label",
        "text",
    }
    missing_columns = required_columns - set(frame.columns)
    if missing_columns:
        raise ValueError(f"Loaded dataset is missing required columns: {sorted(missing_columns)}")

    data = frame.copy()
    data["normalized_label"] = data["original_label"].map(normalize_label)
    text = data["text"].fillna("").astype(str)
    data["message_length"] = text.str.len()
    data["has_url"] = text.str.contains(r"(?i)\b(?:https?://|www\.)", regex=True)
    valid_text = data["text"].notna() & text.str.strip().ne("")
    valid_records = data.loc[valid_text & data["normalized_label"].notna()].copy()

    group_ids, duplicate_summary = assign_duplicate_groups(
        data.loc[valid_text].reset_index(drop=True)
    )
    valid_text_data = data.loc[valid_text].copy().reset_index(drop=True)
    valid_text_data["duplicate_group_id"] = group_ids
    mixed_source_groups = (
        valid_text_data.groupby("duplicate_group_id")["dataset"].nunique() > 1
    )
    labelled_text_data = valid_text_data.loc[
        valid_text_data["normalized_label"].notna()
    ]
    labels_per_duplicate_group = labelled_text_data.groupby(
        "duplicate_group_id"
    )["normalized_label"].nunique()
    conflicting_duplicate_groups = set(
        labels_per_duplicate_group[labels_per_duplicate_group > 1].index
    )
    exact_keys = {}
    for dataset, part in valid_text_data.groupby("dataset"):
        exact_keys[dataset] = {
            "keys": set(part["text"].map(canonicalize_text)),
        }
    overlap_count = 0
    if len(exact_keys) >= 2:
        values = list(exact_keys.values())
        overlap_count = len(values[0]["keys"] & values[1]["keys"])

    original_labels = {
        dataset: {
            str(label): int(count)
            for label, count in part["original_label"].value_counts(dropna=False).items()
        }
        for dataset, part in data.groupby("dataset")
    }
    normalized_counts = {
        str(label): int(count)
        for label, count in valid_records["normalized_label"].value_counts().items()
    }
    primary = valid_text_data[
        (valid_text_data["dataset"] == "mendeley_smishing")
        & valid_text_data["normalized_label"].isin(["ham", "smishing"])
    ]
    primary_counts = primary["normalized_label"].value_counts()
    primary_labels_per_group = primary.groupby("duplicate_group_id")[
        "normalized_label"
    ].nunique()
    primary_conflicting_groups = set(
        primary_labels_per_group[primary_labels_per_group > 1].index
    )
    primary_eligible = primary[
        ~primary["duplicate_group_id"].isin(primary_conflicting_groups)
    ]
    eligible_counts = primary_eligible["normalized_label"].value_counts()
    source_imbalance_ratio = (
        float(primary_counts.max() / primary_counts.min())
        if len(primary_counts) == 2 and primary_counts.min() > 0
        else None
    )
    eligible_imbalance_ratio = (
        float(eligible_counts.max() / eligible_counts.min())
        if len(eligible_counts) == 2 and eligible_counts.min() > 0
        else None
    )
    length_stats = {
        "count": int(valid_text.sum()),
        "mean": float(data.loc[valid_text, "message_length"].mean()),
        "median": float(data.loc[valid_text, "message_length"].median()),
        "p25": float(data.loc[valid_text, "message_length"].quantile(0.25)),
        "p75": float(data.loc[valid_text, "message_length"].quantile(0.75)),
        "p95": float(data.loc[valid_text, "message_length"].quantile(0.95)),
        "max": int(data.loc[valid_text, "message_length"].max()),
    }
    url_counts = {
        str(label): {
            "records": int(len(part)),
            "with_url": int(part["has_url"].sum()),
            "url_rate": float(part["has_url"].mean()) if len(part) else 0.0,
        }
        for label, part in valid_records.groupby("normalized_label")
    }
    labels_by_exact_message = (
        valid_records.assign(
            canonical=valid_records["text"].map(
                canonicalize_text
            )
        )
        .groupby("canonical")["normalized_label"]
        .nunique()
    )

    return {
        "schema_validation": {
            "required_columns": sorted(required_columns),
            "all_required_columns_present": True,
            "non_string_label_records": int(
                sum(
                    not isinstance(value, str)
                    for value in frame["original_label"].dropna()
                )
            ),
            "non_string_message_records": int(
                sum(
                    not isinstance(value, str)
                    for value in frame["text"].dropna()
                )
            ),
        },
        "total_records": int(len(data)),
        "records_by_dataset": {
            str(dataset): int(count)
            for dataset, count in data["dataset"].value_counts().items()
        },
        "original_label_distribution_by_dataset": original_labels,
        "normalized_label_distribution": normalized_counts,
        "missing_or_blank_text_records": int((~valid_text).sum()),
        "missing_label_records": int(
            (
                data["original_label"].isna()
                | data["original_label"].astype("string").str.strip().eq("")
            ).sum()
        ),
        "unknown_label_records": int(
            (
                data["normalized_label"].isna()
                & data["original_label"].notna()
                & data["original_label"].astype("string").str.strip().ne("")
            ).sum()
        ),
        "exact_duplicate_message_groups": duplicate_summary["exact_duplicate_groups"],
        "exact_duplicate_excess_records": duplicate_summary["exact_duplicate_excess_records"],
        "near_duplicate_groups": duplicate_summary["near_duplicate_groups"],
        "near_duplicate_similarity_threshold": duplicate_summary["near_similarity_threshold"],
        "conflicting_exact_label_groups": int((labels_by_exact_message > 1).sum()),
        "conflicting_exact_or_near_label_groups": len(conflicting_duplicate_groups),
        "records_in_conflicting_exact_or_near_label_groups": int(
            labelled_text_data["duplicate_group_id"]
            .isin(conflicting_duplicate_groups)
            .sum()
        ),
        "cross_dataset_exact_message_overlap": int(overlap_count),
        "cross_dataset_exact_or_near_duplicate_groups": int(mixed_source_groups.sum()),
        "message_length_characters": length_stats,
        "url_presence_by_label": url_counts,
        "primary_task_source_class_distribution": {
            str(label): int(count) for label, count in primary_counts.items()
        },
        "primary_task_source_class_imbalance_ratio": source_imbalance_ratio,
        "primary_task_conflicting_groups": len(primary_conflicting_groups),
        "primary_task_eligible_records": int(len(primary_eligible)),
        "primary_task_eligible_class_distribution": {
            str(label): int(count) for label, count in eligible_counts.items()
        },
        "primary_task_eligible_class_imbalance_ratio": eligible_imbalance_ratio,
        "primary_task_included_labels": ["ham", "smishing"],
        "generic_spam_is_not_treated_as_phishing": True,
    }


def create_figures(frame: pd.DataFrame) -> None:
    figures_dir = REPORTS_DIR / "figures"
    figures_dir.mkdir(parents=True, exist_ok=True)

    counts = (
        frame.assign(normalized_label=frame["original_label"].map(normalize_label))
        .groupby(["dataset", "normalized_label"], dropna=False)
        .size()
        .unstack(fill_value=0)
    )
    ax = counts.plot(kind="bar", figsize=(9, 5), rot=0)
    ax.set_title("Original dataset label counts (labels normalized for display)")
    ax.set_xlabel("Source dataset")
    ax.set_ylabel("Records")
    ax.legend(title="Source label")
    plt.tight_layout()
    plt.savefig(figures_dir / "class_distribution.png", dpi=160)
    plt.close()

    texts = frame["text"].dropna().astype(str)
    lengths = texts.str.len()
    upper = float(lengths.quantile(0.99)) if len(lengths) else 0
    plt.figure(figsize=(9, 5))
    plt.hist(lengths.clip(upper=upper), bins=40)
    plt.title("Message length distribution (character count; clipped at 99th percentile)")
    plt.xlabel("Characters")
    plt.ylabel("Records")
    plt.tight_layout()
    plt.savefig(figures_dir / "message_length_distribution.png", dpi=160)
    plt.close()

    url_rows = []
    for dataset, part in frame.groupby("dataset"):
        text = part["text"].fillna("").astype(str)
        labels = part["original_label"].map(normalize_label)
        for label in sorted(labels.dropna().unique()):
            selected = part.loc[labels.eq(label), "text"].fillna("").astype(str)
            url_rows.append((
                f"{dataset}\n{label}",
                int(selected.str.contains(r"(?i)\b(?:https?://|www\.)", regex=True).sum()),
                int(len(selected)),
            ))
    xlabels = [row[0] for row in url_rows]
    rates = [row[1] / row[2] if row[2] else 0 for row in url_rows]
    plt.figure(figsize=(10, 5))
    plt.bar(xlabels, rates)
    plt.title("Messages containing URL patterns by source label")
    plt.ylabel("Proportion")
    plt.xticks(rotation=30, ha="right")
    plt.tight_layout()
    plt.savefig(figures_dir / "url_presence_by_label.png", dpi=160)
    plt.close()


def write_statistics_csv(stats: dict[str, object]) -> None:
    rows: list[dict[str, object]] = []
    for key, value in stats.items():
        if isinstance(value, dict):
            for subkey, subvalue in value.items():
                rows.append({"metric": key, "category": subkey, "value": json.dumps(subvalue)})
        else:
            rows.append({"metric": key, "category": "", "value": json.dumps(value)})
    pd.DataFrame(rows).to_csv(REPORTS_DIR / "dataset_statistics.csv", index=False)


def main() -> None:
    frame = load_datasets()
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    stats = summarize(frame)
    create_figures(frame)
    write_json(REPORTS_DIR / "dataset_statistics.json", stats)
    write_statistics_csv(stats)
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    print(f"Figures: {REPORTS_DIR / 'figures'}")


if __name__ == "__main__":
    main()

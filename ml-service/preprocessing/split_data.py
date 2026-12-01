"""Create reproducible, duplicate-group-safe train/validation/test splits."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

if __package__:
    from .data_utils import PROCESSED_DIR, SPLITS_DIR, write_json
else:
    from data_utils import PROCESSED_DIR, SPLITS_DIR, write_json


SPLIT_SEED = 42
SPLIT_FOLDS = 20


def make_splits(
    frame: pd.DataFrame,
    random_state: int = SPLIT_SEED,
    n_splits: int = SPLIT_FOLDS,
) -> dict[str, pd.DataFrame]:
    required = {
        "dataset",
        "normalized_label",
        "research_label",
        "research_eligible",
        "duplicate_group_id",
        "primary_task_conflicting_group",
    }
    if not required.issubset(frame.columns):
        raise ValueError(f"Processed records are missing columns: {sorted(required - set(frame.columns))}")

    conflict = frame["primary_task_conflicting_group"].map(
        lambda value: str(value).strip().casefold() in {"true", "1", "yes"}
    )
    eligible = frame[
        frame["dataset"].eq("mendeley_smishing")
        & frame["normalized_label"].isin(["ham", "smishing"])
        & ~conflict
    ].copy().reset_index(drop=True)
    if eligible.empty:
        raise ValueError("No eligible Mendeley HAM/SMISHING records are available for splitting")
    if eligible["research_label"].nunique() != 2:
        raise ValueError("The primary split requires both HAM and SMISHING classes")
    if eligible.groupby("research_label")["duplicate_group_id"].nunique().min() < n_splits:
        raise ValueError(
            f"Each class needs at least {n_splits} distinct duplicate groups for "
            "stratified group splitting"
        )

    splitter = StratifiedGroupKFold(
        n_splits=n_splits,
        shuffle=True,
        random_state=random_state,
    )
    fold_by_row = np.full(len(eligible), -1, dtype=int)
    for fold_number, (_, fold_indices) in enumerate(
        splitter.split(
            eligible["text"],
            eligible["research_label"],
            groups=eligible["duplicate_group_id"],
        )
    ):
        fold_by_row[fold_indices] = fold_number
    if (fold_by_row < 0).any():
        raise RuntimeError("Some eligible records were not assigned to a split fold")

    partitions = {
        "test": eligible.loc[np.isin(fold_by_row, [0, 1, 2])].copy(),
        "validation": eligible.loc[np.isin(fold_by_row, [3, 4, 5])].copy(),
        "training": eligible.loc[~np.isin(fold_by_row, [0, 1, 2, 3, 4, 5])].copy(),
    }
    group_sets = {
        name: set(part["duplicate_group_id"])
        for name, part in partitions.items()
    }
    if (
        group_sets["training"] & group_sets["validation"]
        or group_sets["training"] & group_sets["test"]
        or group_sets["validation"] & group_sets["test"]
    ):
        raise RuntimeError("Duplicate group leakage detected after split generation")
    return partitions


def main() -> None:
    input_path = PROCESSED_DIR / "cleaned_records.csv"
    if not input_path.is_file():
        raise FileNotFoundError(
            f"{input_path} is missing; run `python preprocessing/clean_data.py` first."
        )
    frame = pd.read_csv(input_path, dtype=str, keep_default_na=False)
    splits = make_splits(frame)
    SPLITS_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {
        "random_seed": SPLIT_SEED,
        "split_method": (
            "StratifiedGroupKFold with 20 folds; three folds each for test and "
            "validation, with the remaining 14 folds for training."
        ),
        "target_proportions": {
            "training": 0.70,
            "validation": 0.15,
            "test": 0.15,
        },
        "source_and_task": (
            "Mendeley HAM versus SMISHING only; generic SPAM and UCI records are "
            "not used as confirmed smishing labels."
        ),
        "record_counts": {},
        "class_counts": {},
        "duplicate_group_counts": {},
    }
    for name, part in splits.items():
        part.to_csv(SPLITS_DIR / f"{name}.csv", index=False)
        manifest["record_counts"][name] = int(len(part))
        manifest["class_counts"][name] = {
            str(label): int(count)
            for label, count in part["research_label"].value_counts().items()
        }
        manifest["duplicate_group_counts"][name] = int(
            part["duplicate_group_id"].nunique()
        )
    manifest["realized_proportions"] = {
        name: count / sum(manifest["record_counts"].values())
        for name, count in manifest["record_counts"].items()
    }
    write_json(SPLITS_DIR / "split_manifest.json", manifest)
    print(json.dumps(manifest, indent=2))
    print(f"Split files: {SPLITS_DIR}")


if __name__ == "__main__":
    main()

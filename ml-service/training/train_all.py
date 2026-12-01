"""Train baseline and candidate models using training and validation splits only."""

from __future__ import annotations

import copy
import csv
import hashlib
import json
import sys
import time
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Any

import joblib
import matplotlib
import numpy as np
import pandas as pd
matplotlib.use("Agg")
from matplotlib import pyplot as plt
from sklearn.dummy import DummyClassifier
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

ML_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(ML_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SERVICE_DIR))

from preprocessing.data_utils import SPLITS_DIR, redact_personal_information  # noqa: E402
from training.modeling import (  # noqa: E402
    FEATURE_CONFIG,
    MODEL_IDS,
    MODEL_VERSION,
    RANDOM_SEED,
    create_logistic_regression,
    create_random_forest,
    create_vectorizer,
    make_pipeline,
)

MODELS_DIR = ML_SERVICE_DIR / "models"
REPORTS_DIR = ML_SERVICE_DIR / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"
POSITIVE_LABEL = "smishing"
LABELS = ["ham", "smishing"]

LOGISTIC_CONFIGS: list[dict[str, Any]] = [
    {"C": c, "class_weight": weight}
    for c in (0.1, 1.0, 10.0)
    for weight in (None, "balanced")
]
RANDOM_FOREST_CONFIGS: list[dict[str, Any]] = [
    {
        "n_estimators": 100,
        "max_depth": None,
        "min_samples_split": 2,
        "min_samples_leaf": 1,
        "class_weight": None,
    },
    {
        "n_estimators": 100,
        "max_depth": None,
        "min_samples_split": 2,
        "min_samples_leaf": 1,
        "class_weight": "balanced",
    },
    {
        "n_estimators": 200,
        "max_depth": 30,
        "min_samples_split": 2,
        "min_samples_leaf": 1,
        "class_weight": "balanced_subsample",
    },
    {
        "n_estimators": 100,
        "max_depth": 20,
        "min_samples_split": 5,
        "min_samples_leaf": 2,
        "class_weight": "balanced",
    },
]


def _read_split(path: Path) -> pd.DataFrame:
    if not path.is_file():
        raise FileNotFoundError(f"Required development split is missing: {path.name}")
    frame = pd.read_csv(path, dtype=str, keep_default_na=False)
    required = {"research_label", "text"}
    if not required.issubset(frame.columns):
        raise ValueError(f"{path.name} is missing required columns: {sorted(required - set(frame.columns))}")
    frame = frame.loc[:, ["research_label", "text"]].copy()
    frame["research_label"] = frame["research_label"].str.strip().str.casefold()
    if frame.empty or frame["text"].str.strip().eq("").any():
        raise ValueError(f"{path.name} contains no rows or blank messages")
    if not set(frame["research_label"]).issubset(LABELS):
        raise ValueError(f"{path.name} contains a label outside HAM/SMISHING")
    if set(frame["research_label"]) != set(LABELS):
        raise ValueError(f"{path.name} must contain both HAM and SMISHING")
    return frame


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _package_version(package: str) -> str:
    try:
        return version(package)
    except PackageNotFoundError:
        return "unknown"


def _evaluate(
    model: Any,
    validation_texts: list[str],
    validation_labels: np.ndarray,
) -> dict[str, Any]:
    prediction_input = (
        validation_texts
        if hasattr(model, "named_steps")
        else np.zeros((len(validation_labels), 1))
    )
    started = time.perf_counter()
    predictions = model.predict(prediction_input)
    prediction_seconds = time.perf_counter() - started

    classifier = (
        model.named_steps["classifier"]
        if hasattr(model, "named_steps")
        else model
    )
    probabilities = model.predict_proba(prediction_input)
    positive_index = list(classifier.classes_).index(POSITIVE_LABEL)
    positive_scores = probabilities[:, positive_index]
    matrix = confusion_matrix(validation_labels, predictions, labels=LABELS)
    true_negative, false_positive, false_negative, true_positive = (
        int(value) for value in matrix.ravel()
    )
    specificity = (
        true_negative / (true_negative + false_positive)
        if true_negative + false_positive
        else 0.0
    )
    false_positive_rate = (
        false_positive / (false_positive + true_negative)
        if false_positive + true_negative
        else 0.0
    )
    false_negative_rate = (
        false_negative / (false_negative + true_positive)
        if false_negative + true_positive
        else 0.0
    )

    return {
        "accuracy": float(accuracy_score(validation_labels, predictions)),
        "balanced_accuracy": float(balanced_accuracy_score(validation_labels, predictions)),
        "precision_smishing": float(
            precision_score(validation_labels, predictions, pos_label=POSITIVE_LABEL, zero_division=0)
        ),
        "recall_smishing": float(
            recall_score(validation_labels, predictions, pos_label=POSITIVE_LABEL, zero_division=0)
        ),
        "f1_smishing": float(
            f1_score(validation_labels, predictions, pos_label=POSITIVE_LABEL, zero_division=0)
        ),
        "macro_f1": float(f1_score(validation_labels, predictions, average="macro", zero_division=0)),
        "specificity_ham": float(specificity),
        "false_positive_rate": float(false_positive_rate),
        "false_negative_rate": float(false_negative_rate),
        "roc_auc": float(roc_auc_score(validation_labels == POSITIVE_LABEL, positive_scores)),
        "average_precision": float(
            average_precision_score(validation_labels == POSITIVE_LABEL, positive_scores)
        ),
        "confusion_matrix": {
            "labels": LABELS,
            "matrix": matrix.astype(int).tolist(),
            "true_negative": true_negative,
            "false_positive": false_positive,
            "false_negative": false_negative,
            "true_positive": true_positive,
        },
        "validation_prediction_seconds": float(prediction_seconds),
        "prediction_latency_ms_per_message": float(
            prediction_seconds * 1000 / len(validation_labels)
        ),
    }


def _fit_candidate(
    model_id: str,
    config: dict[str, Any],
    vectorizer: Any,
    train_matrix: Any,
    training_labels: np.ndarray,
    validation_texts: list[str],
    validation_labels: np.ndarray,
    vectorizer_fit_seconds: float,
) -> tuple[dict[str, Any], Any]:
    if model_id == "logistic_regression":
        classifier = create_logistic_regression(
            c=float(config["C"]),
            class_weight=config["class_weight"],
        )
    else:
        classifier = create_random_forest(
            n_estimators=int(config["n_estimators"]),
            max_depth=config["max_depth"],
            min_samples_split=int(config["min_samples_split"]),
            min_samples_leaf=int(config["min_samples_leaf"]),
            class_weight=config["class_weight"],
        )

    fit_started = time.perf_counter()
    classifier.fit(train_matrix, training_labels)
    classifier_fit_seconds = time.perf_counter() - fit_started
    pipeline = make_pipeline(copy.deepcopy(vectorizer), classifier)
    result = {
        "model_id": model_id,
        "configuration": config,
        "training_time_seconds": float(vectorizer_fit_seconds + classifier_fit_seconds),
        **_evaluate(pipeline, validation_texts, validation_labels),
    }
    return result, pipeline


def _select_best(results: list[dict[str, Any]]) -> dict[str, Any]:
    return max(
        results,
        key=lambda result: (
            result["f1_smishing"],
            result["balanced_accuracy"],
            result["macro_f1"],
            -result["training_time_seconds"],
        ),
    )


def _write_comparison_chart(selected_results: list[dict[str, Any]]) -> Path:
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    metrics = [
        ("accuracy", "Accuracy"),
        ("balanced_accuracy", "Balanced accuracy"),
        ("precision_smishing", "SMISHING precision"),
        ("recall_smishing", "SMISHING recall"),
        ("f1_smishing", "SMISHING F1"),
        ("macro_f1", "Macro F1"),
    ]
    x_positions = np.arange(len(metrics))
    width = 0.24
    figure, axis = plt.subplots(figsize=(12, 6))
    for model_index, result in enumerate(selected_results):
        values = [result[metric] for metric, _ in metrics]
        axis.bar(
            x_positions + (model_index - 1) * width,
            values,
            width,
            label=result["display_name"],
        )
    axis.set_xticks(x_positions, [label for _, label in metrics], rotation=20, ha="right")
    axis.set_ylim(0, 1)
    axis.set_ylabel("Validation score")
    axis.set_title("Phase 4 model comparison — validation set only")
    axis.legend()
    axis.grid(axis="y", alpha=0.2)
    figure.tight_layout()
    path = FIGURES_DIR / "model_validation_comparison.png"
    figure.savefig(path, dpi=160)
    plt.close(figure)
    return path


def train_all() -> dict[str, Any]:
    """Fit candidates on training only and select using validation metrics."""
    training_path = SPLITS_DIR / "training.csv"
    validation_path = SPLITS_DIR / "validation.csv"
    training = _read_split(training_path)
    validation = _read_split(validation_path)

    training_texts = [
        redact_personal_information(text) for text in training["text"].tolist()
    ]
    validation_texts = [
        redact_personal_information(text) for text in validation["text"].tolist()
    ]
    training_labels = training["research_label"].to_numpy()
    validation_labels = validation["research_label"].to_numpy()

    vectorizer = create_vectorizer()
    vectorizer_started = time.perf_counter()
    training_matrix = vectorizer.fit_transform(training_texts)
    vectorizer_fit_seconds = time.perf_counter() - vectorizer_started

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    all_results: list[dict[str, Any]] = []
    selected_pipelines: dict[str, tuple[dict[str, Any], Any]] = {}

    dummy = DummyClassifier(strategy="most_frequent")
    dummy_started = time.perf_counter()
    dummy.fit(np.zeros((len(training_labels), 1)), training_labels)
    dummy_training_seconds = time.perf_counter() - dummy_started
    dummy_result = {
        "model_id": "dummy_classifier",
        "display_name": "Majority Dummy",
        "configuration": {"strategy": "most_frequent", "threshold": 0.5},
        "training_time_seconds": float(dummy_training_seconds),
        **_evaluate(dummy, validation_texts, validation_labels),
    }
    all_results.append(dummy_result)

    for model_id, configs in (
        ("logistic_regression", LOGISTIC_CONFIGS),
        ("random_forest", RANDOM_FOREST_CONFIGS),
    ):
        model_results: list[dict[str, Any]] = []
        pipelines: dict[str, Any] = {}
        for config in configs:
            result, pipeline = _fit_candidate(
                model_id,
                config,
                vectorizer,
                training_matrix,
                training_labels,
                validation_texts,
                validation_labels,
                vectorizer_fit_seconds,
            )
            result["display_name"] = (
                "Logistic Regression" if model_id == "logistic_regression" else "Random Forest"
            )
            model_results.append(result)
            pipelines[json.dumps(config, sort_keys=True)] = pipeline
            all_results.append(result)
            print(
                f"Validated {model_id} {json.dumps(config, sort_keys=True)}: "
                f"SMISHING F1={result['f1_smishing']:.4f}, "
                f"balanced accuracy={result['balanced_accuracy']:.4f}"
            )
        selected = _select_best(model_results)
        selected_pipelines[model_id] = (
            selected,
            pipelines[json.dumps(selected["configuration"], sort_keys=True)],
        )

    joblib.dump(dummy, MODELS_DIR / "dummy_classifier.joblib", compress=3)
    _write_json(
        MODELS_DIR / "dummy_classifier.json",
        _metadata("dummy_classifier", dummy_result, training, validation, training_path, validation_path),
    )

    selected_results = [dummy_result]
    selected_metadata: dict[str, Any] = {}
    for model_id, (selected, pipeline) in selected_pipelines.items():
        selected["display_name"] = (
            "Logistic Regression" if model_id == "logistic_regression" else "Random Forest"
        )
        joblib.dump(pipeline, MODELS_DIR / f"{model_id}.joblib", compress=3)
        metadata = _metadata(
            model_id,
            selected,
            training,
            validation,
            training_path,
            validation_path,
        )
        _write_json(MODELS_DIR / f"{model_id}.json", metadata)
        selected_metadata[model_id] = metadata
        selected_results.append(selected)

    comparison_path = _write_comparison_chart(selected_results)
    csv_path = REPORTS_DIR / "model_validation_metrics.csv"
    fieldnames = [
        "model_id",
        "display_name",
        "configuration",
        "training_time_seconds",
        "validation_prediction_seconds",
        "prediction_latency_ms_per_message",
        "accuracy",
        "balanced_accuracy",
        "precision_smishing",
        "recall_smishing",
        "f1_smishing",
        "macro_f1",
        "specificity_ham",
        "false_positive_rate",
        "false_negative_rate",
        "roc_auc",
        "average_precision",
        "confusion_matrix",
    ]
    with csv_path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fieldnames)
        writer.writeheader()
        for result in all_results:
            writer.writerow({
                key: json.dumps(result[key], sort_keys=True)
                if key in {"configuration", "confusion_matrix"}
                else result[key]
                for key in fieldnames
            })

    report = {
        "phase": 4,
        "model_version": MODEL_VERSION,
        "random_seed": RANDOM_SEED,
        "positive_label": POSITIVE_LABEL,
        "threshold": 0.5,
        "threshold_policy": "Estimator default decision threshold; no threshold tuning.",
        "selection_policy": (
            "Choose each model family configuration by validation SMISHING F1, "
            "then balanced accuracy, macro F1, and lower training time."
        ),
        "data_accessed": {
            "training_records": len(training),
            "validation_records": len(validation),
            "training_sha256": _sha256(training_path),
            "validation_sha256": _sha256(validation_path),
            "held_out_test_split_opened": False,
        },
        "class_counts": {
            "training": {str(k): int(v) for k, v in training["research_label"].value_counts().items()},
            "validation": {str(k): int(v) for k, v in validation["research_label"].value_counts().items()},
        },
        "feature_config": FEATURE_CONFIG,
        "software_versions": {
            package: _package_version(package)
            for package in ("numpy", "pandas", "scikit-learn", "joblib", "matplotlib")
        },
        "selected_models": selected_metadata,
        "validation_candidates": all_results,
        "reports": {
            "metrics_csv": str(csv_path.relative_to(ML_SERVICE_DIR)),
            "comparison_chart": str(comparison_path.relative_to(ML_SERVICE_DIR)),
        },
        "limitations": [
            "Validation results are development-stage results, not final held-out test results.",
            "Classifier scores are uncalibrated and are not probabilities of real-world fraud.",
            "The historical dataset and approximate duplicate screening limit external validity.",
        ],
    }
    json_path = REPORTS_DIR / "model_validation_metrics.json"
    _write_json(json_path, report)
    print(json.dumps({
        "selected_validation_results": [
            {
                "model_id": result["model_id"],
                "configuration": result["configuration"],
                "accuracy": result["accuracy"],
                "balanced_accuracy": result["balanced_accuracy"],
                "precision_smishing": result["precision_smishing"],
                "recall_smishing": result["recall_smishing"],
                "f1_smishing": result["f1_smishing"],
                "false_positive_rate": result["false_positive_rate"],
                "false_negative_rate": result["false_negative_rate"],
                "confusion_matrix": result["confusion_matrix"],
                "training_time_seconds": result["training_time_seconds"],
                "prediction_latency_ms_per_message": result["prediction_latency_ms_per_message"],
            }
            for result in selected_results
        ],
        "models_dir": str(MODELS_DIR),
        "metrics_json": str(json_path),
        "metrics_csv": str(csv_path),
        "comparison_chart": str(comparison_path),
        "held_out_test_split_opened": False,
    }, indent=2))
    return report


def _metadata(
    model_id: str,
    result: dict[str, Any],
    training: pd.DataFrame,
    validation: pd.DataFrame,
    training_path: Path,
    validation_path: Path,
) -> dict[str, Any]:
    return {
        "model_id": model_id,
        "model_version": MODEL_VERSION,
        "random_seed": RANDOM_SEED,
        "positive_label": POSITIVE_LABEL,
        "decision_threshold": 0.5,
        "threshold_policy": "Estimator default; no threshold tuning.",
        "configuration": result["configuration"],
        "feature_config": FEATURE_CONFIG if model_id != "dummy_classifier" else None,
        "selection_metric": "validation F1 for SMISHING",
        "training_records": len(training),
        "validation_records": len(validation),
        "training_class_counts": {
            str(k): int(v) for k, v in training["research_label"].value_counts().items()
        },
        "validation_class_counts": {
            str(k): int(v) for k, v in validation["research_label"].value_counts().items()
        },
        "training_sha256": _sha256(training_path),
        "validation_sha256": _sha256(validation_path),
        "training_time_seconds": result["training_time_seconds"],
        "validation_metrics": result,
        "software_versions": {
            package: _package_version(package)
            for package in ("numpy", "pandas", "scikit-learn", "joblib")
        },
        "score_note": "Uncalibrated model score; not a probability of fraud.",
    }


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    train_all()

"""Shared model construction and evidence extraction."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


RANDOM_SEED = 42
MODEL_VERSION = "1.0.0"
MODEL_IDS = ("logistic_regression", "random_forest")
FEATURE_CONFIG: dict[str, Any] = {
    "analyzer": "word",
    "ngram_range": [1, 2],
    "min_df": 2,
    "max_features": 40000,
    "strip_accents": "unicode",
    "sublinear_tf": True,
    "lowercase": True,
}


def create_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        analyzer=FEATURE_CONFIG["analyzer"],
        ngram_range=tuple(FEATURE_CONFIG["ngram_range"]),
        min_df=FEATURE_CONFIG["min_df"],
        max_features=FEATURE_CONFIG["max_features"],
        strip_accents=FEATURE_CONFIG["strip_accents"],
        sublinear_tf=FEATURE_CONFIG["sublinear_tf"],
        lowercase=FEATURE_CONFIG["lowercase"],
        dtype=np.float32,
    )


def create_logistic_regression(
    *,
    c: float = 1.0,
    class_weight: str | None = None,
) -> LogisticRegression:
    return LogisticRegression(
        C=c,
        class_weight=class_weight,
        max_iter=2000,
        random_state=RANDOM_SEED,
        solver="liblinear",
    )


def create_random_forest(
    *,
    n_estimators: int = 100,
    max_depth: int | None = None,
    min_samples_split: int = 2,
    min_samples_leaf: int = 1,
    class_weight: str | None = None,
) -> RandomForestClassifier:
    return RandomForestClassifier(
        n_estimators=n_estimators,
        max_depth=max_depth,
        min_samples_split=min_samples_split,
        min_samples_leaf=min_samples_leaf,
        max_features="sqrt",
        class_weight=class_weight,
        random_state=RANDOM_SEED,
        n_jobs=1,
    )


def make_pipeline(
    vectorizer: TfidfVectorizer,
    classifier: LogisticRegression | RandomForestClassifier,
) -> Pipeline:
    return Pipeline([
        ("tfidf", vectorizer),
        ("classifier", classifier),
    ])


def explain_prediction(
    pipeline: Pipeline,
    text: str,
    predicted_class: str,
    *,
    limit: int = 6,
) -> dict[str, Any]:
    """Return local LR contributions or explicitly global RF importances."""
    classifier = pipeline.named_steps["classifier"]
    vectorizer: TfidfVectorizer = pipeline.named_steps["tfidf"]
    terms = vectorizer.get_feature_names_out()

    if isinstance(classifier, LogisticRegression):
        row = vectorizer.transform([text]).tocsr()
        coefficients = classifier.coef_[0]
        contributions = row.data * coefficients[row.indices]
        order = np.argsort(contributions)
        if predicted_class == "smishing":
            selected = order[::-1][:limit]
        else:
            selected = order[:limit]
        return {
            "type": "local_linear_contributions",
            "scope": "This message",
            "description": (
                "Signed TF-IDF feature contributions from the Logistic Regression "
                "model; positive values support SMISHING and negative values support HAM."
            ),
            "features": [
                {
                    "term": str(terms[row.indices[index]]),
                    "contribution": float(contributions[index]),
                }
                for index in selected
                if contributions[index] != 0
            ],
        }

    if isinstance(classifier, RandomForestClassifier):
        importances = classifier.feature_importances_
        selected = np.argsort(importances)[::-1][:limit]
        return {
            "type": "global_feature_importance",
            "scope": "Training data and model",
            "description": (
                "Global Random Forest feature importances, not evidence specific "
                "to this message."
            ),
            "features": [
                {
                    "term": str(terms[index]),
                    "importance": float(importances[index]),
                }
                for index in selected
                if importances[index] > 0
            ],
        }

    return {
        "type": "unavailable",
        "scope": "None",
        "description": "No explanation method is available for this classifier.",
        "features": [],
    }

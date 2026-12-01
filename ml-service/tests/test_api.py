"""API tests use tiny synthetic examples, never the held-out research split."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import joblib
import httpx
from fastapi import FastAPI
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from api.main import create_app


TRAINING_EXAMPLES = [
    "hello friend see you later",
    "meeting at the cafe tomorrow",
    "claim your prize immediately",
    "verify your account password now",
]
TRAINING_LABELS = ["ham", "ham", "smishing", "smishing"]


def send(
    app: FastAPI,
    method: str,
    path: str,
    *,
    json_body: dict[str, object] | None = None,
) -> httpx.Response:
    async def perform_request() -> httpx.Response:
        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as client:
                return await client.request(method, path, json=json_body)

    return asyncio.run(perform_request())


def write_model(model_dir: Path, model_id: str) -> None:
    model_dir.mkdir(parents=True, exist_ok=True)
    classifier = (
        LogisticRegression(random_state=42, solver="liblinear")
        if model_id == "logistic_regression"
        else RandomForestClassifier(n_estimators=5, random_state=42)
    )
    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=1)),
        ("classifier", classifier),
    ])
    pipeline.fit(TRAINING_EXAMPLES, TRAINING_LABELS)
    joblib.dump(pipeline, model_dir / f"{model_id}.joblib")
    (model_dir / f"{model_id}.json").write_text(
        json.dumps({"model_id": model_id, "model_version": "test-version"}),
        encoding="utf-8",
    )


def test_health_and_models_report_missing_artifacts_without_crashing(tmp_path: Path) -> None:
    app = create_app(tmp_path)
    health = send(app, "GET", "/health")
    models = send(app, "GET", "/models")
    prediction = send(
        app,
        "POST",
        "/predict",
        json_body={"model_id": "logistic_regression", "message": "verify password"},
    )

    assert health.status_code == 200
    assert health.json()["status"] == "degraded"
    assert all(not model["available"] for model in models.json()["models"])
    assert prediction.status_code == 503
    assert prediction.json()["detail"]["code"] == "MODEL_UNAVAILABLE"


def test_logistic_regression_prediction_includes_local_explanation(tmp_path: Path) -> None:
    write_model(tmp_path, "logistic_regression")
    response = send(
        create_app(tmp_path),
        "POST",
        "/predict",
        json_body={
            "model_id": "logistic_regression",
            "message": "claim your prize immediately",
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["predicted_class"] == "smishing"
    assert result["model_version"] == "test-version"
    assert result["explanation"]["type"] == "local_linear_contributions"
    assert "uncalibrated" in result["score_note"].casefold()
    assert result["latency_ms"] >= 0


def test_random_forest_prediction_labels_explanation_as_global(tmp_path: Path) -> None:
    write_model(tmp_path, "random_forest")
    response = send(
        create_app(tmp_path),
        "POST",
        "/predict",
        json_body={"model_id": "random_forest", "message": "hello friend"},
    )

    assert response.status_code == 200
    assert response.json()["explanation"]["type"] == "global_feature_importance"


def test_prediction_rejects_empty_oversized_and_unknown_fields(tmp_path: Path) -> None:
    write_model(tmp_path, "logistic_regression")
    app = create_app(tmp_path)
    empty = send(
        app,
        "POST",
        "/predict",
        json_body={"model_id": "logistic_regression", "message": " "},
    )
    oversized = send(
        app,
        "POST",
        "/predict",
        json_body={"model_id": "logistic_regression", "message": "x" * 5001},
    )
    unknown = send(
        app,
        "POST",
        "/predict",
        json_body={
            "model_id": "logistic_regression",
            "message": "hello",
            "unexpected": True,
        },
    )

    assert empty.status_code == 422
    assert oversized.status_code == 422
    assert unknown.status_code == 422

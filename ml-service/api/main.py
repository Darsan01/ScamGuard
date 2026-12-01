"""FastAPI endpoints for local, trained SMS classifier artifacts."""

from __future__ import annotations

import json
import logging
import pickle
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

import joblib
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sklearn.pipeline import Pipeline

from preprocessing.data_utils import redact_personal_information
from training.modeling import MODEL_IDS, explain_prediction


LOGGER = logging.getLogger("scamguard.ml")
ML_SERVICE_DIR = Path(__file__).resolve().parents[1]
DEFAULT_MODELS_DIR = ML_SERVICE_DIR / "models"
SUPPORTED_MODELS = {
    "logistic_regression": "Logistic Regression",
    "random_forest": "Random Forest",
}


@dataclass
class LoadedModel:
    pipeline: Pipeline
    metadata: dict[str, Any]


@dataclass
class ModelRegistry:
    loaded: dict[str, LoadedModel] = field(default_factory=dict)
    unavailable: dict[str, str] = field(default_factory=dict)


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=5000)
    model_id: Literal["logistic_regression", "random_forest"]


class ExplanationFeature(BaseModel):
    term: str
    contribution: float | None = None
    importance: float | None = None


class PredictionExplanation(BaseModel):
    type: str
    scope: str
    description: str
    features: list[ExplanationFeature]


class PredictionResponse(BaseModel):
    predicted_class: Literal["ham", "smishing"]
    model_id: Literal["logistic_regression", "random_forest"]
    model_version: str
    smishing_score: float
    score_note: str
    explanation: PredictionExplanation
    latency_ms: float
    limitations: list[str]


def load_model_registry(model_dir: Path = DEFAULT_MODELS_DIR) -> ModelRegistry:
    registry = ModelRegistry()
    for model_id in MODEL_IDS:
        artifact_path = model_dir / f"{model_id}.joblib"
        metadata_path = model_dir / f"{model_id}.json"
        if not artifact_path.is_file() or not metadata_path.is_file():
            registry.unavailable[model_id] = "Model artifact is not installed."
            continue

        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
            if (
                not isinstance(metadata, dict)
                or metadata.get("model_id") != model_id
                or not isinstance(metadata.get("model_version"), str)
            ):
                raise ValueError("Model metadata does not match the artifact.")
            pipeline = joblib.load(artifact_path)
            if (
                not isinstance(pipeline, Pipeline)
                or "tfidf" not in pipeline.named_steps
                or "classifier" not in pipeline.named_steps
                or not hasattr(pipeline.named_steps["classifier"], "predict_proba")
            ):
                raise ValueError("Model artifact has an unsupported pipeline shape.")
            registry.loaded[model_id] = LoadedModel(pipeline, metadata)
        except (
            OSError,
            EOFError,
            ValueError,
            TypeError,
            AttributeError,
            ImportError,
            pickle.UnpicklingError,
        ) as error:
            registry.unavailable[model_id] = "Model artifact could not be loaded."
            LOGGER.error(
                "model_load_failed model_id=%s error_type=%s",
                model_id,
                type(error).__name__,
            )
    return registry


def create_app(model_dir: Path = DEFAULT_MODELS_DIR) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.model_registry = load_model_registry(model_dir)
        yield

    application = FastAPI(
        title="ScamGuard AI ML Service",
        version="1.0.0",
        description=(
            "Local SMS HAM/SMISHING classifier service. Scores are uncalibrated "
            "and do not represent verified fraud probabilities."
        ),
        lifespan=lifespan,
    )

    @application.get("/health")
    def health(request: Request) -> dict[str, Any]:
        registry: ModelRegistry = request.app.state.model_registry
        status = "ok" if len(registry.loaded) == len(SUPPORTED_MODELS) else "degraded"
        return {
            "status": status,
            "service": "scamguard-ml-service",
            "loaded_models": sorted(registry.loaded),
            "unavailable_models": sorted(registry.unavailable),
        }

    @application.get("/models")
    def models(request: Request) -> dict[str, Any]:
        registry: ModelRegistry = request.app.state.model_registry
        entries = []
        for model_id, display_name in SUPPORTED_MODELS.items():
            loaded = registry.loaded.get(model_id)
            entries.append({
                "model_id": model_id,
                "name": display_name,
                "available": loaded is not None,
                "model_version": loaded.metadata["model_version"] if loaded else None,
            })
        return {"models": entries}

    @application.post(
        "/predict",
        response_model=PredictionResponse,
        response_model_exclude_none=True,
    )
    def predict(payload: PredictionRequest, request: Request) -> PredictionResponse:
        registry: ModelRegistry = request.app.state.model_registry
        loaded = registry.loaded.get(payload.model_id)
        if loaded is None:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "MODEL_UNAVAILABLE",
                    "message": "The requested trained model is unavailable.",
                },
            )

        safe_text = redact_personal_information(payload.message)
        pipeline = loaded.pipeline
        classifier = pipeline.named_steps["classifier"]
        started = time.perf_counter()
        try:
            prediction = str(pipeline.predict([safe_text])[0]).casefold()
            probabilities = pipeline.predict_proba([safe_text])[0]
            classes = list(classifier.classes_)
            if prediction not in {"ham", "smishing"} or "smishing" not in classes:
                raise ValueError("The classifier returned unsupported research labels.")
            predicted_class: Literal["ham", "smishing"] = (
                "ham" if prediction == "ham" else "smishing"
            )
            smishing_score = float(probabilities[classes.index("smishing")])
            explanation = explain_prediction(pipeline, safe_text, predicted_class)
        except (ValueError, TypeError, AttributeError) as error:
            LOGGER.error(
                "prediction_failed model_id=%s error_type=%s",
                payload.model_id,
                type(error).__name__,
            )
            raise HTTPException(
                status_code=500,
                detail={
                    "code": "PREDICTION_FAILED",
                    "message": "The trained model could not produce a valid prediction.",
                },
            ) from None
        latency_ms = (time.perf_counter() - started) * 1000
        limitations = [
            "Trained on a historical SMS dataset; not proof of real-world scam detection.",
            "The SMISHING score is uncalibrated and must not be interpreted as a fraud probability.",
        ]
        if payload.model_id == "random_forest":
            limitations.append(
                "The Random Forest explanation is global feature importance, not message-specific evidence."
            )
        return PredictionResponse(
            predicted_class=predicted_class,
            model_id=payload.model_id,
            model_version=loaded.metadata["model_version"],
            smishing_score=smishing_score,
            score_note="Uncalibrated model score; not a probability of fraud.",
            explanation=explanation,
            latency_ms=round(latency_ms, 3),
            limitations=limitations,
        )

    return application


app = create_app()

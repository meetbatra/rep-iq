"""
routes/predict.py

Defines the POST /predict endpoint.
Validates the incoming request and delegates inference to services/predictor.py.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, field_validator
from services import predictor

router = APIRouter()

# ── Request / Response schemas ────────────────────────────────────────────────

VALID_EXERCISES = {"squat", "pushup"}
EXPECTED_FEATURE_COUNT = 8


class PredictRequest(BaseModel):
    exercise: str
    features: list[float]

    @field_validator("exercise")
    @classmethod
    def exercise_must_be_valid(cls, v: str) -> str:
        if v not in VALID_EXERCISES:
            raise ValueError(f"exercise must be one of {sorted(VALID_EXERCISES)}")
        return v

    @field_validator("features")
    @classmethod
    def features_must_have_eight_values(cls, v: list[float]) -> list[float]:
        if len(v) != EXPECTED_FEATURE_COUNT:
            raise ValueError(
                f"features must contain exactly {EXPECTED_FEATURE_COUNT} values, got {len(v)}"
            )
        return v


class PredictResponse(BaseModel):
    exercise: str
    prediction: str   # "correct" or "incorrect"
    confidence: float  # percentage, e.g. 93.3


# ── Endpoint ──────────────────────────────────────────────────────────────────

@router.post("/predict", response_model=PredictResponse)
async def predict_endpoint(body: PredictRequest):
    """
    Run pose-correction inference for a given exercise.

    - **exercise**: "squat" or "pushup"
    - **features**: exactly 8 floats representing joint angles and ratios
    """
    try:
        result = predictor.predict(body.exercise, body.features)
    except ValueError as exc:
        # Covers unknown exercise or missing model (edge case if model failed to load)
        raise HTTPException(status_code=400, detail=str(exc))

    return PredictResponse(
        exercise=body.exercise,
        prediction=result["prediction"],
        confidence=result["confidence"],
    )

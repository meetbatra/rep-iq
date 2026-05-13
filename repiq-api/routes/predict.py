"""
routes/predict.py

Defines the POST /predict endpoint.
Validates the incoming request and delegates inference to services/predictor.py.
"""

from fastapi import APIRouter, HTTPException
from schemas.predict import PredictRequest, PredictResponse
from services import predictor
from services.suggestions import generate_rep_suggestion

router = APIRouter()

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

    suggestion = generate_rep_suggestion(body.exercise, result["prediction"], body.features)

    return PredictResponse(
        exercise=body.exercise,
        prediction=result["prediction"],
        confidence=result["confidence"],
        suggestion=suggestion,
    )

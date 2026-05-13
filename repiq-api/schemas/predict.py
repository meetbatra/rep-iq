from pydantic import BaseModel, field_validator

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
    suggestion: str | None = None

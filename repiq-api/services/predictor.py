"""
services/predictor.py

Handles model loading at startup and runs inference for squat/pushup prediction.
Models are expected to be scikit-learn classifiers stored as .pkl files.
"""

import os
import pickle
import numpy as np

# ── Global model registry ────────────────────────────────────────────────────
# Populated once during app lifespan startup; keyed by exercise name.
_models: dict = {}

# Directory containing the .pkl model files (relative to this file's location)
_MODELS_DIR = os.path.join(os.path.dirname(__file__), "..", "models")

# Mapping: exercise name → expected .pkl filename
_MODEL_FILES = {
    "squat": "squat_model.pkl",
    "pushup": "pushup_model.pkl",
}

# Human-readable feature order for documentation / debugging
FEATURE_ORDER = {
    "squat": [
        "knee_min", "knee_range", "knee_mean",
        "back_min", "back_range", "back_mean",
        "back_at_bottom", "back_knee_ratio",
    ],
    "pushup": [
        "elbow_min", "elbow_range", "elbow_mean",
        "back_min", "back_range", "back_mean",
        "back_at_bottom", "back_elbow_ratio",
    ],
}


def load_models() -> None:
    """
    Load all exercise models from the models/ directory into memory.
    Called once at application startup via the lifespan context manager.
    Raises FileNotFoundError if a required model file is missing.
    """
    for exercise, filename in _MODEL_FILES.items():
        model_path = os.path.abspath(os.path.join(_MODELS_DIR, filename))

        if not os.path.exists(model_path):
            raise FileNotFoundError(
                f"Model file not found for '{exercise}': {model_path}\n"
                "Please place the .pkl file in the models/ directory before starting the server."
            )

        with open(model_path, "rb") as f:
            _models[exercise] = pickle.load(f)

        print(f"[predictor] Loaded model for '{exercise}' from {model_path}")


def predict(exercise: str, features: list[float]) -> dict:
    """
    Run inference for a given exercise using the pre-loaded model.

    Args:
        exercise: One of "squat" or "pushup".
        features: A list of exactly 8 floats in the expected order for that exercise.

    Returns:
        A dict with:
            - prediction (str): "correct" or "incorrect"
            - confidence (float): probability of the predicted class, as a percentage (0–100)

    Raises:
        ValueError: If the exercise is unknown or no model is loaded.
    """
    model = _models.get(exercise)
    if model is None:
        raise ValueError(
            f"No model loaded for exercise '{exercise}'. "
            "Ensure load_models() has been called and the .pkl file exists."
        )

    # Convert to 2-D numpy array — shape (1, 8) — as scikit-learn expects
    X = np.array(features, dtype=float).reshape(1, -1)

    # Predicted class index (0 → incorrect, 1 → correct — matches training label encoding)
    pred_class = model.predict(X)[0]

    # Probability for each class; take the probability of the predicted class
    proba = model.predict_proba(X)[0]
    confidence = round(float(proba[pred_class]) * 100, 1)

    prediction_label = "correct" if pred_class == 1 else "incorrect"

    return {
        "prediction": prediction_label,
        "confidence": confidence,
    }

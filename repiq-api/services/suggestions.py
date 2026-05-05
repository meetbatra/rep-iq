"""
services/suggestions.py

Thin dispatcher layer — routes per-rep feedback to the correct exercise module.

To add a new exercise:
  1. Create services/exercises/<name>.py and implement get_correction_cue(features) -> str
  2. Register it in services/exercises/__init__.py

No exercise logic lives here.
"""

import random
from prompts.coaching import POSITIVE_CUES
from services.exercises import EXERCISE_REGISTRY


def generate_rep_suggestion(exercise: str, prediction: str, features: list) -> str:
    """
    Return a short spoken coaching cue for a single repetition.

    - Correct reps  → random positive reinforcement phrase.
    - Incorrect reps → delegates to the exercise-specific module via the registry.
    - Unknown exercise or insufficient features → safe generic fallback.

    Synchronous and O(1); safe to call directly from any FastAPI route.
    """
    if prediction == "correct":
        return random.choice(POSITIVE_CUES)

    cue_fn = EXERCISE_REGISTRY.get(exercise)

    if cue_fn is None:
        # Exercise not yet registered — safe fallback
        return "Check your form"

    if len(features) < 7:
        # Guard: not enough features to make a meaningful decision
        return "Check your form"

    return cue_fn(features)


def generate_ai_suggestion(exercise: str, report: dict):
    """
    Placeholder for the overall end-of-session coaching summary.
    LLM has been removed for now; returns None so callers handle gracefully.
    """
    return None

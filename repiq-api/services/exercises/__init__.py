"""
services/exercises/__init__.py

Exercise registry — maps exercise names to their cue functions.
To add a new exercise:
  1. Create services/exercises/<exercise_name>.py
  2. Implement get_correction_cue(features: list) -> str
  3. Import and register it below.
"""

from services.exercises.squat  import get_correction_cue as _squat_cue
from services.exercises.pushup import get_correction_cue as _pushup_cue

# Registry: exercise name → correction cue function
EXERCISE_REGISTRY: dict[str, callable] = {
    "squat":  _squat_cue,
    "pushup": _pushup_cue,
}

"""
services/exercises/pushup.py

Heuristic coaching cues for the PUSHUP exercise.

Feature vector layout (indices match training data):
  0  elbow_min       — minimum elbow angle at the bottom of the pushup (°)
  1  elbow_range     — range of motion of the elbow joint (°)
  2  elbow_mean      — mean elbow angle across the rep (°)
  3  back_min        — minimum back/body angle throughout the rep (°)
  4  back_range      — range of back angle (°)
  5  back_mean       — mean back angle (°)
  6  back_at_bottom  — back/body angle at the bottom position (°)
  7  back_elbow_ratio — ratio of back angle to elbow angle

Angle definitions:
  - elbow_min: measured at the elbow joint. < 90° = chest nearly touches floor (correct depth).
  - back_min: measured along the body from shoulders to hips.
    A rigid plank = ~180°. Below 160° indicates sagging or piked hips.
"""

# ── Thresholds ────────────────────────────────────────────────────────────────

# A full push-up requires the elbow to reach < 90° so the chest almost touches the floor.
# If the minimum angle is still above 90°, the user did not go low enough.
ELBOW_DEPTH_THRESHOLD = 90  # ° — above this → did not go low enough

# Body straightness. A perfect plank is 180°.
# Below 160° means the hips are either sagging down or piked upward.
BODY_STRAIGHT_THRESHOLD = 160  # ° — below this → hips sagging or piked


# ── Correction cues (ordered by priority) ────────────────────────────────────

def get_correction_cue(features: list) -> str:
    """
    Analyse joint-angle features for a single incorrect pushup rep and
    return the single most important 2-to-3 word coaching cue.

    Priority order:
      1. Depth (most common error)
      2. Body alignment / core engagement

    Args:
        features: 8-element list matching the feature vector layout above.

    Returns:
        A short string suitable for spoken text-to-speech playback.
    """
    elbow_min = features[0]
    back_min  = features[3]

    # 1. Check depth — most common pushup error
    if elbow_min > ELBOW_DEPTH_THRESHOLD:
        return "Go lower"

    # 2. Check body alignment / core
    if back_min < BODY_STRAIGHT_THRESHOLD:
        return "Core tight"

    # Fallback: model flagged it incorrect but angles are borderline
    return "Check your form"

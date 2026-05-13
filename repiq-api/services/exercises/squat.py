"""
services/exercises/squat.py

Heuristic coaching cues for the SQUAT exercise.

Feature vector layout (indices match training data):
  0  knee_min       — minimum knee angle at the bottom of the squat (°)
  1  knee_range     — range of motion of the knee joint (°)
  2  knee_mean      — mean knee angle across the rep (°)
  3  back_min       — minimum back/torso angle throughout the rep (°)
  4  back_range     — range of back angle (°)
  5  back_mean      — mean back angle (°)
  6  back_at_bottom — back/torso angle specifically at the bottom position (°)
  7  back_knee_ratio — ratio of back angle to knee angle

Angle definitions:
  - knee_min: measured at the knee joint. < 90° = below parallel (correct depth).
  - back_at_bottom: measured from vertical (0° = perfectly upright).
    > 45° forward lean is considered excessive.
"""

# ── Thresholds ────────────────────────────────────────────────────────────────

# A parallel squat requires the knee to bend past 90°.
# If the minimum angle is still above 100°, the user clearly did not go deep enough.
KNEE_DEPTH_THRESHOLD = 100  # ° — above this → not deep enough

# Back angle measured from vertical at the bottom of the squat.
# Anything below 45° means the torso is upright enough.
# Above 45° means the torso is leaning too far forward.
BACK_LEAN_THRESHOLD = 45  # ° — above this → leaning too far forward


# ── Correction cues (ordered by priority) ────────────────────────────────────

def get_correction_cue(features: list) -> str:
    """
    Analyse joint-angle features for a single incorrect squat rep and
    return the single most important 2-to-3 word coaching cue.

    Priority order:
      1. Depth (most common error, easiest to feel)
      2. Back lean

    Args:
        features: 8-element list matching the feature vector layout above.

    Returns:
        A short string suitable for spoken text-to-speech playback.
    """
    knee_min  = features[0]
    back_btm  = features[6]

    # 1. Check depth — most common squat error
    if knee_min > KNEE_DEPTH_THRESHOLD:
        return "Squat deeper"

    # 2. Check forward lean
    if back_btm > BACK_LEAN_THRESHOLD:
        return "Chest up"

    # Fallback: model flagged it incorrect but angles are borderline
    return "Check your form"

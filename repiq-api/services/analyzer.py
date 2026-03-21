"""
services/analyzer.py

Full video analysis pipeline for RepIQ.
Responsibilities:
  - Extract joint-angle time series from a video using MediaPipe Tasks Pose Landmarker
  - Segment the angle series into individual reps
  - Compute 8-feature vectors per rep for model inference
  - Generate human-readable correction suggestions
  - Assemble and return the full analysis report
"""

import os
import tempfile
from collections import Counter
from math import atan2, pi

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

from services import predictor

# ── Model path ────────────────────────────────────────────────────────────────
_MODEL_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "models", "pose_landmarker.task")
)

# ── BlazePose landmark indices ────────────────────────────────────────────────
LEFT_SHOULDER  = 11
RIGHT_SHOULDER = 12
LEFT_ELBOW     = 13
RIGHT_ELBOW    = 14
LEFT_WRIST     = 15
RIGHT_WRIST    = 16
LEFT_HIP       = 23
RIGHT_HIP      = 24
LEFT_KNEE      = 25
RIGHT_KNEE     = 26
LEFT_ANKLE     = 27
RIGHT_ANKLE    = 28

# ── Valid exercises ───────────────────────────────────────────────────────────
VALID_EXERCISES = {"squat", "pushup"}


# ── Geometry ──────────────────────────────────────────────────────────────────

def calculate_angle(a: list, b: list, c: list) -> float:
    """
    Return the angle (in degrees) at joint b, formed by the vectors b→a and b→c.

    Args:
        a: [x, y] coordinates of the first point.
        b: [x, y] coordinates of the vertex (joint we measure at).
        c: [x, y] coordinates of the third point.

    Returns:
        Angle in degrees, in the range [0, 180].
    """
    radians = atan2(c[1] - b[1], c[0] - b[0]) - atan2(a[1] - b[1], a[0] - b[0])
    angle = abs(radians * 180 / pi)
    if angle > 180:
        angle = 360 - angle
    return angle


# ── Rep segmentation ──────────────────────────────────────────────────────────

def segment_reps(
    primary_angles: list,
    secondary_angles: list,
    threshold: float,
    min_frames: int = 10,
) -> list:
    """
    Segment two parallel angle series into individual reps.

    A rep starts when the primary angle drops below `threshold` and ends
    when it rises back above `threshold`. Reps shorter than `min_frames`
    are discarded as noise.

    Args:
        primary_angles:   Per-frame primary joint angles (e.g. knee, elbow).
        secondary_angles: Per-frame secondary joint angles (e.g. back angle).
        threshold:        Angle threshold that marks the start/end of a rep.
        min_frames:       Minimum number of frames a rep must span.

    Returns:
        List of dicts with keys:
            primary  (list[float]): primary angles for this rep.
            secondary (list[float]): secondary angles for this rep.
    """
    reps = []
    in_rep = False
    start_idx = 0

    for i, angle in enumerate(primary_angles):
        if not in_rep and angle < threshold:
            # Angle has crossed the threshold downward — rep starts
            in_rep = True
            start_idx = i
        elif in_rep and angle >= threshold:
            # Angle has crossed back above threshold — rep ends
            rep_frames = i - start_idx
            if rep_frames >= min_frames:
                reps.append(
                    {
                        "primary": primary_angles[start_idx:i],
                        "secondary": secondary_angles[start_idx:i],
                    }
                )
            in_rep = False

    # Handle the edge case where the video ends while still inside a rep
    if in_rep:
        rep_frames = len(primary_angles) - start_idx
        if rep_frames >= min_frames:
            reps.append(
                {
                    "primary": primary_angles[start_idx:],
                    "secondary": secondary_angles[start_idx:],
                }
            )

    return reps


# ── Feature computation ───────────────────────────────────────────────────────

def compute_features(rep: dict) -> list:
    """
    Derive 8 scalar features from a single rep's angle sequences.

    Args:
        rep: Dict with keys 'primary' and 'secondary', each a list of floats.

    Returns:
        List of exactly 8 floats in this fixed order:
            [0] primary_min
            [1] primary_range
            [2] primary_mean
            [3] secondary_min
            [4] secondary_range
            [5] secondary_mean
            [6] secondary_at_bottom  (secondary angle at the frame of primary minimum)
            [7] back_primary_ratio   (secondary_range / (primary_range + ε))
    """
    primary = rep["primary"]
    secondary = rep["secondary"]

    primary_min = min(primary)
    primary_max = max(primary)
    primary_range = primary_max - primary_min
    primary_mean = sum(primary) / len(primary)

    secondary_min = min(secondary)
    secondary_max = max(secondary)
    secondary_range = secondary_max - secondary_min
    secondary_mean = sum(secondary) / len(secondary)

    # Frame index where the primary angle is at its minimum (bottom of the rep)
    bottom_idx = primary.index(primary_min)
    secondary_at_bottom = secondary[bottom_idx]

    # Ratio of how much the back moves relative to the primary joint
    back_primary_ratio = secondary_range / (primary_range + 0.000001)

    return [
        primary_min,
        primary_range,
        primary_mean,
        secondary_min,
        secondary_range,
        secondary_mean,
        secondary_at_bottom,
        back_primary_ratio,
    ]


# ── Suggestion generation ─────────────────────────────────────────────────────

def generate_suggestion(exercise: str, prediction: str, features: list):
    """
    Return a corrective cue for an incorrect rep, or None for a correct one.

    Args:
        exercise:   "squat" or "pushup".
        prediction: "correct" or "incorrect".
        features:   The 8-float feature vector (same order as compute_features).

    Returns:
        A human-readable suggestion string, or None if the rep was correct.
    """
    if prediction == "correct":
        return None

    primary_min = features[0]
    primary_range = features[1]
    secondary_range = features[4]
    secondary_at_bottom = features[6]
    back_primary_ratio = features[7]

    if exercise == "squat":
        if back_primary_ratio > 1.5:
            return "Keep your back straight, you are leaning too far forward"
        elif primary_min > 120:
            return "Go deeper, aim for thighs parallel to the ground"
        elif secondary_at_bottom < 80:
            return "Keep your chest up and back straight at the bottom"
        else:
            return "Focus on controlled form, keep your back straight throughout"

    if exercise == "pushup":
        if primary_range < 20:
            return "Bend your elbows more, lower your chest toward the ground"
        elif back_primary_ratio > 1.0 and secondary_at_bottom > 90:
            return "Keep your body in a straight line, engage your core to prevent hip sag"
        elif primary_min > 120:
            return "Lower yourself further, aim for elbows at 90 degrees"
        else:
            return "Focus on controlled form throughout the full range of motion"

    return None  # Fallback — should not be reached for valid exercises


# ── AI-powered overall suggestion ────────────────────────────────────────────

def generate_ai_suggestion(exercise: str, report: dict):
    """
    Call the aipipe OpenAI proxy to generate a personalized coaching suggestion
    based on the full rep-by-rep report.

    Returns a suggestion string, or None on failure so the caller can fall back
    to the rule-based overall suggestion.
    """
    # Import inside function so a missing openai package doesn't break the app
    try:
        from openai import OpenAI
    except ImportError:
        print("[ai_suggestion] openai package not installed, skipping AI suggestion")
        return None

    # Require the token — never block the request if it's absent
    aipipe_token = os.environ.get("AIPIPE_TOKEN")
    if not aipipe_token:
        print("[ai_suggestion] AIPIPE_TOKEN not set, skipping AI suggestion")
        return None

    try:
        client = OpenAI(
            api_key=aipipe_token,
            base_url="https://aipipe.org/openai/v1",
        )

        # Build a concise rep-by-rep summary for the prompt
        rep_lines = []
        for rep in report["reps"]:
            line = f"Rep {rep['rep_number']}: {rep['prediction']} (confidence: {rep['confidence']}%)"
            if rep.get("suggestion"):
                line += f" - {rep['suggestion']}"
            rep_lines.append(line)
        rep_summary = "\n".join(rep_lines)

        prompt = (
            "You are an expert fitness coach analyzing exercise form data.\n\n"
            f"Exercise: {exercise}\n"
            f"Total reps: {report['total_reps']}\n"
            f"Correct reps: {report['correct_reps']}\n"
            f"Incorrect reps: {report['incorrect_reps']}\n"
            f"Overall score: {report['overall_score']}%\n\n"
            "Rep by rep breakdown:\n"
            f"{rep_summary}\n\n"
            "Based on this data, give a SHORT 2-3 sentence personalized coaching "
            "suggestion for this user. Focus on the most common error pattern across "
            "all reps. Be encouraging but specific. Do not use bullet points. "
            "Do not repeat the stats back to the user."
        )

        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=150,
            temperature=0.7,
        )

        return response.choices[0].message.content.strip()

    except Exception as exc:
        print(f"[ai_suggestion] Failed to generate AI suggestion: {exc}")
        return None


# ── Main analysis function ────────────────────────────────────────────────────

def analyze_video(file_bytes: bytes, exercise: str) -> dict:
    """
    Full pipeline: extract poses → segment reps → run inference → build report.

    Args:
        file_bytes: Raw bytes of the uploaded video file.
        exercise:   "squat" or "pushup".

    Returns:
        A report dict matching the shape documented in routes/analyze.py.
    """
    # ── 1. Write video bytes to a temporary file ──────────────────────────────
    tmp_file = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)
    tmp_path = tmp_file.name
    try:
        tmp_file.write(file_bytes)
        tmp_file.close()

        # ── 2. Open the video with OpenCV ─────────────────────────────────────
        cap = cv2.VideoCapture(tmp_path)

        # ── 3. Initialize MediaPipe Tasks Pose Landmarker (VIDEO mode) ────────
        base_options = mp_python.BaseOptions(model_asset_path=_MODEL_PATH)
        options = mp_vision.PoseLandmarkerOptions(
            base_options=base_options,
            running_mode=mp_vision.RunningMode.VIDEO,
            num_poses=1,
        )
        landmarker = mp_vision.PoseLandmarker.create_from_options(options)

        primary_angles: list = []
        secondary_angles: list = []

        # ── 4, 5, 6. Extract landmarks and compute per-frame angles ───────────
        try:
            while cap.isOpened():
                ret, frame = cap.read()
                if not ret:
                    break

                # Timestamp in milliseconds for VIDEO running mode
                timestamp_ms = int(cap.get(cv2.CAP_PROP_POS_MSEC))

                # Convert BGR → RGB and wrap in a MediaPipe Image
                frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=frame_rgb)

                # Run pose detection for this frame
                result = landmarker.detect_for_video(mp_image, timestamp_ms)

                # Skip frames where no pose was detected
                if not result.pose_landmarks or len(result.pose_landmarks) == 0:
                    continue

                landmarks = result.pose_landmarks[0]

                def point(idx: int) -> list:
                    """Extract [x, y] from a landmark by its index."""
                    return [landmarks[idx].x, landmarks[idx].y]

                if exercise == "squat":
                    # Primary: average knee angle (hip → knee → ankle)
                    left_knee = calculate_angle(
                        point(LEFT_HIP), point(LEFT_KNEE), point(LEFT_ANKLE)
                    )
                    right_knee = calculate_angle(
                        point(RIGHT_HIP), point(RIGHT_KNEE), point(RIGHT_ANKLE)
                    )
                    primary_angle = (left_knee + right_knee) / 2

                    # Secondary: average back angle (shoulder → hip → knee)
                    left_back = calculate_angle(
                        point(LEFT_SHOULDER), point(LEFT_HIP), point(LEFT_KNEE)
                    )
                    right_back = calculate_angle(
                        point(RIGHT_SHOULDER), point(RIGHT_HIP), point(RIGHT_KNEE)
                    )
                    secondary_angle = (left_back + right_back) / 2

                else:  # pushup
                    # Primary: average elbow angle (shoulder → elbow → wrist)
                    left_elbow = calculate_angle(
                        point(LEFT_SHOULDER), point(LEFT_ELBOW), point(LEFT_WRIST)
                    )
                    right_elbow = calculate_angle(
                        point(RIGHT_SHOULDER), point(RIGHT_ELBOW), point(RIGHT_WRIST)
                    )
                    primary_angle = (left_elbow + right_elbow) / 2

                    # Secondary: average back angle (shoulder → hip → wrist)
                    left_back = calculate_angle(
                        point(LEFT_SHOULDER), point(LEFT_HIP), point(LEFT_WRIST)
                    )
                    right_back = calculate_angle(
                        point(RIGHT_SHOULDER), point(RIGHT_HIP), point(RIGHT_WRIST)
                    )
                    secondary_angle = (left_back + right_back) / 2

                primary_angles.append(primary_angle)
                secondary_angles.append(secondary_angle)

        finally:
            # ── Release OpenCV and MediaPipe resources ────────────────────────
            cap.release()
            landmarker.close()

        # ── 7. Segment the angle series into reps ─────────────────────────────
        threshold = 160 if exercise == "squat" else 155
        reps = segment_reps(primary_angles, secondary_angles, threshold)

        # ── 13. Early-exit if no reps were detected ───────────────────────────
        if not reps:
            return {
                "exercise": exercise,
                "total_reps": 0,
                "correct_reps": 0,
                "incorrect_reps": 0,
                "overall_score": 0.0,
                "reps": [],
                "overall_suggestion": (
                    "No reps detected. Make sure your full body is visible "
                    "and the video is filmed from the side."
                ),
            }

        # ── 8. Per-rep inference ──────────────────────────────────────────────
        rep_results = []
        suggestions_seen = []

        for i, rep in enumerate(reps, start=1):
            features = compute_features(rep)
            result = predictor.predict(exercise, features)
            suggestion = generate_suggestion(exercise, result["prediction"], features)

            if suggestion is not None:
                suggestions_seen.append(suggestion)

            rep_results.append(
                {
                    "rep_number": i,
                    "prediction": result["prediction"],
                    "confidence": result["confidence"],
                    "suggestion": suggestion,
                }
            )

        # ── 9. Overall stats ──────────────────────────────────────────────────
        total_reps = len(rep_results)
        correct_reps = sum(1 for r in rep_results if r["prediction"] == "correct")
        incorrect_reps = total_reps - correct_reps
        overall_score = round((correct_reps / total_reps) * 100, 1)

        # ── 10. Overall suggestion (AI-first, rule-based fallback) ──────────
        partial_report = {
            "total_reps": total_reps,
            "correct_reps": correct_reps,
            "incorrect_reps": incorrect_reps,
            "overall_score": overall_score,
            "reps": rep_results,
        }

        # Try AI-powered suggestion first, fall back to rule-based
        ai_suggestion = generate_ai_suggestion(exercise, partial_report)

        if ai_suggestion:
            overall_suggestion = ai_suggestion
        elif suggestions_seen:
            overall_suggestion = Counter(suggestions_seen).most_common(1)[0][0]
        else:
            overall_suggestion = "Great work! All reps were performed correctly."

        # ── 12. Build and return the full report ──────────────────────────────
        return {
            "exercise": exercise,
            "total_reps": total_reps,
            "correct_reps": correct_reps,
            "incorrect_reps": incorrect_reps,
            "overall_score": overall_score,
            "reps": rep_results,
            "overall_suggestion": overall_suggestion,
        }

    finally:
        # ── 11. Clean up the temporary file ───────────────────────────────────
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

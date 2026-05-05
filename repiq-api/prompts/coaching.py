POSITIVE_CUES = [
    "Great job, you are doing great!",
    "Perfect form, keep it up!",
    "Nice rep, looking strong!",
    "Spot on, excellent work!",
]

def get_rep_correction_prompt(exercise: str, features: list) -> str:
    """
    Build a rich, self-contained prompt that tells the LLM:
    - Which exercise the user performed
    - What every metric means in plain English
    - What the ideal target value for each metric is
    - What the user's actual value is
    So the LLM can pinpoint the single biggest error and respond instantly.
    """
    if exercise == "squat" and len(features) >= 7:
        knee_min   = features[0]  # minimum knee angle hit at bottom of squat
        knee_range = features[1]  # range of motion in the knee joint
        back_min   = features[3]  # minimum back/torso angle throughout the rep
        back_btm   = features[6]  # back angle specifically at the bottom position

        feature_desc = (
            f"  • Knee angle at bottom: {knee_min:.1f}°\n"
            f"    → A squat needs the knee to reach < 90° (hip below knee) to be 'deep enough'.\n"
            f"    → {knee_min:.1f}° means the user {'went deep enough' if knee_min < 90 else 'did NOT squat deep enough'}.\n\n"
            f"  • Back/torso angle at bottom: {back_btm:.1f}°\n"
            f"    → Measured from vertical. Should stay > 45° to avoid excessive forward lean.\n"
            f"    → {back_btm:.1f}° means the torso is {'upright enough' if back_btm > 45 else 'leaning too far forward'}.\n"
        )
        exercise_context = (
            "A squat involves bending the knees and hips until the thighs are at least parallel to the floor, "
            "while keeping the chest up and back straight."
        )

    elif exercise == "pushup" and len(features) >= 6:
        elbow_min   = features[0]  # minimum elbow angle at bottom of pushup
        elbow_range = features[1]  # elbow range of motion
        back_min    = features[3]  # minimum back angle (straight body = ~180°)
        back_btm    = features[6]  # back angle at the bottom position

        feature_desc = (
            f"  • Elbow angle at bottom: {elbow_min:.1f}°\n"
            f"    → A full push-up requires the elbow to reach < 90° so the chest nearly touches the floor.\n"
            f"    → {elbow_min:.1f}° means the user {'went low enough' if elbow_min < 90 else 'did NOT go low enough'}.\n\n"
            f"  • Back/body straightness: {back_min:.1f}°\n"
            f"    → Body should stay rigid like a plank; angles < 160° indicate sagging hips or piked hips.\n"
            f"    → {back_min:.1f}° means the body is {'straight enough' if back_min >= 160 else 'sagging or not straight'}.\n"
        )
        exercise_context = (
            "A push-up involves lowering the entire rigid body until the elbows reach 90°, "
            "keeping the core tight and body in a straight line."
        )

    else:
        feature_desc = f"  • Raw features: {features}"
        exercise_context = f"Exercise: {exercise}"

    return (
        f"Exercise: {exercise.upper()}\n"
        f"Context: {exercise_context}\n\n"
        f"Rep metrics (actual values measured from the user's body):\n{feature_desc}\n"
        "Based on the metrics above, identify the SINGLE most important thing the user needs to correct.\n"
        "Respond with ONLY a 2-to-3 word spoken coaching cue. No punctuation, no explanation.\n"
        "Examples: 'Go deeper', 'Chest up', 'Core tight', 'Hips back'."
    )

def get_overall_coaching_prompt(exercise: str, report: dict) -> str:
    rep_lines = []
    for rep in report["reps"]:
        line = f"Rep {rep['rep_number']}: {rep['prediction']} (confidence: {rep['confidence']}%)"
        if rep.get("suggestion"):
            line += f" - {rep['suggestion']}"
        rep_lines.append(line)
    rep_summary = "\n".join(rep_lines)

    return (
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

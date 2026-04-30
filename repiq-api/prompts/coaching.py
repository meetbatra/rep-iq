POSITIVE_CUES = [
    "Great job, you are doing great!",
    "Perfect form, keep it up!",
    "Nice rep, looking strong!",
    "Spot on, excellent work!",
]

def get_rep_correction_prompt(exercise: str, features: list) -> str:
    return (
        f"The user performed an incorrect {exercise} rep.\n"
        f"Here are the 8 geometric features extracted from their movement: {features}.\n"
        f"These features correspond to primary/secondary joint angles, ranges, and movement ratios.\n"
        "Provide a VERY SHORT, 1-sentence (max 10 words) corrective cue to fix their form. Be direct and encouraging."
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

import random
from core.config import openai_client
from prompts.coaching import POSITIVE_CUES, get_rep_correction_prompt, get_overall_coaching_prompt

def generate_rep_suggestion(exercise: str, prediction: str, features: list) -> str:
    """
    Return a short voice cue for a single repetition.
    Correct reps get a hardcoded fast response.
    Incorrect reps get an LLM-generated cue using direct OpenAI.
    """
    if prediction == "correct":
        return random.choice(POSITIVE_CUES)

    if not openai_client:
        return "Please check your form and try again."

    try:
        prompt = get_rep_correction_prompt(exercise, features)

        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=30,
            temperature=0.7,
        )
        return response.choices[0].message.content.strip()
    except Exception as exc:
        print(f"[generate_rep_suggestion] LLM failed: {exc}")
        return "Check your form and try again."

def generate_ai_suggestion(exercise: str, report: dict):
    """
    Call OpenAI directly to generate an overall personalized coaching suggestion
    based on the full rep-by-rep report.
    """
    if not openai_client:
        return None

    try:
        prompt = get_overall_coaching_prompt(exercise, report)

        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=150,
            temperature=0.7,
        )

        return response.choices[0].message.content.strip()

    except Exception as exc:
        print(f"[generate_ai_suggestion] Failed to generate AI suggestion: {exc}")
        return None

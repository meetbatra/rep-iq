"""
routes/analyze.py

Defines the POST /analyze endpoint.
Accepts a video file upload and an exercise type, runs the full video
analysis pipeline, and returns a structured rep-by-rep report.
"""

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from services.analyzer import analyze_video

router = APIRouter()

# ── Valid exercises ───────────────────────────────────────────────────────────
VALID_EXERCISES = {"squat", "pushup"}


# ── Endpoint ──────────────────────────────────────────────────────────────────

@router.post("/analyze")
async def analyze_endpoint(
    exercise: str = Form(...),
    video: UploadFile = File(...),
):
    """
    Analyze a video of a squat or pushup session and return a rep-by-rep report.

    - **exercise**: \"squat\" or \"pushup\" (multipart form field)
    - **video**: the recorded exercise video (multipart file upload)

    Returns a JSON report with per-rep predictions, confidence scores,
    corrective suggestions, and overall stats.
    """
    # ── Validate exercise type ────────────────────────────────────────────────
    if exercise not in VALID_EXERCISES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid exercise '{exercise}'. Must be one of: {sorted(VALID_EXERCISES)}",
        )

    # ── Validate that a file was actually uploaded ────────────────────────────
    if video is None or video.filename == "":
        raise HTTPException(
            status_code=400,
            detail="No video file provided. Please upload a valid video.",
        )

    # ── Read the uploaded file bytes ──────────────────────────────────────────
    try:
        file_bytes = await video.read()
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to read uploaded video: {exc}",
        )

    # ── Run the full analysis pipeline ───────────────────────────────────────
    try:
        report = analyze_video(file_bytes, exercise)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Video analysis failed: {exc}",
        )

    return report

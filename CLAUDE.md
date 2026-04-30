# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

RepIQ is an AI-based exercise pose correction platform that analyzes workout videos to assess form for squats and push-ups. It consists of two main components:
- **Backend (repiq-api):** Python FastAPI server with MediaPipe pose tracking, ML inference, and OpenAI coaching
- **Frontend (repiq-client):** Next.js 16 TypeScript application with real-time video processing and reporting

## Development Setup

### Backend (Python)

Navigate to `repiq-api/`:

```bash
cd repiq-api

# Create and activate virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Download MediaPipe pose landmarker model (required)
curl -o models/pose_landmarker.task -L https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task

# Start development server (includes auto-reload)
uvicorn main:app --reload
```

The API runs on `http://localhost:8000` by default. OpenAPI docs available at `/docs`.

### Frontend (TypeScript/React)

Navigate to `repiq-client/`:

```bash
cd repiq-client

# Install dependencies
npm install

# Start Next.js dev server with hot reload
npm run dev

# Build for production
npm build

# Lint code
npm lint
```

The frontend runs on `http://localhost:3000` by default.

## Architecture and Data Flow

### Video Analysis Pipeline (services/analyzer.py)

The core analysis follows this sequence:

1. **Pose Extraction**: MediaPipe's PoseLandmarker (VIDEO mode) processes each frame to extract 33 3D body landmarks (BlazePose)
2. **Angle Computation**: Per-frame angles computed for:
   - **Squat**: Knee angle (primary), Back angle at hip (secondary)
   - **Push-Up**: Elbow angle (primary), Back/hip alignment (secondary)
3. **Rep Segmentation** (segment_reps): Angle time-series split into individual reps when primary angle crosses a threshold:
   - Squat: 160° threshold (extended leg position)
   - Push-Up: 155° threshold
4. **Feature Extraction** (compute_features): 8 features per rep extracted for ML:
   - Primary min, range, mean
   - Secondary min, range, mean
   - Secondary angle at bottom of rep
   - Back-to-primary ratio (captures form deviations)
5. **ML Inference**: Features passed to scikit-learn RandomForest models (squat_model.pkl, pushup_model.pkl) for correct/incorrect classification
6. **Suggestion Generation**:
   - Rule-based per-rep suggestions via generate_suggestion()
   - AI-powered overall suggestion via generate_ai_suggestion() (uses OpenAI GPT-4o-mini with aipipe proxy)
   - Falls back to rule-based if AI unavailable

### API Endpoints

**POST /analyze** (routes/analyze.py)
- Input: Multipart form with `exercise` field ("squat" or "pushup") and `video` file
- Output: Full analysis report with per-rep predictions, confidence scores, suggestions, and overall stats
- Calls: analyze_video() → segment_reps() → compute_features() → predictor.predict() → generate_suggestion() → generate_ai_suggestion()

**POST /predict** (routes/predict.py)
- Input: JSON with `exercise` and 8-element `features` array
- Output: Single rep prediction with confidence score
- Lightweight endpoint for real-time or batch inference

### Frontend Architecture

**app/page.tsx**: Landing page with SetupCard component for exercise selection and video capture

**app/session/page.tsx, app/summary/page.tsx**: Report display pages (if applicable)

**lib/api.ts**: Network utilities for calling /predict and /analyze endpoints (hardcoded to http://localhost:8000)

**components/SetupCard.tsx**: Main UI component for exercise selection and form handling

## Key Design Patterns

### Model Loading at Startup
Models are loaded once via lifespan context manager (main.py) and cached globally in predictor._models for efficient request handling. Models must exist at startup or app fails gracefully.

### Threshold-Based Rep Detection
Rep segmentation uses configurable angle thresholds to identify complete reps. Reps shorter than min_frames (10) are filtered as noise. This approach is exercise-specific and threshold tuning impacts detection quality.

### Feature Standardization
All features are normalized to 8 standardized values per rep, enabling consistent ML model input regardless of video quality or biomechanical variation. See predictor.FEATURE_ORDER for exact feature semantics per exercise.

### AI Coaching Fallback Chain
- Primary: AI-generated suggestion (OpenAI via aipipe proxy if AIPIPE_TOKEN set)
- Secondary: Most common rule-based suggestion across incorrect reps
- Tertiary: Default success message

## Important Implementation Details

### MediaPipe Video Mode
The analyzer uses MediaPipe's VIDEO running mode (not LIVE_STREAM), which requires explicit timestamp_ms for frame-by-frame processing. Frame timestamps extracted from video capture via cv2.CAP_PROP_POS_MSEC.

### Temporary File Handling
Video bytes written to temp file during analysis (analyzer.py lines 309-482). Always cleaned up in finally block to prevent disk space issues.

### Environment Variables
- `AIPIPE_TOKEN`: Required for AI coaching suggestions (loaded via dotenv in main.py)
- Missing token does not fail requests; AI suggestions gracefully omitted

### ML Model Compatibility
Models are scikit-learn pickled objects trained on v1 dataset with 100% LOO cross-validation accuracy. Small training set; real-world robustness expected to improve with dataset expansion.

### Cross-Origin Resource Sharing (CORS)
Backend allows all origins via CORSMiddleware for development. For production, restrict allow_origins to specific frontend domain.

## Common Development Tasks

**To debug video processing:**
- Add print statements in analyzer.py to track primary/secondary angles and rep segmentation
- Check that video is filmed in side profile and body is fully visible
- Verify MediaPipe landmark detection succeeds (result.pose_landmarks is non-empty)

**To adjust rep detection sensitivity:**
- Tune `threshold` values in analyzer.py line 404 (160 for squat, 155 for pushup)
- Adjust `min_frames` parameter in segment_reps() call to filter shorter noise reps

**To add new exercise:**
1. Add exercise name to VALID_EXERCISES in routes/analyze.py and services/analyzer.py
2. Define primary and secondary angle calculations (look at squat/pushup examples in analyzer.py lines 357-393)
3. Train and save scikit-learn model as models/{exercise}_model.pkl
4. Add threshold to line 404 in analyzer.py
5. Add rule-based suggestion logic to generate_suggestion() in analyzer.py

**To test model inference locally without video:**
- Call POST /predict directly with known feature vectors (see API Reference in README.md for example)
- Use repiq-client/lib/api.ts predictRep() function for TypeScript integration

## Next.js 16 Breaking Changes

The frontend uses Next.js 16, which has breaking changes from earlier versions. Read `/node_modules/next/dist/docs/` before adding new features. Key differences:
- Different App Router conventions
- Updated TypeScript type system
- Potential ESLint rule conflicts
- See AGENTS.md in repiq-client/ for warnings

## Testing & Quality

- **Backend**: No automated tests currently; manual testing recommended via Postman/curl or frontend
- **Frontend**: ESLint configured (run `npm lint` to check)
- **Type Safety**: Both backend (Python type hints) and frontend (TypeScript strict mode) enforce type safety

## Known Limitations

- Videos must be filmed from side profile for accurate pose tracking
- Lighting sensitivity: performs best with consistent, adequate lighting
- Small training dataset (v1 models); real-world robustness will improve
- sklearn version mismatches between training and inference may produce warnings
- Frontend API calls hardcoded to localhost:8000; must be updated for production deployment

# RepIQ 🏋️‍♂️

> AI-based exercise pose correction — predicts whether a squat or pushup is performed correctly and provides personalized coaching.

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat-square&logo=typescript&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-00A67E?style=flat-square&logo=mediapipe&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square&logo=scikit-learn&logoColor=white)

## Overview 📖
RepIQ is a comprehensive AI exercise coaching platform designed to automatically analyze workout videos and assess your form. Solving the problem of expensive personal trainers and injury risks from poor technique, RepIQ gives you instant, personalized feedback on your movements. The project leverages computer vision to track body joints, machine learning to classify form errors on a per-rep basis, and AI coaching models to deliver targeted, human-like advice to fix your technique. 

## How It Works ⚙️
1. **User selects exercise:** The user picks either "squat" or "pushup" via the frontend.
2. **Real-time webcam tracking:** The app accesses the device camera and tracks the user's body in real-time.
3. **Frontend extracts pose landmarks using MediaPipe:** The video stream is processed frame-by-frame in the browser to locate body joints.
4. **Joint angles computed frame by frame:** Crucial angles (like knee, elbow, and back) are mathematically calculated across the timeline.
5. **Rep detection using angle threshold logic:** The system segments the video into individual reps by monitoring peak extensions locally.
6. **Features extracted & sent to backend:** A standardized feature vector is extracted per rep and sent to the FastAPI backend.
7. **AI model predicts correct/incorrect & generates coaching:** The backend predicts if the rep was correct using a RandomForest classifier, and then uses OpenAI to generate personalized real-time coaching suggestions.
8. **Real-time voice feedback:** The Next.js frontend receives the coaching cue and instantly plays it using Murf Falcon streaming TTS.

### Architecture Diagram
```text
Webcam → MediaPipe (Browser) → FastAPI → ML Model → OpenAI → Murf TTS → Voice Feedback
```

## Tech Stack 🛠

| Backend | Frontend |
| :--- | :--- |
| **Python** | **Next.js 16** |
| **FastAPI** | **TypeScript** |
| **scikit-learn** (RandomForest) | **Tailwind CSS** (Styling) |
| **OpenAI Python SDK** | **MediaPipe** (Pose Tracking) |
| | **Murf Falcon API** (TTS) |

## ML Models 🧠
The backend relies on isolated, rep-level classification powered by `RandomForest` classifiers. 

**Squat Features Tracked:**
- `knee_min`, `knee_range`, `knee_mean`
- `back_min`, `back_range`, `back_mean`
- `back_at_bottom`, `back_knee_ratio`

**Push-Up Features Tracked:**
- `elbow_min`, `elbow_range`, `elbow_mean`
- `back_min`, `back_range`, `back_mean`
- `back_at_bottom`, `back_elbow_ratio`

**Model Performance:**
The models were evaluated using **LOO (Leave-One-Out) cross validation**, achieving **100% accuracy on the training set**. 
*Note: This is a v1 model. The training dataset size is relatively small, so real-world robustness will improve significantly as the dataset expands.*

## Project Structure 📁

### `repiq-api/` (Backend)
- `main.py` - FastAPI entry point, lifespan events, and router registration
- `requirements.txt` - Python backend dependencies
- `services/suggestions.py` - AI coaching generator using OpenAI
- `services/predictor.py` - Manages scikit-learn `.pkl` model loading and inference logic
- `routes/predict.py` - Handles direct feature-based inference endpoint (`POST /predict`)
- `models/` - Directory storing the `.pkl` scikit-learn models

### `repiq-client/` (Frontend)
- `package.json` - Node.js dependencies and operational scripts
- `app/layout.tsx` - Root Next.js layout, managing global metadata and fonts
- `app/page.tsx` - The landing page
- `app/session/page.tsx` - The real-time camera and rep detection view
- `app/api/tts/route.ts` - Server-side proxy for streaming Murf Falcon TTS
- `components/SessionView.tsx` - Core component managing MediaPipe and audio queues

## Getting Started 🚀

### Prerequisites
- Python 3.10+
- Node.js 18+
- aipipe token (optional, for AI-generated overall suggestions via aipipe.org)

### Backend Setup
1. `cd repiq-api`
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Download the MediaPipe pose landmarker task file:
   ```bash
   curl -o models/pose_landmarker.task -L https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
   ```
5. Create a `.env` file and add your OpenAI API key for real-time AI suggestions:
   ```env
   OPENAI_API_KEY=your_openai_api_key_here
   ```
6. Run the server:
   ```bash
   uvicorn main:app --reload
   ```

### Frontend Setup
1. `cd repiq-client`
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env.local` file and add your Murf API key for voice feedback:
   ```env
   MURF_API_KEY=your_murf_api_key_here
   ```
4. Run the development server:
   ```bash
   npm run dev
   ```

## API Reference 🔌

### POST `/predict`
Run pose-correction inference directly from extracted geometric features.
- **Request Body:**
  ```json
  {
    "exercise": "squat",
    "features": [95.0, 75.0, 140.0, 80.0, 30.0, 95.0, 85.0, 0.4]
  }
  ```
- **Response:**
  ```json
  {
    "prediction": "incorrect",
    "confidence": 88.5,
    "suggestion": "Push your knees out to keep them in line with your toes."
  }
  ```

## Exercises Supported 💪

**Squat**
- **Features Tracked:** Knee joint angles (primary) and back angles (secondary).
- **Errors Detected:** Leaning too far forward, not hitting depth (thighs parallel), and rounding the back at the bottom of the rep.

**Push-Up**
- **Features Tracked:** Elbow joint angles (primary) and back/hip alignment (secondary).
- **Errors Detected:** Shallow elbow bend, sagging hips, and failing to maintain a straight core line throughout the movement.

## Limitations ⚠️
- **Small Training Dataset:** The underlying ML models are currently v1 proofs-of-concept.
- **Side View Video Required:** The system requires a clear side-profile view to accurately measure primary and secondary joint angles.
- **Lighting Sensitivity:** Works best in reasonably good, consistent lighting without excessive motion blur.
- **Hardcoded Backend URL in Frontend:** `repiq-client/lib/api.ts` currently points to `http://localhost:8000`, so this should be changed for non-local deployments.
- **sklearn Version Mismatch:** You may encounter a deprecation or version mismatch warning if your local scikit-learn version differs from the version used to train the `.pkl` models.

## Future Improvements 🔮
- More exercises (lunges, pull-ups, overhead press)
- Larger dataset and deeper neural network models for robust 3D interpretation
- Real-time webcam support via WebRTC / WebSocket
- Dedicated mobile application

## License 📄
MIT License
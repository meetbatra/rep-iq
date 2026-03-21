"""
main.py

Entry point for the RepIQ FastAPI application.
Responsible for:
  - App instantiation
  - Lifespan (startup / shutdown) events — loads ML models at boot
  - Middleware (CORS)
  - Router registration
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes import predict as predict_router
from routes import analyze as analyze_router
from services import predictor

from dotenv import load_dotenv
load_dotenv()


# ── Lifespan ──────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Runs once at startup (before any request) and once at shutdown.
    Loads the squat and pushup models into memory so every request
    can use them without re-reading the disk.
    """
    print("[startup] Loading exercise models...")
    predictor.load_models()
    print("[startup] Models ready. RepIQ API is live.")

    yield  # ← application runs here

    # Nothing special needed on shutdown, but this is the right place for cleanup.
    print("[shutdown] RepIQ API is shutting down.")


# ── App ───────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="RepIQ API",
    description="AI-based exercise pose correction — predicts whether a squat or pushup is performed correctly.",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
# Allow all origins for now; tighten for production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(predict_router.router)
app.include_router(analyze_router.router)

# Repository Guidelines

## Project Structure & Module Organization
This repository has two apps:
- `repiq-client/`: Next.js + TypeScript frontend.
  - `app/` route pages (`page.tsx`, `session/`, `report/`, `summary/`)
  - `components/` reusable UI blocks
  - `lib/` client utilities (API calls, rep detection, angle math)
  - `public/` static assets
- `repiq-api/`: FastAPI + ML backend.
  - `main.py` app entrypoint and router wiring
  - `routes/` HTTP endpoints (`analyze.py`, `predict.py`)
  - `services/` analysis + model inference logic
  - `models/` `.pkl` classifiers and MediaPipe task files

## Build, Test, and Development Commands
Frontend (`repiq-client`):
- `npm install` installs dependencies.
- `npm run dev` starts local dev server.
- `npm run build` builds production bundle.
- `npm run start` serves production build.
- `npm run lint` runs ESLint.

Backend (`repiq-api`):
- `python -m venv venv && source venv/bin/activate` creates/activates venv.
- `pip install -r requirements.txt` installs API/ML dependencies.
- `uvicorn main:app --reload` runs API locally.

## Coding Style & Naming Conventions
- Frontend: TypeScript, 2-space indentation, functional React components.
- Prefer `PascalCase` for components (`ExerciseSelector.tsx`) and `camelCase` for helpers (`repDetection.ts`).
- Backend: PEP 8 style, 4-space indentation, `snake_case` for Python modules/functions.
- Run `npm run lint` before opening a PR; keep imports and unused vars clean.

## Testing Guidelines
No full automated test suite is currently committed. For now:
- Frontend checks: `npm run lint` + manual route verification (`/`, `/session`, `/report`, `/summary`).
- Backend checks: hit `POST /predict` and `POST /analyze` locally after changes.
When adding tests, place frontend tests near components or in `__tests__/`, and backend tests under `repiq-api/tests/` using `test_*.py` naming.

## Commit & Pull Request Guidelines
Recent history uses short, imperative commit subjects (for example: `update frontend design and session setup flow`). Follow this pattern:
- Keep subject concise, lowercase, and action-oriented.
- Group related code changes in one commit.

PRs should include:
- Clear summary of what changed and why.
- Linked issue (if applicable).
- Screenshots/video for UI changes.
- Local verification steps (commands run, endpoints checked).

## Security & Configuration Tips
- Do not commit secrets. Keep tokens (for example `AIPIPE_TOKEN`) in local `.env` files.
- Large model artifacts should be reviewed before committing; avoid unnecessary binary churn in `repiq-api/models/`.

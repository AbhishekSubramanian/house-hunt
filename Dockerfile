# House Hunt — single-image full-stack build for Cloud Run.
# Stage 1 compiles the React/Vite frontend; stage 2 runs FastAPI and serves
# both the API and the compiled frontend from one origin.

# ---- Stage 1: build the frontend ----
FROM node:20-slim AS frontend
WORKDIR /fe
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: python runtime ----
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8080
WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

# Application code + the pre-seeded database and commute cache (see .dockerignore).
COPY backend/ ./

# Compiled SPA from stage 1 — FastAPI serves this at "/".
COPY --from=frontend /fe/dist ./frontend_dist

EXPOSE 8080
# Cloud Run injects $PORT; bind uvicorn to it on all interfaces.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]

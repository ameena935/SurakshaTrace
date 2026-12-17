# Container image for SurakshaTrace FastAPI + RAG backend (Render / Railway / Docker)
# Build from repository root: docker build -f backend/Dockerfile .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/.cache/huggingface

WORKDIR /app

# Install Python dependencies with CPU-only PyTorch wheels
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --upgrade pip && \
    pip install -r backend/requirements.txt

# Pre-download the sentence-transformers embedding model into the image
# so cold starts don't depend on Hugging Face network availability.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

# Copy backend code and pre-indexed data
COPY backend/ ./backend/
COPY data/ ./data/

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

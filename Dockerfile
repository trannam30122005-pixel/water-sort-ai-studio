FROM python:3.12-slim

WORKDIR /app

# Install minimal runtime deps for Pillow / PyAV
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./backend

# Ensure SQLite DB and generated video directory are writable under HF Spaces non-root UID 1000
RUN mkdir -p /app/backend/data/videos && chmod -R 777 /app/backend/data

# Hugging Face Spaces expects port 7860
ENV PORT=7860
ENV CORS_ORIGINS=*
EXPOSE 7860

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "7860"]

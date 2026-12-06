from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
DATA_DIR = BASE_DIR / "data"
VIDEO_OUTPUT_DIR = DATA_DIR / "videos"

ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)
VIDEO_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_SQLITE_PATH = (DATA_DIR / "watersort.db").as_posix()
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_SQLITE_PATH}")

_raw_cors = os.getenv("CORS_ORIGINS", "*")
CORS_ORIGINS = [c.strip() for c in _raw_cors.split(",") if c.strip()] or ["*"]

# Studio Admin passcode (override via env var ADMIN_PASSCODE in production!)
ADMIN_PASSCODE = os.getenv("ADMIN_PASSCODE", "admin123")
ADMIN_SECRET = os.getenv("ADMIN_SECRET", f"watersort-studio-hmac::{ADMIN_PASSCODE}")

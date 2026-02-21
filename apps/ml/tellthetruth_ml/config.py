from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Settings:
    models_dir: Path
    host: str
    port: int
    default_limit: int


def load_settings() -> Settings:
    models_dir = Path(os.getenv('ML_MODELS_DIR', APP_ROOT / 'models')).resolve()
    host = os.getenv('ML_HOST', '0.0.0.0')
    port = int(os.getenv('ML_PORT', '8000'))
    default_limit = int(os.getenv('ML_DEFAULT_LIMIT', '12'))

    return Settings(
        models_dir=models_dir,
        host=host,
        port=port,
        default_limit=max(1, min(default_limit, 50)),
    )

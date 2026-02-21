from __future__ import annotations

from pathlib import Path
from threading import RLock
from typing import Any

from .model_artifact import ModelArtifact, load_latest_artifact
from .recommender import rank_locations


class ModelRegistry:
    def __init__(self, models_dir: Path) -> None:
        self.models_dir = models_dir
        self._lock = RLock()
        self._artifact: ModelArtifact | None = None
        self._metadata: dict[str, Any] | None = None
        self._artifact_path: Path | None = None

    def load_latest(self) -> bool:
        loaded = load_latest_artifact(self.models_dir)
        with self._lock:
            if loaded is None:
                self._artifact = None
                self._metadata = None
                self._artifact_path = None
                return False

            artifact, metadata, artifact_path = loaded
            self._artifact = artifact
            self._metadata = metadata
            self._artifact_path = artifact_path
            return True

    def recommend(
        self,
        *,
        user_id: str | None,
        session_id: str | None,
        lat: float,
        lng: float,
        category: str | None,
        tags: list[str],
        limit: int,
    ) -> tuple[list[str], str | None]:
        with self._lock:
            artifact = self._artifact

        if artifact is None:
            return [], None

        ranked = rank_locations(
            artifact=artifact,
            user_id=user_id,
            session_id=session_id,
            lat=lat,
            lng=lng,
            category=category,
            tags=tags,
            limit=limit,
        )
        return ranked, artifact.version

    def status(self) -> dict[str, Any]:
        with self._lock:
            artifact = self._artifact
            metadata = self._metadata
            artifact_path = self._artifact_path

        return {
            'loaded': artifact is not None,
            'modelVersion': artifact.version if artifact else None,
            'artifactPath': str(artifact_path) if artifact_path else None,
            'metadata': metadata,
        }

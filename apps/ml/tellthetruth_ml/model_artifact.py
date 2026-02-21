from __future__ import annotations

import json
import pickle
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np


@dataclass(frozen=True)
class LocationFeature:
    location_id: str
    category: str
    tags: list[str]
    lat: float
    lng: float
    popularity: float


@dataclass(frozen=True)
class ModelArtifact:
    version: str
    trained_at: str
    factors: int
    iterations: int
    regularization: float
    alpha: float
    actor_index: dict[str, int]
    location_index: dict[str, int]
    location_ids: list[str]
    user_factors: np.ndarray
    item_factors: np.ndarray
    locations: dict[str, LocationFeature]
    dataset_size: dict[str, int]


def save_artifact(
    models_dir: Path,
    artifact: ModelArtifact,
    metadata: dict[str, Any],
) -> tuple[Path, Path]:
    models_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = models_dir / f'{artifact.version}.pkl'
    metadata_path = models_dir / f'{artifact.version}.json'

    with artifact_path.open('wb') as artifact_file:
        pickle.dump(artifact, artifact_file)

    with metadata_path.open('w', encoding='utf-8') as metadata_file:
        json.dump(metadata, metadata_file, indent=2, sort_keys=True)

    return artifact_path, metadata_path


def load_artifact(artifact_path: Path) -> ModelArtifact:
    with artifact_path.open('rb') as artifact_file:
        loaded = pickle.load(artifact_file)

    if not isinstance(loaded, ModelArtifact):
        raise TypeError(f'Unsupported model artifact type: {type(loaded)!r}')

    return loaded


def load_latest_artifact(models_dir: Path) -> tuple[ModelArtifact, dict[str, Any], Path] | None:
    artifact_paths = sorted(models_dir.glob('model_*.pkl'), key=lambda path: path.stat().st_mtime, reverse=True)
    if not artifact_paths:
        return None

    artifact_path = artifact_paths[0]
    if artifact_path is None:
        return None

    artifact = load_artifact(artifact_path)
    metadata_path = artifact_path.with_suffix('.json')
    if metadata_path.exists():
        with metadata_path.open('r', encoding='utf-8') as metadata_file:
            metadata = json.load(metadata_file)
    else:
        metadata = {
            'version': artifact.version,
            'trainedAt': artifact.trained_at,
            'datasetSize': artifact.dataset_size,
        }

    return artifact, metadata, artifact_path

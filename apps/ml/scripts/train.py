from __future__ import annotations

import argparse
import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg
from psycopg.rows import dict_row

from tellthetruth_ml.config import load_settings
from tellthetruth_ml.model_artifact import LocationFeature, ModelArtifact, save_artifact
from tellthetruth_ml.recommender import (
    build_interaction_matrix,
    train_implicit_als,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description='Train TellTheTruth implicit recommendation model.')
    parser.add_argument(
        '--database-url',
        type=str,
        default=None,
        help='Postgres connection string. Defaults to DATABASE_URL env.',
    )
    parser.add_argument(
        '--models-dir',
        type=Path,
        default=None,
        help='Directory for model artifacts. Defaults to ML_MODELS_DIR or apps/ml/models.',
    )
    parser.add_argument('--factors', type=int, default=24)
    parser.add_argument('--iterations', type=int, default=12)
    parser.add_argument('--regularization', type=float, default=0.08)
    parser.add_argument('--alpha', type=float, default=32.0)
    return parser.parse_args()


def load_active_locations(connection: psycopg.Connection[Any]) -> list[dict[str, Any]]:
    query = """
        SELECT
          id,
          category,
          tags,
          lat::double precision AS lat,
          lng::double precision AS lng
        FROM locations
        WHERE status = 'ACTIVE'
    """
    with connection.cursor() as cursor:
        cursor.execute(query)
        rows = cursor.fetchall()
    return [dict(row) for row in rows]


def load_events(
    connection: psycopg.Connection[Any],
    location_ids: list[str],
) -> list[dict[str, Any]]:
    if not location_ids:
        return []

    query = """
        SELECT
          user_id,
          session_id,
          location_id,
          event_type
        FROM events
        WHERE location_id = ANY(%s)
    """
    with connection.cursor() as cursor:
        cursor.execute(query, (location_ids,))
        rows = cursor.fetchall()
    return [dict(row) for row in rows]


def build_version(train_time: datetime, payload: dict[str, Any]) -> str:
    digest = hashlib.sha1(json.dumps(payload, sort_keys=True).encode('utf-8')).hexdigest()[:10]
    timestamp = train_time.strftime('%Y%m%d_%H%M%S')
    return f'model_{timestamp}_{digest}'


def main() -> None:
    args = parse_args()
    settings = load_settings()

    database_url = args.database_url or os.environ.get('DATABASE_URL')
    if not database_url:
        raise ValueError('DATABASE_URL is required for model training.')

    models_dir = (args.models_dir or settings.models_dir).resolve()

    with psycopg.connect(database_url, row_factory=dict_row) as connection:
        locations = load_active_locations(connection)
        location_ids = [str(location['id']) for location in locations]
        events = load_events(connection, location_ids)

    actor_index, interaction_matrix, popularity = build_interaction_matrix(events, location_ids)
    user_factors, item_factors = train_implicit_als(
        matrix=interaction_matrix,
        factors=max(4, args.factors),
        iterations=max(1, args.iterations),
        regularization=max(0.001, args.regularization),
        alpha=max(1.0, args.alpha),
    )

    train_time = datetime.now(tz=UTC)
    dataset_size = {
        'events': len(events),
        'locations': len(location_ids),
        'actors': len(actor_index),
    }

    version = build_version(
        train_time,
        {
            'datasetSize': dataset_size,
            'factors': int(max(4, args.factors)),
            'iterations': int(max(1, args.iterations)),
            'regularization': float(max(0.001, args.regularization)),
            'alpha': float(max(1.0, args.alpha)),
        },
    )

    location_features = {
        str(location['id']): LocationFeature(
            location_id=str(location['id']),
            category=str(location['category']),
            tags=[str(tag) for tag in (location.get('tags') or [])],
            lat=float(location['lat']),
            lng=float(location['lng']),
            popularity=float(popularity.get(str(location['id']), 0.0)),
        )
        for location in locations
    }

    artifact = ModelArtifact(
        version=version,
        trained_at=train_time.isoformat(),
        factors=user_factors.shape[1] if user_factors.ndim == 2 else int(max(4, args.factors)),
        iterations=int(max(1, args.iterations)),
        regularization=float(max(0.001, args.regularization)),
        alpha=float(max(1.0, args.alpha)),
        actor_index=actor_index,
        location_index={location_id: idx for idx, location_id in enumerate(location_ids)},
        location_ids=location_ids,
        user_factors=user_factors,
        item_factors=item_factors,
        locations=location_features,
        dataset_size=dataset_size,
    )

    metadata = {
        'version': artifact.version,
        'trainedAt': artifact.trained_at,
        'datasetSize': artifact.dataset_size,
        'factors': artifact.factors,
        'iterations': artifact.iterations,
        'regularization': artifact.regularization,
        'alpha': artifact.alpha,
    }
    artifact_path, metadata_path = save_artifact(models_dir, artifact, metadata)

    print(
        json.dumps(
            {
                'artifactPath': str(artifact_path),
                'metadataPath': str(metadata_path),
                'version': artifact.version,
                'datasetSize': dataset_size,
            },
            indent=2,
        )
    )


if __name__ == '__main__':
    main()

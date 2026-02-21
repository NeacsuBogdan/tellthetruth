from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
from fastapi.testclient import TestClient

from tellthetruth_ml.api import create_app
from tellthetruth_ml.model_artifact import LocationFeature, ModelArtifact, save_artifact
from tellthetruth_ml.service import ModelRegistry


def test_inference_service_smoke(tmp_path):
    models_dir = tmp_path / 'models'
    version = 'model_20260221_smoketest'
    location_ids = ['location_1', 'location_2']

    artifact = ModelArtifact(
        version=version,
        trained_at=datetime.now(tz=UTC).isoformat(),
        factors=2,
        iterations=2,
        regularization=0.08,
        alpha=20.0,
        actor_index={'user:user-1': 0},
        location_index={'location_1': 0, 'location_2': 1},
        location_ids=location_ids,
        user_factors=np.array([[1.0, 0.0]], dtype=np.float64),
        item_factors=np.array([[1.0, 0.0], [0.0, 1.0]], dtype=np.float64),
        locations={
            'location_1': LocationFeature(
                location_id='location_1',
                category='Cafe',
                tags=['coffee', 'wifi'],
                lat=44.4345,
                lng=26.1022,
                popularity=10.0,
            ),
            'location_2': LocationFeature(
                location_id='location_2',
                category='Cafe',
                tags=['quiet'],
                lat=44.44,
                lng=26.11,
                popularity=6.0,
            ),
        },
        dataset_size={'events': 100, 'locations': 2, 'actors': 1},
    )

    save_artifact(
        models_dir=models_dir,
        artifact=artifact,
        metadata={
            'version': artifact.version,
            'trainedAt': artifact.trained_at,
            'datasetSize': artifact.dataset_size,
        },
    )

    registry = ModelRegistry(models_dir=models_dir)
    app = create_app(registry)
    with TestClient(app) as client:
        health_response = client.get('/health')
        assert health_response.status_code == 200
        assert health_response.json()['modelLoaded'] is True

        recommendations_response = client.post(
            '/recommendations',
            json={
                'userId': 'user-1',
                'lat': 44.4345,
                'lng': 26.1022,
                'filters': {
                    'category': 'Cafe',
                    'tags': ['coffee'],
                    'limit': 5,
                },
            },
        )

        assert recommendations_response.status_code == 200
        body = recommendations_response.json()
        assert body['modelVersion'] == version
        assert body['rankedLocationIds'][0] == 'location_1'

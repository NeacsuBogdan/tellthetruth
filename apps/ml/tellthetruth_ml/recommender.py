from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np

from .model_artifact import ModelArtifact

EVENT_WEIGHTS: dict[str, float] = {
    'VIEW_LOCATION': 1.0,
    'CLICK_LOCATION': 1.2,
    'FAVORITE_ADD': 2.8,
    'FAVORITE_REMOVE': -1.3,
    'REVIEW_SUBMIT': 3.5,
    'VERIFY_SUCCESS': 2.0,
}


def to_actor_key(user_id: str | None, session_id: str | None) -> str | None:
    if user_id:
        return f'user:{user_id}'
    if session_id:
        return f'session:{session_id}'
    return None


def build_interaction_matrix(
    events: list[dict[str, Any]],
    location_ids: list[str],
) -> tuple[dict[str, int], np.ndarray, dict[str, float]]:
    location_index = {location_id: idx for idx, location_id in enumerate(location_ids)}
    actor_index: dict[str, int] = {}
    interactions: dict[tuple[int, int], float] = defaultdict(float)
    popularity_by_location: dict[str, float] = defaultdict(float)

    for event in events:
        location_id = str(event['location_id'])
        if location_id not in location_index:
            continue

        event_type = str(event['event_type'])
        weight = EVENT_WEIGHTS.get(event_type, 0.0)
        if weight == 0:
            continue

        actor_key = to_actor_key(event.get('user_id'), event.get('session_id'))
        if actor_key is None:
            continue

        if actor_key not in actor_index:
            actor_index[actor_key] = len(actor_index)

        actor_idx = actor_index[actor_key]
        location_idx = location_index[location_id]
        interactions[(actor_idx, location_idx)] += weight
        popularity_by_location[location_id] += max(weight, 0.0)

    matrix = np.zeros((len(actor_index), len(location_ids)), dtype=np.float64)
    for (actor_idx, location_idx), value in interactions.items():
        matrix[actor_idx, location_idx] = max(0.0, value)

    return actor_index, matrix, dict(popularity_by_location)


def _solve_factors(a_matrix: np.ndarray, b_vector: np.ndarray) -> np.ndarray:
    try:
        return np.linalg.solve(a_matrix, b_vector)
    except np.linalg.LinAlgError:
        return np.linalg.lstsq(a_matrix, b_vector, rcond=None)[0]


def train_implicit_als(
    matrix: np.ndarray,
    factors: int = 24,
    iterations: int = 12,
    regularization: float = 0.08,
    alpha: float = 32.0,
) -> tuple[np.ndarray, np.ndarray]:
    user_count, item_count = matrix.shape

    if item_count == 0:
        return (
            np.zeros((user_count, factors), dtype=np.float64),
            np.zeros((0, factors), dtype=np.float64),
        )

    rng = np.random.default_rng(42)
    user_factors = rng.normal(0.0, 0.05, size=(user_count, factors))
    item_factors = rng.normal(0.0, 0.05, size=(item_count, factors))

    if user_count == 0:
        return user_factors, item_factors

    confidence = 1.0 + alpha * matrix
    preferences = (matrix > 0).astype(np.float64)
    regularization_matrix = np.eye(factors) * regularization

    for _ in range(iterations):
        item_gram = item_factors.T @ item_factors
        for user_idx in range(user_count):
            user_confidence = confidence[user_idx]
            user_preferences = preferences[user_idx]
            adjusted = user_confidence - 1.0
            a_matrix = (
                item_gram
                + (item_factors.T * adjusted) @ item_factors
                + regularization_matrix
            )
            b_vector = item_factors.T @ (user_confidence * user_preferences)
            user_factors[user_idx] = _solve_factors(a_matrix, b_vector)

        user_gram = user_factors.T @ user_factors
        for item_idx in range(item_count):
            item_confidence = confidence[:, item_idx]
            item_preferences = preferences[:, item_idx]
            adjusted = item_confidence - 1.0
            a_matrix = (
                user_gram
                + (user_factors.T * adjusted) @ user_factors
                + regularization_matrix
            )
            b_vector = user_factors.T @ (item_confidence * item_preferences)
            item_factors[item_idx] = _solve_factors(a_matrix, b_vector)

    return user_factors, item_factors


def _haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth_radius = 6_371_000
    lat1_rad = np.radians(lat1)
    lng1_rad = np.radians(lng1)
    lat2_rad = np.radians(lat2)
    lng2_rad = np.radians(lng2)

    delta_lat = lat2_rad - lat1_rad
    delta_lng = lng2_rad - lng1_rad
    haversine = (
        np.sin(delta_lat / 2) ** 2
        + np.cos(lat1_rad) * np.cos(lat2_rad) * np.sin(delta_lng / 2) ** 2
    )
    return float(2 * earth_radius * np.arctan2(np.sqrt(haversine), np.sqrt(1 - haversine)))


def _normalize(scores: np.ndarray) -> np.ndarray:
    if scores.size == 0:
        return scores

    min_score = float(np.min(scores))
    max_score = float(np.max(scores))
    spread = max_score - min_score
    if spread <= 1e-9:
        return np.zeros_like(scores)
    return (scores - min_score) / spread


def rank_locations(
    artifact: ModelArtifact,
    user_id: str | None,
    session_id: str | None,
    lat: float,
    lng: float,
    category: str | None,
    tags: list[str],
    limit: int,
) -> list[str]:
    if not artifact.location_ids:
        return []

    requested_tags = {tag.lower() for tag in tags if tag.strip()}
    actor_key = to_actor_key(user_id, session_id)

    if actor_key and actor_key in artifact.actor_index and artifact.user_factors.size > 0:
        actor_idx = artifact.actor_index[actor_key]
        latent_scores = artifact.item_factors @ artifact.user_factors[actor_idx]
    else:
        latent_scores = np.zeros(len(artifact.location_ids), dtype=np.float64)

    latent_scores = _normalize(latent_scores)

    popularity_values = np.array(
        [artifact.locations[location_id].popularity for location_id in artifact.location_ids],
        dtype=np.float64,
    )
    popularity_scores = _normalize(popularity_values)

    max_distance = 20_000.0
    proximity_scores = np.array(
        [
            max(
                0.0,
                1.0
                - min(
                    _haversine_meters(
                        lat,
                        lng,
                        artifact.locations[location_id].lat,
                        artifact.locations[location_id].lng,
                    ),
                    max_distance,
                )
                / max_distance,
            )
            for location_id in artifact.location_ids
        ],
        dtype=np.float64,
    )

    ranked: list[tuple[str, float]] = []
    for idx, location_id in enumerate(artifact.location_ids):
        location = artifact.locations.get(location_id)
        if location is None:
            continue

        if category and location.category != category:
            continue

        if requested_tags and not any(tag.lower() in requested_tags for tag in location.tags):
            continue

        filter_score = 0.0
        if category:
            filter_score += 0.6
        if requested_tags:
            overlap = sum(1 for tag in location.tags if tag.lower() in requested_tags)
            filter_score += 0.4 * (overlap / max(1, len(requested_tags)))

        score = (
            latent_scores[idx] * 0.55
            + popularity_scores[idx] * 0.2
            + proximity_scores[idx] * 0.2
            + filter_score * 0.05
        )
        ranked.append((location_id, float(score)))

    ranked.sort(key=lambda entry: entry[1], reverse=True)
    return [location_id for location_id, _ in ranked[: max(1, min(limit, 50))]]

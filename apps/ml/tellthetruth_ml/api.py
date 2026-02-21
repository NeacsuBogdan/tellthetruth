from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .config import load_settings
from .service import ModelRegistry

settings = load_settings()
registry = ModelRegistry(settings.models_dir)


class RecommendationFilters(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    category: str | None = Field(default=None, min_length=2, max_length=60)
    tags: list[str] = Field(default_factory=list, max_length=10)
    limit: int = Field(default=settings.default_limit, ge=1, le=50)

    @field_validator('tags')
    @classmethod
    def validate_tags(cls, tags: list[str]) -> list[str]:
        return [tag for tag in tags if tag]


class RecommendationRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    userId: str | None = Field(default=None, min_length=3, max_length=120)
    sessionId: str | None = Field(default=None, min_length=3, max_length=120)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    filters: RecommendationFilters = Field(default_factory=RecommendationFilters)


class RecommendationResponse(BaseModel):
    rankedLocationIds: list[str]
    modelVersion: str | None


class ReloadModelResponse(BaseModel):
    loaded: bool
    modelVersion: str | None
    artifactPath: str | None


def create_app(model_registry: ModelRegistry | None = None) -> FastAPI:
    resolved_registry = model_registry or registry

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        resolved_registry.load_latest()
        yield

    app_instance = FastAPI(
        title='TellTheTruth ML Inference',
        version='0.1.0',
        lifespan=lifespan,
    )

    @app_instance.get('/health')
    def health() -> dict[str, object]:
        status = resolved_registry.status()
        return {
            'status': 'ok',
            'modelLoaded': status['loaded'],
            'modelVersion': status['modelVersion'],
        }

    @app_instance.post('/recommendations', response_model=RecommendationResponse)
    def recommend(payload: RecommendationRequest) -> RecommendationResponse:
        ranked, model_version = resolved_registry.recommend(
            user_id=payload.userId,
            session_id=payload.sessionId,
            lat=payload.lat,
            lng=payload.lng,
            category=payload.filters.category,
            tags=payload.filters.tags,
            limit=payload.filters.limit,
        )
        return RecommendationResponse(
            rankedLocationIds=ranked,
            modelVersion=model_version,
        )

    @app_instance.post('/reload-model', response_model=ReloadModelResponse)
    def reload_model() -> ReloadModelResponse:
        resolved_registry.load_latest()
        status = resolved_registry.status()
        return ReloadModelResponse(
            loaded=bool(status['loaded']),
            modelVersion=status['modelVersion'],
            artifactPath=status['artifactPath'],
        )

    return app_instance


app = create_app()

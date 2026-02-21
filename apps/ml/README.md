# TellTheTruth ML Service

FastAPI inference service + offline training pipeline for location recommendations.

## Features

- Offline implicit-feedback training from Postgres `events`.
- Model artifacts stored as:
  - `apps/ml/models/model_<timestamp>_<hash>.pkl`
  - `apps/ml/models/model_<timestamp>_<hash>.json`
- Inference API:
  - `GET /health`
  - `POST /recommendations`
  - `POST /reload-model`
- Rule-based blending inside inference (latent score + popularity + proximity + filters).

## Local setup

```bash
python -m pip install -r apps/ml/requirements.txt
```

## Train model

```bash
python apps/ml/scripts/train.py --database-url "<postgres-connection-string>"
```

## Run inference service

```bash
python -m uvicorn tellthetruth_ml.api:app --host 0.0.0.0 --port 8000 --reload
```

## Smoke test

```bash
python apps/ml/scripts/smoke.py
```

FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ML_MODELS_DIR=/app/models \
    ML_PORT=8000

COPY requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY tellthetruth_ml ./tellthetruth_ml
COPY models ./models

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "tellthetruth_ml.api:app", "--host", "0.0.0.0", "--port", "8000"]

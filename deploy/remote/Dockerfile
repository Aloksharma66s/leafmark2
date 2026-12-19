FROM node:24-bookworm-slim AS frontend
WORKDIR /ui
ENV NEXT_TELEMETRY_DISABLED=1
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
COPY deploy/next.config.mjs ./next.config.mjs
RUN npm run build && test -s out/index.html

FROM python:3.12-slim-bookworm AS model
WORKDIR /models
COPY deploy/download_model.py /fetch.py
RUN python /fetch.py

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false MALLOC_ARENA_MAX=2 STATIC_DIR=/site MODEL_DIR=/models PORT=10000
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/* && useradd --system -u 10001 leafmark
COPY deploy/runtime/requirements.txt ./
RUN pip install --disable-pip-version-check --no-cache-dir -r requirements.txt "boto3>=1.35,<2"
COPY --from=model /models /models
COPY --from=frontend /ui/out /site
COPY api/core.py api/ai.py api/imports.py api/stories.txt ./
COPY deploy/runtime/accounts.py deploy/runtime/embeddings.py api/schema.sql deploy/remote/main.py ./
USER leafmark
EXPOSE 10000
CMD ["sh","-c","exec python -m uvicorn main:app --host 0.0.0.0 --port \"$PORT\" --workers 1 --no-access-log"]

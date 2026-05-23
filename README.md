# Video Knowledge Base

Personal video knowledge base MVP for importing individual YouTube videos,
indexing available captions, searching transcript segments with OpenAI
embeddings, and opening YouTube at matching timestamps.

## Requirements

- Node.js 20+
- Yarn
- Docker
- OpenAI API key

## Local Setup

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
yarn install
yarn db:migrate
```

Set `OPENAI_API_KEY` in `.env` before running the API and worker.

## Run

```bash
yarn dev
```

Open `http://localhost:5173`.

## Verify

```bash
yarn run check
```

This runs all workspace tests, typechecks, and builds. Database-backed
repository tests run when `DATABASE_URL` points at a migrated Postgres database;
otherwise they are skipped.

## MVP Smoke Test

1. Import a public YouTube video with available captions.
2. Wait for the video status to become `indexed`.
3. Search for a phrase or topic from the video.
4. Open a timestamp result and confirm YouTube starts at that moment.

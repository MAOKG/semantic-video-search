# Video Knowledge Base MVP Design

## Overview

Build a hybrid local-first video knowledge base that lets a single user import individual YouTube videos, index available captions, search transcript content with natural language, and open the original YouTube video at the relevant timestamp.

The MVP should prove the core loop:

1. Add one YouTube URL.
2. Fetch metadata and available captions.
3. Split captions into timestamped transcript segments.
4. Embed transcript segments with OpenAI embeddings.
5. Search across indexed segments with natural language.
6. Open a result directly at its YouTube timestamp.

The first build is intentionally narrow. It does not include Bilibili, playlists, channel imports, user accounts, raw video storage, tags, collections, audio transcription fallback, transcript-player synchronization, or a full library management experience.

## Decisions

- Product shape: hybrid local-first web app that can be deployed later.
- Source support: YouTube individual video URLs only.
- Transcript source: available captions only; no audio transcription fallback.
- Embeddings: OpenAI API embeddings.
- Stack: full TypeScript.
- App shape: Vite React frontend, Hono API server, TypeScript worker, shared TypeScript package.
- Storage: Postgres with `pgvector`, run locally through Docker.
- User model: single-user, no auth.
- Jobs: Postgres-backed indexing jobs processed by a separate worker.
- Search results: individual timestamp hits, not grouped-by-video results.
- Multilingual behavior: store original captions and rely on multilingual embeddings; no translation UI in MVP.

## Architecture

Use a lean monorepo with clear service boundaries:

- `apps/web`: Vite React frontend.
- `apps/api`: Hono API server.
- `apps/worker`: TypeScript background indexing worker.
- `packages/shared`: shared schemas, types, and helpers used by the frontend, API, and worker.
- `packages/db`: database schema, migrations, and typed data access.
- `infra`: Docker Compose and local infrastructure configuration.

The frontend talks only to the API. The API validates imports, creates database records, enqueues jobs, and serves search results. The worker owns long-running indexing work. Postgres is the source of truth for video metadata, transcript segments, indexing jobs, and vector embeddings.

No raw video files are stored in the MVP. The app stores YouTube references, metadata, caption text, timestamps, and embeddings.

## Data Model

### `videos`

Stores one row per imported YouTube video.

Fields:

- `id`: internal UUID.
- `source`: source platform; initially only `youtube`.
- `source_video_id`: YouTube video ID.
- `url`: canonical YouTube URL.
- `title`: video title from metadata.
- `channel_name`: creator or channel name.
- `thumbnail_url`: thumbnail URL.
- `duration_seconds`: duration when available.
- `status`: `pending`, `indexing`, `indexed`, or `failed`.
- `failure_reason`: readable error when indexing fails.
- `created_at`: import time.
- `updated_at`: last update time.
- `indexed_at`: successful indexing completion time.

Constraints:

- Unique `(source, source_video_id)` to prevent duplicate imports.

### `transcript_segments`

Stores searchable timestamped caption chunks.

Fields:

- `id`: internal UUID.
- `video_id`: foreign key to `videos.id`.
- `start_seconds`: segment start time.
- `end_seconds`: segment end time.
- `text`: original caption text.
- `language`: caption language if known.
- `embedding`: `pgvector` embedding for semantic search.
- `created_at`: creation time.

Indexes:

- `video_id` for transcript lookup.
- Vector index on `embedding` for similarity search.

### `indexing_jobs`

Stores background work for the worker.

Fields:

- `id`: internal UUID.
- `video_id`: foreign key to `videos.id`.
- `status`: `pending`, `running`, `succeeded`, or `failed`.
- `attempts`: number of processing attempts.
- `locked_at`: worker lock timestamp.
- `last_error`: last readable failure.
- `created_at`: enqueue time.
- `updated_at`: last update time.
- `finished_at`: completion time.

The schema should support future re-indexing by creating a new job for an existing video and replacing that video's transcript segments after the worker succeeds.

## Runtime Flow

### Import

The user submits a YouTube URL in the web app. The frontend calls `POST /api/videos` with the URL.

The API:

1. Validates that the URL is a supported YouTube video URL.
2. Normalizes the YouTube video ID and canonical URL.
3. Upserts or returns the existing video record.
4. Creates an indexing job if the video is not already indexed or indexing.
5. Returns the video record and current indexing status.

This request should be quick. It should not fetch captions or create embeddings inline.

### Indexing

The worker continuously polls Postgres for pending jobs.

For each job, the worker:

1. Claims the job with a database lock.
2. Marks the video as `indexing`.
3. Fetches YouTube metadata.
4. Fetches available captions.
5. Fails clearly if no usable captions are available.
6. Splits captions into readable timestamped segments.
7. Calls OpenAI embeddings for each segment.
8. Stores transcript segments with vectors.
9. Marks the job as `succeeded` and the video as `indexed`.

If a step fails, the worker records a readable error on the job and video. Retry support can be simple in MVP: jobs can be retried up to a small fixed attempt count before becoming failed.

### Search

The user enters a natural language query in the web app. The frontend calls `GET /api/search?q=...`.

The API:

1. Validates the query is non-empty.
2. Creates an OpenAI embedding for the query.
3. Runs a `pgvector` similarity search against `transcript_segments.embedding`.
4. Joins each segment to its video metadata.
5. Returns ranked timestamp hits.

Each result includes:

- video ID.
- title.
- channel name.
- thumbnail URL.
- source platform.
- transcript snippet.
- start and end seconds.
- similarity score.
- canonical YouTube timestamp URL.

Ranking is primarily semantic relevance. The timestamp is not the ranking factor; it is the navigation target for each result.

### Timestamp Navigation

The frontend opens YouTube with a timestamp parameter, for example:

```text
https://www.youtube.com/watch?v=<videoId>&t=754s
```

The MVP opens the original platform player. It does not embed the player or synchronize transcript scrolling.

## User Experience

The first UI should be a focused workbench rather than a full library app.

The screen contains:

- a YouTube URL import form.
- a compact recent-video/status list.
- a search input.
- timestamped search results.

Video statuses should be visible:

- `pending`: import accepted, job waiting.
- `indexing`: worker is processing metadata/captions/embeddings.
- `indexed`: video is searchable.
- `failed`: video cannot be searched; show readable reason such as missing captions.

Search results should show:

- title.
- channel name.
- thumbnail.
- time range.
- transcript snippet.
- button or link to open at timestamp.

The MVP should not include tags, collections, playlists, bulk import, full transcript viewer, or transcript-player synchronization.

## Error Handling

Invalid YouTube URLs fail immediately in the API with a clear validation error.

Indexing failures are stored on the job and surfaced through the video's status:

- no captions available.
- video unavailable or private.
- metadata fetch failed.
- caption fetch failed.
- OpenAI embedding request failed.
- database write failed.

The UI should show failed imports without hiding them, because a visible failure is more useful than a silently missing video.

## Testing Strategy

Use test coverage around the core loop rather than broad UI polish.

API tests should cover:

- YouTube URL parsing and normalization.
- duplicate imports returning the existing video.
- job creation behavior.
- search query validation.
- response shape for timestamp hits.

Worker tests should cover:

- caption-to-segment splitting.
- missing-caption failure.
- successful indexing writes segments and marks the video indexed.
- failed indexing records job and video errors.

Database tests should cover:

- schema constraints.
- duplicate YouTube video prevention.
- vector search query shape against seeded data.

Frontend tests should cover:

- import form submission states.
- status rendering.
- search result rendering.
- timestamp link generation.

External services should be wrapped behind interfaces so tests can use fakes for YouTube caption retrieval and OpenAI embeddings.

## Future Enhancements

After the MVP proves the core loop, likely next steps are:

- Bilibili individual video imports.
- YouTube playlists.
- transcript viewer with clickable timestamps.
- re-index action in the UI.
- tags and collections.
- audio transcription fallback.
- translation or translated snippets for cross-language workflows.
- user accounts and hosted deployment.
- full video library browsing and filtering.

# Video Knowledge Base MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first usable loop for a personal video knowledge base: import one YouTube URL, index available captions, semantically search transcript segments, and open YouTube at the matching timestamp.

**Architecture:** Use a lean TypeScript monorepo with a Vite React frontend, Hono API server, TypeScript worker, shared validation/types, and a Postgres + pgvector database. The API handles quick request/response work, the worker owns metadata/caption/indexing jobs, and all OpenAI/YouTube calls sit behind small interfaces so tests use fakes.

**Tech Stack:** Yarn workspaces, TypeScript, Vite, React, Hono, Vitest, Postgres, pgvector, `pg`, `zod`, OpenAI Node SDK, `youtube-transcript`, Docker Compose.

---

## File Structure

- Create `package.json`: root workspace scripts.
- Create `tsconfig.base.json`: shared TypeScript compiler settings.
- Create `.env.example`: local configuration contract.
- Create `infra/docker-compose.yml`: Postgres + pgvector service.
- Create `packages/shared`: URL parsing, status enums, request/response schemas, timestamp helpers.
- Create `packages/db`: migrations, database client, typed repositories.
- Create `apps/api`: Hono HTTP API and API tests.
- Create `apps/worker`: indexing loop, YouTube provider, OpenAI embedding provider, worker tests.
- Create `apps/web`: Vite React workbench UI and component tests.

## Task 1: Bootstrap The TypeScript Monorepo

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.env.example`
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/worker/package.json`
- Create: `apps/worker/tsconfig.json`
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`

- [ ] **Step 1: Create the root workspace manifest**

Create `package.json`:

```json
{
  "name": "semantic-video-search",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "dev": "concurrently -n api,worker,web \"yarn workspace @svs/api dev\" \"yarn workspace @svs/worker dev\" \"yarn workspace @svs/web dev\"",
    "build": "yarn workspaces run build",
    "typecheck": "yarn workspaces run typecheck",
    "test": "yarn workspaces run test",
    "db:migrate": "yarn workspace @svs/db migrate"
  },
  "devDependencies": {
    "@types/node": "^20.12.12",
    "concurrently": "^9.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create the shared TypeScript config**

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  }
}
```

- [ ] **Step 3: Create the environment example**

Create `.env.example`:

```dotenv
DATABASE_URL=postgres://svs:svs@localhost:5432/semantic_video_search
OPENAI_API_KEY=replace_me
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
API_PORT=4000
WEB_PORT=5173
WORKER_POLL_INTERVAL_MS=2000
JOB_LOCK_TIMEOUT_SECONDS=600
```

- [ ] **Step 4: Create workspace package manifests**

Create `packages/shared/package.json`:

```json
{
  "name": "@svs/shared",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json --noEmit",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "zod": "^3.24.0"
  }
}
```

Create `packages/db/package.json`:

```json
{
  "name": "@svs/db",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json --noEmit",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run",
    "migrate": "tsx src/migrate.ts"
  },
  "dependencies": {
    "@svs/shared": "1.0.0",
    "pg": "^8.13.0"
  },
  "devDependencies": {
    "@types/pg": "^8.11.0"
  }
}
```

Create `apps/api/package.json`:

```json
{
  "name": "@svs/api",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc -p tsconfig.json --noEmit",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@hono/node-server": "^1.13.0",
    "@svs/db": "1.0.0",
    "@svs/shared": "1.0.0",
    "dotenv": "^16.4.0",
    "hono": "^4.6.0",
    "openai": "^4.71.0"
  }
}
```

Create `apps/worker/package.json`:

```json
{
  "name": "@svs/worker",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json --noEmit",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@svs/db": "1.0.0",
    "@svs/shared": "1.0.0",
    "dotenv": "^16.4.0",
    "openai": "^4.71.0",
    "youtube-transcript": "^1.2.1"
  }
}
```

Create `apps/web/package.json`:

```json
{
  "name": "@svs/web",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 0.0.0.0",
    "build": "tsc -p tsconfig.json --noEmit && vite build",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run --environment jsdom"
  },
  "dependencies": {
    "@svs/shared": "1.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "vite": "^5.4.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "jsdom": "^25.0.0"
  }
}
```

- [ ] **Step 5: Create package TypeScript configs**

For `packages/shared/tsconfig.json`, `packages/db/tsconfig.json`, `apps/api/tsconfig.json`, and `apps/worker/tsconfig.json`, use:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "types": ["node", "vitest/globals"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

For `apps/web/tsconfig.json`, use:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src/**/*.ts", "src/**/*.tsx", "test/**/*.ts", "test/**/*.tsx", "vite.config.ts"]
}
```

- [ ] **Step 6: Install dependencies**

Run:

```bash
yarn install
```

Expected: command exits 0 and creates `yarn.lock`.

- [ ] **Step 7: Verify workspace discovery**

Run:

```bash
yarn workspaces info
```

Expected: output lists `@svs/shared`, `@svs/db`, `@svs/api`, `@svs/worker`, and `@svs/web`.

- [ ] **Step 8: Commit**

```bash
git add package.json yarn.lock tsconfig.base.json .env.example apps packages
git commit -m "chore: bootstrap typescript monorepo"
```

## Task 2: Add Shared Types, Schemas, And YouTube URL Helpers

**Files:**
- Create: `packages/shared/src/youtube.ts`
- Create: `packages/shared/src/schemas.ts`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/test/youtube.test.ts`
- Create: `packages/shared/test/schemas.test.ts`

- [ ] **Step 1: Write failing URL helper tests**

Create `packages/shared/test/youtube.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildYouTubeTimestampUrl, parseYouTubeUrl } from "../src/youtube";

describe("parseYouTubeUrl", () => {
  it("parses standard watch URLs", () => {
    expect(parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({
      videoId: "dQw4w9WgXcQ",
      canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    });
  });

  it("parses short URLs", () => {
    expect(parseYouTubeUrl("https://youtu.be/dQw4w9WgXcQ?t=42")).toEqual({
      videoId: "dQw4w9WgXcQ",
      canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    });
  });

  it("parses shorts URLs", () => {
    expect(parseYouTubeUrl("https://youtube.com/shorts/dQw4w9WgXcQ")).toEqual({
      videoId: "dQw4w9WgXcQ",
      canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    });
  });

  it("rejects unsupported URLs", () => {
    expect(() => parseYouTubeUrl("https://vimeo.com/123")).toThrow("Unsupported YouTube URL");
  });

  it("builds timestamp URLs with whole seconds", () => {
    expect(buildYouTubeTimestampUrl("dQw4w9WgXcQ", 754.8)).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=754s"
    );
  });
});
```

- [ ] **Step 2: Run the failing URL tests**

Run:

```bash
yarn workspace @svs/shared test test/youtube.test.ts
```

Expected: FAIL with an import error for `../src/youtube`.

- [ ] **Step 3: Implement URL helpers**

Create `packages/shared/src/youtube.ts`:

```ts
export type ParsedYouTubeUrl = {
  videoId: string;
  canonicalUrl: string;
};

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeUrl(input: string): ParsedYouTubeUrl {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Unsupported YouTube URL");
  }

  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
  let videoId: string | null = null;

  if (host === "youtube.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v");
    } else {
      const [, route, id] = url.pathname.split("/");
      if (route === "shorts" || route === "embed") {
        videoId = id ?? null;
      }
    }
  }

  if (host === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
  }

  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) {
    throw new Error("Unsupported YouTube URL");
  }

  return {
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`
  };
}

export function buildYouTubeTimestampUrl(videoId: string, startSeconds: number): string {
  const seconds = Math.max(0, Math.floor(startSeconds));
  return `https://www.youtube.com/watch?v=${videoId}&t=${seconds}s`;
}
```

- [ ] **Step 4: Write schema tests**

Create `packages/shared/test/schemas.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { importVideoRequestSchema, searchResponseSchema } from "../src/schemas";

describe("shared schemas", () => {
  it("accepts an import request with a URL", () => {
    expect(importVideoRequestSchema.parse({ url: "https://youtu.be/dQw4w9WgXcQ" })).toEqual({
      url: "https://youtu.be/dQw4w9WgXcQ"
    });
  });

  it("rejects an empty search results payload with a missing query", () => {
    expect(() => searchResponseSchema.parse({ results: [] })).toThrow();
  });
});
```

- [ ] **Step 5: Implement shared schemas**

Create `packages/shared/src/schemas.ts`:

```ts
import { z } from "zod";

export const sourcePlatformSchema = z.enum(["youtube"]);
export type SourcePlatform = z.infer<typeof sourcePlatformSchema>;

export const videoStatusSchema = z.enum(["pending", "indexing", "indexed", "failed"]);
export type VideoStatus = z.infer<typeof videoStatusSchema>;

export const indexingJobStatusSchema = z.enum(["pending", "running", "succeeded", "failed"]);
export type IndexingJobStatus = z.infer<typeof indexingJobStatusSchema>;

export const importVideoRequestSchema = z.object({
  url: z.string().trim().min(1)
});
export type ImportVideoRequest = z.infer<typeof importVideoRequestSchema>;

export const videoRecordSchema = z.object({
  id: z.string().uuid(),
  source: sourcePlatformSchema,
  sourceVideoId: z.string(),
  url: z.string().url(),
  title: z.string().nullable(),
  channelName: z.string().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  status: videoStatusSchema,
  failureReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  indexedAt: z.string().nullable()
});
export type VideoRecord = z.infer<typeof videoRecordSchema>;

export const searchResultSchema = z.object({
  videoId: z.string().uuid(),
  sourceVideoId: z.string(),
  title: z.string(),
  channelName: z.string().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().nonnegative(),
  snippet: z.string(),
  score: z.number(),
  timestampUrl: z.string().url()
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const searchResponseSchema = z.object({
  query: z.string().min(1),
  results: z.array(searchResultSchema)
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;
```

Create `packages/shared/src/index.ts`:

```ts
export * from "./schemas";
export * from "./youtube";
```

- [ ] **Step 6: Verify shared package**

Run:

```bash
yarn workspace @svs/shared test
yarn workspace @svs/shared typecheck
```

Expected: both commands exit 0.

- [ ] **Step 7: Commit**

```bash
git add packages/shared
git commit -m "feat: add shared schemas and youtube helpers"
```

## Task 3: Add Postgres And pgvector Infrastructure

**Files:**
- Create: `infra/docker-compose.yml`
- Create: `packages/db/migrations/001_init.sql`
- Create: `packages/db/src/migrate.ts`
- Create: `packages/db/src/client.ts`
- Create: `packages/db/src/index.ts`

- [ ] **Step 1: Create local Postgres with pgvector**

Create `infra/docker-compose.yml`:

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: svs
      POSTGRES_PASSWORD: svs
      POSTGRES_DB: semantic_video_search
    ports:
      - "5432:5432"
    volumes:
      - svs-postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U svs -d semantic_video_search"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  svs-postgres-data:
```

- [ ] **Step 2: Create the initial migration**

Create `packages/db/migrations/001_init.sql`:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('youtube')),
  source_video_id text NOT NULL,
  url text NOT NULL,
  title text,
  channel_name text,
  thumbnail_url text,
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  status text NOT NULL CHECK (status IN ('pending', 'indexing', 'indexed', 'failed')),
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  indexed_at timestamptz,
  UNIQUE (source, source_video_id)
);

CREATE TABLE IF NOT EXISTS indexing_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('pending', 'running', 'succeeded', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS transcript_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  start_seconds double precision NOT NULL CHECK (start_seconds >= 0),
  end_seconds double precision NOT NULL CHECK (end_seconds >= start_seconds),
  text text NOT NULL,
  language text,
  embedding vector(1536) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS videos_status_idx ON videos(status);
CREATE INDEX IF NOT EXISTS indexing_jobs_status_created_idx ON indexing_jobs(status, created_at);
CREATE INDEX IF NOT EXISTS transcript_segments_video_id_idx ON transcript_segments(video_id);
CREATE INDEX IF NOT EXISTS transcript_segments_embedding_hnsw_idx
  ON transcript_segments USING hnsw (embedding vector_cosine_ops);
```

- [ ] **Step 3: Add database client and migration runner**

Create `packages/db/src/client.ts`:

```ts
import pg from "pg";

const { Pool } = pg;

export type Db = pg.Pool;

export function createDb(connectionString = process.env.DATABASE_URL): Db {
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }
  return new Pool({ connectionString });
}
```

Create `packages/db/src/migrate.ts`:

```ts
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb } from "./client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");

async function main() {
  const db = createDb();
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();

  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    await db.query(sql);
    console.log(`applied ${file}`);
  }

  await db.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

Create `packages/db/src/index.ts`:

```ts
export * from "./client";
```

- [ ] **Step 4: Start Postgres**

Run:

```bash
docker compose -f infra/docker-compose.yml up -d
```

Expected: command exits 0 and starts `semantic-video-search-postgres-1` or an equivalent Compose service name.

- [ ] **Step 5: Run migrations**

Run:

```bash
yarn db:migrate
```

Expected: output includes `applied 001_init.sql`.

- [ ] **Step 6: Verify database package**

Run:

```bash
yarn workspace @svs/db typecheck
```

Expected: command exits 0.

- [ ] **Step 7: Commit**

```bash
git add infra packages/db
git commit -m "feat: add postgres pgvector schema"
```

## Task 4: Add Typed Database Repositories

**Files:**
- Create: `packages/db/src/types.ts`
- Create: `packages/db/src/rows.ts`
- Create: `packages/db/src/repositories/videos.ts`
- Create: `packages/db/src/repositories/jobs.ts`
- Create: `packages/db/src/repositories/transcriptSegments.ts`
- Modify: `packages/db/src/index.ts`
- Create: `packages/db/test/repositories.test.ts`

- [ ] **Step 1: Write repository behavior tests**

Create `packages/db/test/repositories.test.ts`:

```ts
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createJobRepository, createTranscriptSegmentRepository, createVideoRepository, type Db } from "../src";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("repositories", () => {
  let db: Db;

  beforeAll(() => {
    db = createDb();
  });

  afterAll(async () => {
    await db.end();
  });

  it("deduplicates videos by source and source video id", async () => {
    const videos = createVideoRepository(db);
    const sourceVideoId = randomUUID().slice(0, 11);

    const first = await videos.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });
    const second = await videos.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    expect(second.id).toBe(first.id);
  });

  it("claims the oldest pending job", async () => {
    const videos = createVideoRepository(db);
    const jobs = createJobRepository(db);
    const sourceVideoId = randomUUID().slice(0, 11);
    const video = await videos.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    await jobs.enqueueIndexingJob(video.id);
    const claimed = await jobs.claimNextJob({ lockTimeoutSeconds: 600, maxAttempts: 3 });

    expect(claimed?.videoId).toBe(video.id);
    expect(claimed?.status).toBe("running");
  });

  it("searches transcript segments by vector distance", async () => {
    const videos = createVideoRepository(db);
    const segments = createTranscriptSegmentRepository(db);
    const sourceVideoId = randomUUID().slice(0, 11);
    const video = await videos.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });
    const embedding = Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0));

    await segments.replaceSegments(video.id, [
      {
        startSeconds: 12,
        endSeconds: 18,
        text: "React effect cleanup removes subscriptions.",
        language: "en",
        embedding
      }
    ]);

    const results = await segments.search(embedding, 5);
    expect(results[0]?.snippet).toContain("React effect cleanup");
    expect(results[0]?.sourceVideoId).toBe(sourceVideoId);
  });
});
```

- [ ] **Step 2: Run repository tests before implementation**

Run:

```bash
DATABASE_URL=postgres://svs:svs@localhost:5432/semantic_video_search yarn workspace @svs/db test test/repositories.test.ts
```

Expected: FAIL with missing exports from `../src`.

- [ ] **Step 3: Add row mapping and types**

Create `packages/db/src/types.ts`:

```ts
import type { SourcePlatform, VideoStatus, IndexingJobStatus } from "@svs/shared";

export type VideoRow = {
  id: string;
  source: SourcePlatform;
  source_video_id: string;
  url: string;
  title: string | null;
  channel_name: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  status: VideoStatus;
  failure_reason: string | null;
  created_at: Date;
  updated_at: Date;
  indexed_at: Date | null;
};

export type JobRow = {
  id: string;
  video_id: string;
  status: IndexingJobStatus;
  attempts: number;
  locked_at: Date | null;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
  finished_at: Date | null;
};

export type SearchRow = {
  video_id: string;
  source_video_id: string;
  title: string | null;
  channel_name: string | null;
  thumbnail_url: string | null;
  start_seconds: number;
  end_seconds: number;
  text: string;
  distance: number;
};
```

Create `packages/db/src/rows.ts`:

```ts
import type { VideoRecord } from "@svs/shared";
import type { JobRow, VideoRow } from "./types";

export function mapVideo(row: VideoRow): VideoRecord {
  return {
    id: row.id,
    source: row.source,
    sourceVideoId: row.source_video_id,
    url: row.url,
    title: row.title,
    channelName: row.channel_name,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_seconds,
    status: row.status,
    failureReason: row.failure_reason,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    indexedAt: row.indexed_at?.toISOString() ?? null
  };
}

export function mapJob(row: JobRow) {
  return {
    id: row.id,
    videoId: row.video_id,
    status: row.status,
    attempts: row.attempts,
    lockedAt: row.locked_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at
  };
}

export function vectorLiteral(values: number[]): string {
  return `[${values.join(",")}]`;
}
```

- [ ] **Step 4: Add video repository**

Create `packages/db/src/repositories/videos.ts`:

```ts
import type { VideoRecord } from "@svs/shared";
import type { Db } from "../client";
import { mapVideo } from "../rows";
import type { VideoRow } from "../types";

type CreateVideoInput = {
  source: "youtube";
  sourceVideoId: string;
  url: string;
};

type MetadataInput = {
  title: string | null;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
};

export function createVideoRepository(db: Db) {
  return {
    async createOrGetVideo(input: CreateVideoInput): Promise<VideoRecord> {
      const result = await db.query<VideoRow>(
        `
        INSERT INTO videos (source, source_video_id, url, status)
        VALUES ($1, $2, $3, 'pending')
        ON CONFLICT (source, source_video_id)
        DO UPDATE SET updated_at = now()
        RETURNING *
        `,
        [input.source, input.sourceVideoId, input.url]
      );
      return mapVideo(result.rows[0]!);
    },

    async listRecent(limit: number): Promise<VideoRecord[]> {
      const result = await db.query<VideoRow>(
        "SELECT * FROM videos ORDER BY created_at DESC LIMIT $1",
        [limit]
      );
      return result.rows.map(mapVideo);
    },

    async markIndexing(videoId: string): Promise<void> {
      await db.query(
        "UPDATE videos SET status = 'indexing', failure_reason = NULL, updated_at = now() WHERE id = $1",
        [videoId]
      );
    },

    async updateMetadata(videoId: string, metadata: MetadataInput): Promise<void> {
      await db.query(
        `
        UPDATE videos
        SET title = $2,
            channel_name = $3,
            thumbnail_url = $4,
            duration_seconds = $5,
            updated_at = now()
        WHERE id = $1
        `,
        [videoId, metadata.title, metadata.channelName, metadata.thumbnailUrl, metadata.durationSeconds]
      );
    },

    async markIndexed(videoId: string): Promise<void> {
      await db.query(
        "UPDATE videos SET status = 'indexed', failure_reason = NULL, indexed_at = now(), updated_at = now() WHERE id = $1",
        [videoId]
      );
    },

    async markFailed(videoId: string, reason: string): Promise<void> {
      await db.query(
        "UPDATE videos SET status = 'failed', failure_reason = $2, updated_at = now() WHERE id = $1",
        [videoId, reason]
      );
    }
  };
}
```

- [ ] **Step 5: Add job repository**

Create `packages/db/src/repositories/jobs.ts`:

```ts
import type { Db } from "../client";
import { mapJob } from "../rows";
import type { JobRow } from "../types";

export function createJobRepository(db: Db) {
  return {
    async enqueueIndexingJob(videoId: string): Promise<void> {
      await db.query(
        `
        INSERT INTO indexing_jobs (video_id, status)
        SELECT $1, 'pending'
        WHERE NOT EXISTS (
          SELECT 1 FROM indexing_jobs
          WHERE video_id = $1 AND status IN ('pending', 'running')
        )
        `,
        [videoId]
      );
    },

    async claimNextJob(options: { lockTimeoutSeconds: number; maxAttempts: number }) {
      const result = await db.query<JobRow>(
        `
        UPDATE indexing_jobs
        SET status = 'running',
            attempts = attempts + 1,
            locked_at = now(),
            updated_at = now()
        WHERE id = (
          SELECT id
          FROM indexing_jobs
          WHERE (
            status = 'pending'
            OR (
              status = 'running'
              AND locked_at < now() - ($1::int * interval '1 second')
              AND attempts < $2
            )
          )
          ORDER BY created_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING *
        `,
        [options.lockTimeoutSeconds, options.maxAttempts]
      );
      return result.rows[0] ? mapJob(result.rows[0]) : null;
    },

    async completeJob(jobId: string): Promise<void> {
      await db.query(
        "UPDATE indexing_jobs SET status = 'succeeded', finished_at = now(), updated_at = now() WHERE id = $1",
        [jobId]
      );
    },

    async failJob(jobId: string, message: string): Promise<void> {
      await db.query(
        "UPDATE indexing_jobs SET status = 'failed', last_error = $2, finished_at = now(), updated_at = now() WHERE id = $1",
        [jobId, message]
      );
    }
  };
}
```

- [ ] **Step 6: Add transcript segment repository**

Create `packages/db/src/repositories/transcriptSegments.ts`:

```ts
import { buildYouTubeTimestampUrl } from "@svs/shared";
import type { SearchResult } from "@svs/shared";
import type { Db } from "../client";
import { vectorLiteral } from "../rows";
import type { SearchRow } from "../types";

type SegmentInput = {
  startSeconds: number;
  endSeconds: number;
  text: string;
  language: string | null;
  embedding: number[];
};

export function createTranscriptSegmentRepository(db: Db) {
  return {
    async replaceSegments(videoId: string, segments: SegmentInput[]): Promise<void> {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM transcript_segments WHERE video_id = $1", [videoId]);
        for (const segment of segments) {
          await client.query(
            `
            INSERT INTO transcript_segments (video_id, start_seconds, end_seconds, text, language, embedding)
            VALUES ($1, $2, $3, $4, $5, $6::vector)
            `,
            [
              videoId,
              segment.startSeconds,
              segment.endSeconds,
              segment.text,
              segment.language,
              vectorLiteral(segment.embedding)
            ]
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },

    async search(queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
      const result = await db.query<SearchRow>(
        `
        SELECT
          v.id AS video_id,
          v.source_video_id,
          v.title,
          v.channel_name,
          v.thumbnail_url,
          ts.start_seconds,
          ts.end_seconds,
          ts.text,
          ts.embedding <=> $1::vector AS distance
        FROM transcript_segments ts
        JOIN videos v ON v.id = ts.video_id
        WHERE v.status = 'indexed'
        ORDER BY ts.embedding <=> $1::vector
        LIMIT $2
        `,
        [vectorLiteral(queryEmbedding), limit]
      );

      return result.rows.map((row) => ({
        videoId: row.video_id,
        sourceVideoId: row.source_video_id,
        title: row.title ?? "Untitled video",
        channelName: row.channel_name,
        thumbnailUrl: row.thumbnail_url,
        startSeconds: row.start_seconds,
        endSeconds: row.end_seconds,
        snippet: row.text,
        score: 1 - row.distance,
        timestampUrl: buildYouTubeTimestampUrl(row.source_video_id, row.start_seconds)
      }));
    }
  };
}
```

Modify `packages/db/src/index.ts`:

```ts
export * from "./client";
export * from "./repositories/jobs";
export * from "./repositories/transcriptSegments";
export * from "./repositories/videos";
export * from "./types";
```

- [ ] **Step 7: Verify repositories**

Run:

```bash
DATABASE_URL=postgres://svs:svs@localhost:5432/semantic_video_search yarn workspace @svs/db test
yarn workspace @svs/db typecheck
```

Expected: both commands exit 0.

- [ ] **Step 8: Commit**

```bash
git add packages/db
git commit -m "feat: add database repositories"
```

## Task 5: Add API App With Import And Search Endpoints

**Files:**
- Create: `apps/api/src/config.ts`
- Create: `apps/api/src/embedding.ts`
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/server.ts`
- Create: `apps/api/test/app.test.ts`

- [ ] **Step 1: Write API tests with fake dependencies**

Create `apps/api/test/app.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { createApp, type ApiDependencies } from "../src/app";

function deps(): ApiDependencies {
  return {
    videos: {
      createOrGetVideo: vi.fn(async () => ({
        id: "00000000-0000-4000-8000-000000000001",
        source: "youtube",
        sourceVideoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        title: null,
        channelName: null,
        thumbnailUrl: null,
        durationSeconds: null,
        status: "pending",
        failureReason: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
        indexedAt: null
      })),
      listRecent: vi.fn(async () => [])
    },
    jobs: {
      enqueueIndexingJob: vi.fn(async () => undefined)
    },
    segments: {
      search: vi.fn(async () => [
        {
          videoId: "00000000-0000-4000-8000-000000000001",
          sourceVideoId: "dQw4w9WgXcQ",
          title: "React Hooks Deep Dive",
          channelName: "Example Channel",
          thumbnailUrl: null,
          startSeconds: 12,
          endSeconds: 18,
          snippet: "cleanup runs before the effect runs again",
          score: 0.91,
          timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"
        }
      ])
    },
    embedQuery: vi.fn(async () => Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0)))
  };
}

describe("API app", () => {
  it("imports a YouTube video and enqueues indexing", async () => {
    const dependencies = deps();
    const app = createApp(dependencies);

    const response = await app.request("/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" })
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.video.sourceVideoId).toBe("dQw4w9WgXcQ");
    expect(dependencies.jobs.enqueueIndexingJob).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000001");
  });

  it("rejects invalid import URLs", async () => {
    const app = createApp(deps());
    const response = await app.request("/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://vimeo.com/123" })
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Unsupported YouTube URL" });
  });

  it("returns timestamped search hits", async () => {
    const app = createApp(deps());
    const response = await app.request("/api/search?q=React%20cleanup");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0].timestampUrl).toContain("&t=12s");
  });
});
```

- [ ] **Step 2: Run failing API tests**

Run:

```bash
yarn workspace @svs/api test test/app.test.ts
```

Expected: FAIL with an import error for `../src/app`.

- [ ] **Step 3: Implement API configuration and embedding wrapper**

Create `apps/api/src/config.ts`:

```ts
import "dotenv/config";

export type ApiConfig = {
  port: number;
  databaseUrl: string;
  openaiApiKey: string;
  embeddingModel: string;
};

export function loadConfig(): ApiConfig {
  const databaseUrl = process.env.DATABASE_URL;
  const openaiApiKey = process.env.OPENAI_API_KEY;

  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!openaiApiKey) throw new Error("OPENAI_API_KEY is required");

  return {
    port: Number(process.env.API_PORT ?? 4000),
    databaseUrl,
    openaiApiKey,
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small"
  };
}
```

Create `apps/api/src/embedding.ts`:

```ts
import OpenAI from "openai";

export type EmbedQuery = (text: string) => Promise<number[]>;

export function createOpenAIEmbedQuery(options: { apiKey: string; model: string }): EmbedQuery {
  const client = new OpenAI({ apiKey: options.apiKey });

  return async (text: string) => {
    const response = await client.embeddings.create({
      model: options.model,
      input: text
    });

    const embedding = response.data[0]?.embedding;
    if (!embedding) {
      throw new Error("OpenAI embedding response did not include an embedding");
    }
    return embedding;
  };
}
```

- [ ] **Step 4: Implement Hono app**

Create `apps/api/src/app.ts`:

```ts
import { Hono } from "hono";
import { importVideoRequestSchema } from "@svs/shared";
import { parseYouTubeUrl } from "@svs/shared";
import type { SearchResult, VideoRecord } from "@svs/shared";

export type ApiDependencies = {
  videos: {
    createOrGetVideo(input: { source: "youtube"; sourceVideoId: string; url: string }): Promise<VideoRecord>;
    listRecent(limit: number): Promise<VideoRecord[]>;
  };
  jobs: {
    enqueueIndexingJob(videoId: string): Promise<void>;
  };
  segments: {
    search(queryEmbedding: number[], limit: number): Promise<SearchResult[]>;
  };
  embedQuery(text: string): Promise<number[]>;
};

export function createApp(dependencies: ApiDependencies) {
  const app = new Hono();

  app.get("/api/health", (context) => context.json({ ok: true }));

  app.post("/api/videos", async (context) => {
    const json = await context.req.json().catch(() => null);
    const parsed = importVideoRequestSchema.safeParse(json);
    if (!parsed.success) {
      return context.json({ error: "A YouTube URL is required" }, 400);
    }

    try {
      const youtube = parseYouTubeUrl(parsed.data.url);
      const video = await dependencies.videos.createOrGetVideo({
        source: "youtube",
        sourceVideoId: youtube.videoId,
        url: youtube.canonicalUrl
      });
      if (video.status !== "indexed" && video.status !== "indexing") {
        await dependencies.jobs.enqueueIndexingJob(video.id);
      }
      return context.json({ video }, 201);
    } catch (error) {
      return context.json({ error: error instanceof Error ? error.message : "Import failed" }, 400);
    }
  });

  app.get("/api/videos/recent", async (context) => {
    const videos = await dependencies.videos.listRecent(20);
    return context.json({ videos });
  });

  app.get("/api/search", async (context) => {
    const query = context.req.query("q")?.trim() ?? "";
    if (!query) {
      return context.json({ error: "Search query is required" }, 400);
    }

    const embedding = await dependencies.embedQuery(query);
    const results = await dependencies.segments.search(embedding, 10);
    return context.json({ query, results });
  });

  return app;
}
```

- [ ] **Step 5: Implement API server entrypoint**

Create `apps/api/src/server.ts`:

```ts
import { serve } from "@hono/node-server";
import { createDb, createJobRepository, createTranscriptSegmentRepository, createVideoRepository } from "@svs/db";
import { createApp } from "./app";
import { createOpenAIEmbedQuery } from "./embedding";
import { loadConfig } from "./config";

const config = loadConfig();
const db = createDb(config.databaseUrl);

const app = createApp({
  videos: createVideoRepository(db),
  jobs: createJobRepository(db),
  segments: createTranscriptSegmentRepository(db),
  embedQuery: createOpenAIEmbedQuery({
    apiKey: config.openaiApiKey,
    model: config.embeddingModel
  })
});

serve({ fetch: app.fetch, port: config.port });
console.log(`API listening on http://localhost:${config.port}`);
```

- [ ] **Step 6: Verify API package**

Run:

```bash
yarn workspace @svs/api test
yarn workspace @svs/api typecheck
```

Expected: both commands exit 0.

- [ ] **Step 7: Commit**

```bash
git add apps/api
git commit -m "feat: add video import and search api"
```

## Task 6: Add Transcript Segmentation And YouTube Provider

**Files:**
- Create: `apps/worker/src/segmenter.ts`
- Create: `apps/worker/src/youtubeProvider.ts`
- Create: `apps/worker/test/segmenter.test.ts`

- [ ] **Step 1: Write segmenter tests**

Create `apps/worker/test/segmenter.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { segmentCaptions, type CaptionCue } from "../src/segmenter";

describe("segmentCaptions", () => {
  it("merges nearby caption cues into readable segments", () => {
    const cues: CaptionCue[] = [
      { text: "React effects can return a cleanup function.", startSeconds: 10, durationSeconds: 4 },
      { text: "That cleanup runs before the effect runs again.", startSeconds: 14, durationSeconds: 5 },
      { text: "It is useful for subscriptions and timers.", startSeconds: 19, durationSeconds: 5 }
    ];

    expect(segmentCaptions(cues, { maxDurationSeconds: 30, maxChars: 220 })).toEqual([
      {
        startSeconds: 10,
        endSeconds: 24,
        text: "React effects can return a cleanup function. That cleanup runs before the effect runs again. It is useful for subscriptions and timers."
      }
    ]);
  });

  it("splits long transcript stretches", () => {
    const cues: CaptionCue[] = [
      { text: "first", startSeconds: 0, durationSeconds: 20 },
      { text: "second", startSeconds: 20, durationSeconds: 20 },
      { text: "third", startSeconds: 40, durationSeconds: 20 }
    ];

    expect(segmentCaptions(cues, { maxDurationSeconds: 35, maxChars: 200 })).toEqual([
      { startSeconds: 0, endSeconds: 40, text: "first second" },
      { startSeconds: 40, endSeconds: 60, text: "third" }
    ]);
  });
});
```

- [ ] **Step 2: Run failing segmenter tests**

Run:

```bash
yarn workspace @svs/worker test test/segmenter.test.ts
```

Expected: FAIL with an import error for `../src/segmenter`.

- [ ] **Step 3: Implement segmenter**

Create `apps/worker/src/segmenter.ts`:

```ts
export type CaptionCue = {
  text: string;
  startSeconds: number;
  durationSeconds: number;
};

export type TranscriptSegmentDraft = {
  startSeconds: number;
  endSeconds: number;
  text: string;
};

export type SegmentOptions = {
  maxDurationSeconds: number;
  maxChars: number;
};

const DEFAULT_OPTIONS: SegmentOptions = {
  maxDurationSeconds: 60,
  maxChars: 700
};

export function segmentCaptions(cues: CaptionCue[], options: SegmentOptions = DEFAULT_OPTIONS): TranscriptSegmentDraft[] {
  const segments: TranscriptSegmentDraft[] = [];
  let current: TranscriptSegmentDraft | null = null;

  for (const cue of cues) {
    const cleanText = cue.text.replace(/\s+/g, " ").trim();
    if (!cleanText) continue;

    const cueEnd = cue.startSeconds + cue.durationSeconds;

    if (!current) {
      current = { startSeconds: cue.startSeconds, endSeconds: cueEnd, text: cleanText };
      continue;
    }

    const nextText = `${current.text} ${cleanText}`;
    const nextDuration = cueEnd - current.startSeconds;

    if (nextDuration > options.maxDurationSeconds || nextText.length > options.maxChars) {
      segments.push(current);
      current = { startSeconds: cue.startSeconds, endSeconds: cueEnd, text: cleanText };
    } else {
      current = { ...current, endSeconds: cueEnd, text: nextText };
    }
  }

  if (current) {
    segments.push(current);
  }

  return segments;
}
```

- [ ] **Step 4: Implement YouTube metadata and captions provider**

Create `apps/worker/src/youtubeProvider.ts`:

```ts
import { YoutubeTranscript } from "youtube-transcript";
import type { CaptionCue } from "./segmenter";

export type YouTubeMetadata = {
  title: string | null;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
};

export type YouTubeProvider = {
  fetchMetadata(url: string): Promise<YouTubeMetadata>;
  fetchCaptions(videoId: string): Promise<{ language: string | null; cues: CaptionCue[] }>;
};

export function createYouTubeProvider(): YouTubeProvider {
  return {
    async fetchMetadata(url: string) {
      const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
      if (!response.ok) {
        throw new Error(`YouTube metadata fetch failed with status ${response.status}`);
      }
      const json = (await response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        title: json.title ?? null,
        channelName: json.author_name ?? null,
        thumbnailUrl: json.thumbnail_url ?? null,
        durationSeconds: null
      };
    },

    async fetchCaptions(videoId: string) {
      const transcript = await YoutubeTranscript.fetchTranscript(videoId);
      const cues = transcript.map((item) => ({
        text: item.text,
        startSeconds: item.offset / 1000,
        durationSeconds: item.duration / 1000
      }));

      return {
        language: null,
        cues
      };
    }
  };
}
```

- [ ] **Step 5: Verify worker package**

Run:

```bash
yarn workspace @svs/worker test test/segmenter.test.ts
yarn workspace @svs/worker typecheck
```

Expected: both commands exit 0.

- [ ] **Step 6: Commit**

```bash
git add apps/worker
git commit -m "feat: add youtube caption segmentation"
```

## Task 7: Add Worker Job Processor

**Files:**
- Create: `apps/worker/src/embedding.ts`
- Create: `apps/worker/src/processor.ts`
- Create: `apps/worker/src/index.ts`
- Create: `apps/worker/test/processor.test.ts`

- [ ] **Step 1: Write processor tests with fakes**

Create `apps/worker/test/processor.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { createJobProcessor, type WorkerDependencies } from "../src/processor";

function deps(overrides: Partial<WorkerDependencies> = {}): WorkerDependencies {
  return {
    jobs: {
      claimNextJob: vi.fn(async () => ({ id: "job-1", videoId: "video-1", status: "running" as const })),
      completeJob: vi.fn(async () => undefined),
      failJob: vi.fn(async () => undefined)
    },
    videos: {
      markIndexing: vi.fn(async () => undefined),
      updateMetadata: vi.fn(async () => undefined),
      markIndexed: vi.fn(async () => undefined),
      markFailed: vi.fn(async () => undefined)
    },
    segments: {
      replaceSegments: vi.fn(async () => undefined)
    },
    youtube: {
      fetchMetadata: vi.fn(async () => ({
        title: "React Hooks Deep Dive",
        channelName: "Example Channel",
        thumbnailUrl: "https://i.ytimg.com/example.jpg",
        durationSeconds: null
      })),
      fetchCaptions: vi.fn(async () => ({
        language: "en",
        cues: [{ text: "cleanup runs before effects rerun", startSeconds: 12, durationSeconds: 4 }]
      }))
    },
    embedTexts: vi.fn(async () => [Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0))]),
    getVideoForJob: vi.fn(async () => ({
      id: "video-1",
      source: "youtube" as const,
      sourceVideoId: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    })),
    lockTimeoutSeconds: 600,
    maxAttempts: 3,
    ...overrides
  };
}

describe("createJobProcessor", () => {
  it("indexes captions and completes the job", async () => {
    const dependencies = deps();
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.segments.replaceSegments).toHaveBeenCalledWith("video-1", [
      {
        startSeconds: 12,
        endSeconds: 16,
        text: "cleanup runs before effects rerun",
        language: "en",
        embedding: expect.any(Array)
      }
    ]);
    expect(dependencies.videos.markIndexed).toHaveBeenCalledWith("video-1");
    expect(dependencies.jobs.completeJob).toHaveBeenCalledWith("job-1");
  });

  it("marks the job and video failed when captions are missing", async () => {
    const dependencies = deps({
      youtube: {
        fetchMetadata: vi.fn(async () => ({ title: null, channelName: null, thumbnailUrl: null, durationSeconds: null })),
        fetchCaptions: vi.fn(async () => ({ language: null, cues: [] }))
      }
    });
    const processor = createJobProcessor(dependencies);

    await processor.processNext();

    expect(dependencies.jobs.failJob).toHaveBeenCalledWith("job-1", "No usable captions found");
    expect(dependencies.videos.markFailed).toHaveBeenCalledWith("video-1", "No usable captions found");
  });
});
```

- [ ] **Step 2: Run failing processor tests**

Run:

```bash
yarn workspace @svs/worker test test/processor.test.ts
```

Expected: FAIL with an import error for `../src/processor`.

- [ ] **Step 3: Implement embedding wrapper**

Create `apps/worker/src/embedding.ts`:

```ts
import OpenAI from "openai";

export type EmbedTexts = (texts: string[]) => Promise<number[][]>;

export function createOpenAIEmbedTexts(options: { apiKey: string; model: string }): EmbedTexts {
  const client = new OpenAI({ apiKey: options.apiKey });

  return async (texts: string[]) => {
    if (texts.length === 0) return [];

    const response = await client.embeddings.create({
      model: options.model,
      input: texts
    });

    return response.data.map((item) => item.embedding);
  };
}
```

- [ ] **Step 4: Implement job processor**

Create `apps/worker/src/processor.ts`:

```ts
import { segmentCaptions } from "./segmenter";
import type { YouTubeProvider } from "./youtubeProvider";
import type { EmbedTexts } from "./embedding";

type ClaimedJob = {
  id: string;
  videoId: string;
  status: "running";
};

type VideoForJob = {
  id: string;
  source: "youtube";
  sourceVideoId: string;
  url: string;
};

export type WorkerDependencies = {
  jobs: {
    claimNextJob(options: { lockTimeoutSeconds: number; maxAttempts: number }): Promise<ClaimedJob | null>;
    completeJob(jobId: string): Promise<void>;
    failJob(jobId: string, message: string): Promise<void>;
  };
  videos: {
    markIndexing(videoId: string): Promise<void>;
    updateMetadata(videoId: string, metadata: { title: string | null; channelName: string | null; thumbnailUrl: string | null; durationSeconds: number | null }): Promise<void>;
    markIndexed(videoId: string): Promise<void>;
    markFailed(videoId: string, reason: string): Promise<void>;
  };
  segments: {
    replaceSegments(videoId: string, segments: Array<{ startSeconds: number; endSeconds: number; text: string; language: string | null; embedding: number[] }>): Promise<void>;
  };
  youtube: YouTubeProvider;
  embedTexts: EmbedTexts;
  getVideoForJob(videoId: string): Promise<VideoForJob>;
  lockTimeoutSeconds: number;
  maxAttempts: number;
};

export function createJobProcessor(dependencies: WorkerDependencies) {
  return {
    async processNext(): Promise<boolean> {
      const job = await dependencies.jobs.claimNextJob({
        lockTimeoutSeconds: dependencies.lockTimeoutSeconds,
        maxAttempts: dependencies.maxAttempts
      });
      if (!job) return false;

      try {
        const video = await dependencies.getVideoForJob(job.videoId);
        await dependencies.videos.markIndexing(video.id);

        const metadata = await dependencies.youtube.fetchMetadata(video.url);
        await dependencies.videos.updateMetadata(video.id, metadata);

        const captions = await dependencies.youtube.fetchCaptions(video.sourceVideoId);
        const drafts = segmentCaptions(captions.cues);
        if (drafts.length === 0) {
          throw new Error("No usable captions found");
        }

        const embeddings = await dependencies.embedTexts(drafts.map((segment) => segment.text));
        const segments = drafts.map((segment, index) => ({
          ...segment,
          language: captions.language,
          embedding: embeddings[index]!
        }));

        await dependencies.segments.replaceSegments(video.id, segments);
        await dependencies.videos.markIndexed(video.id);
        await dependencies.jobs.completeJob(job.id);
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Indexing failed";
        await dependencies.videos.markFailed(job.videoId, message);
        await dependencies.jobs.failJob(job.id, message);
        return true;
      }
    }
  };
}
```

- [ ] **Step 5: Add video lookup required by worker**

Modify `packages/db/src/repositories/videos.ts` by adding this method inside the returned object:

```ts
async getVideoForJob(videoId: string) {
  const result = await db.query<VideoRow>(
    "SELECT * FROM videos WHERE id = $1",
    [videoId]
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error(`Video not found for job: ${videoId}`);
  }
  return {
    id: row.id,
    source: row.source,
    sourceVideoId: row.source_video_id,
    url: row.url
  };
}
```

- [ ] **Step 6: Implement worker entrypoint**

Create `apps/worker/src/index.ts`:

```ts
import "dotenv/config";
import { createDb, createJobRepository, createTranscriptSegmentRepository, createVideoRepository } from "@svs/db";
import { createOpenAIEmbedTexts } from "./embedding";
import { createJobProcessor } from "./processor";
import { createYouTubeProvider } from "./youtubeProvider";

const databaseUrl = process.env.DATABASE_URL;
const openaiApiKey = process.env.OPENAI_API_KEY;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!openaiApiKey) throw new Error("OPENAI_API_KEY is required");

const db = createDb(databaseUrl);
const videos = createVideoRepository(db);
const processor = createJobProcessor({
  jobs: createJobRepository(db),
  videos,
  segments: createTranscriptSegmentRepository(db),
  youtube: createYouTubeProvider(),
  embedTexts: createOpenAIEmbedTexts({
    apiKey: openaiApiKey,
    model: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small"
  }),
  getVideoForJob: videos.getVideoForJob,
  lockTimeoutSeconds: Number(process.env.JOB_LOCK_TIMEOUT_SECONDS ?? 600),
  maxAttempts: 3
});

const pollIntervalMs = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 2000);

async function loop() {
  for (;;) {
    const processed = await processor.processNext();
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 7: Verify worker**

Run:

```bash
yarn workspace @svs/worker test
yarn workspace @svs/worker typecheck
yarn workspace @svs/db typecheck
```

Expected: all commands exit 0.

- [ ] **Step 8: Commit**

```bash
git add apps/worker packages/db
git commit -m "feat: add indexing worker processor"
```

## Task 8: Add The React Workbench UI

**Files:**
- Create: `apps/web/index.html`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/src/api.ts`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/styles.css`
- Create: `apps/web/test/App.test.tsx`

- [ ] **Step 1: Write UI tests**

Create `apps/web/test/App.test.tsx`:

```tsx
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

describe("App", () => {
  it("imports a video and refreshes recent videos", async () => {
    const api = {
      importVideo: vi.fn(async () => ({
        video: {
          id: "00000000-0000-4000-8000-000000000001",
          source: "youtube" as const,
          sourceVideoId: "dQw4w9WgXcQ",
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          title: null,
          channelName: null,
          thumbnailUrl: null,
          durationSeconds: null,
          status: "pending" as const,
          failureReason: null,
          createdAt: new Date(0).toISOString(),
          updatedAt: new Date(0).toISOString(),
          indexedAt: null
        }
      })),
      listRecentVideos: vi.fn(async () => ({ videos: [] })),
      search: vi.fn(async () => ({ query: "cleanup", results: [] }))
    };

    render(<App api={api} />);
    fireEvent.change(screen.getByLabelText("YouTube URL"), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add video" }));

    await waitFor(() => expect(api.importVideo).toHaveBeenCalledWith("https://youtu.be/dQw4w9WgXcQ"));
  });

  it("renders timestamped search results", async () => {
    const api = {
      importVideo: vi.fn(),
      listRecentVideos: vi.fn(async () => ({ videos: [] })),
      search: vi.fn(async () => ({
        query: "cleanup",
        results: [
          {
            videoId: "00000000-0000-4000-8000-000000000001",
            sourceVideoId: "dQw4w9WgXcQ",
            title: "React Hooks Deep Dive",
            channelName: "Example Channel",
            thumbnailUrl: null,
            startSeconds: 12,
            endSeconds: 18,
            snippet: "cleanup runs before effects rerun",
            score: 0.91,
            timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"
          }
        ]
      }))
    };

    render(<App api={api} />);
    fireEvent.change(screen.getByLabelText("Search transcripts"), { target: { value: "cleanup" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("React Hooks Deep Dive")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open at 0:12" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"
    );
  });
});
```

- [ ] **Step 2: Run failing UI tests**

Run:

```bash
yarn workspace @svs/web test test/App.test.tsx
```

Expected: FAIL with an import error for `../src/App`.

- [ ] **Step 3: Implement web API client**

Create `apps/web/src/api.ts`:

```ts
import type { SearchResponse, VideoRecord } from "@svs/shared";

export type WebApi = {
  importVideo(url: string): Promise<{ video: VideoRecord }>;
  listRecentVideos(): Promise<{ videos: VideoRecord[] }>;
  search(query: string): Promise<SearchResponse>;
};

async function readJson<T>(response: Response): Promise<T> {
  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error ?? "Request failed");
  }
  return json as T;
}

export const api: WebApi = {
  async importVideo(url: string) {
    return readJson<{ video: VideoRecord }>(
      await fetch("/api/videos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url })
      })
    );
  },

  async listRecentVideos() {
    return readJson<{ videos: VideoRecord[] }>(await fetch("/api/videos/recent"));
  },

  async search(query: string) {
    return readJson<SearchResponse>(await fetch(`/api/search?q=${encodeURIComponent(query)}`));
  }
};
```

- [ ] **Step 4: Implement React app**

Create `apps/web/src/App.tsx`:

```tsx
import { useEffect, useState } from "react";
import type { SearchResult, VideoRecord } from "@svs/shared";
import { api as defaultApi, type WebApi } from "./api";

function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remainder = String(whole % 60).padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function App({ api = defaultApi }: { api?: WebApi }) {
  const [url, setUrl] = useState("");
  const [query, setQuery] = useState("");
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refreshVideos() {
    const response = await api.listRecentVideos();
    setVideos(response.videos);
  }

  useEffect(() => {
    refreshVideos().catch((error) => setMessage(error instanceof Error ? error.message : "Could not load videos"));
  }, []);

  async function submitImport(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api.importVideo(url);
      setUrl("");
      setMessage("Video queued for indexing.");
      await refreshVideos();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await api.search(query);
      setResults(response.results);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="appShell">
      <section className="sidebar" aria-label="Import and recent videos">
        <h1>Video Knowledge Base</h1>
        <form onSubmit={submitImport} className="panel">
          <label htmlFor="youtube-url">YouTube URL</label>
          <input id="youtube-url" value={url} onChange={(event) => setUrl(event.target.value)} />
          <button disabled={busy || !url.trim()}>Add video</button>
        </form>

        <div className="panel">
          <h2>Recent videos</h2>
          {videos.length === 0 ? <p>No videos yet.</p> : null}
          {videos.map((video) => (
            <article key={video.id} className="videoRow">
              <strong>{video.title ?? video.url}</strong>
              <span>{video.status}</span>
              {video.failureReason ? <small>{video.failureReason}</small> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="resultsArea" aria-label="Search">
        <form onSubmit={submitSearch} className="searchBar">
          <label htmlFor="search-query">Search transcripts</label>
          <input id="search-query" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button disabled={busy || !query.trim()}>Search</button>
        </form>

        {message ? <p role="status" className="message">{message}</p> : null}

        <div className="resultsList">
          {results.map((result) => (
            <article key={`${result.videoId}-${result.startSeconds}`} className="resultCard">
              <div>
                <h2>{result.title}</h2>
                <p>{result.channelName ?? "YouTube"}</p>
              </div>
              <p>{result.snippet}</p>
              <a href={result.timestampUrl} target="_blank" rel="noreferrer">
                Open at {formatTime(result.startSeconds)}
              </a>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
```

- [ ] **Step 5: Add Vite entrypoint and styles**

Create `apps/web/src/main.tsx`:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

Create `apps/web/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Video Knowledge Base</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Create `apps/web/vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: {
      "/api": "http://localhost:4000"
    }
  }
});
```

Create `apps/web/src/styles.css`:

```css
:root {
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #18202a;
  background: #f6f7f9;
}

body {
  margin: 0;
}

button,
input {
  font: inherit;
}

.appShell {
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
  min-height: 100vh;
}

.sidebar {
  border-right: 1px solid #d8dee6;
  background: #ffffff;
  padding: 24px;
}

.resultsArea {
  padding: 24px;
}

.panel,
.searchBar,
.resultCard {
  background: #ffffff;
  border: 1px solid #d8dee6;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
}

.panel,
.searchBar {
  display: grid;
  gap: 10px;
}

input {
  border: 1px solid #b8c2cf;
  border-radius: 6px;
  padding: 10px 12px;
}

button,
.resultCard a {
  border: 0;
  border-radius: 6px;
  background: #1456d9;
  color: #ffffff;
  padding: 10px 12px;
  text-decoration: none;
  width: fit-content;
}

button:disabled {
  background: #8fa3c8;
}

.videoRow {
  border-top: 1px solid #e4e8ee;
  padding: 12px 0;
  display: grid;
  gap: 4px;
}

.message {
  background: #eef4ff;
  border: 1px solid #c7d8ff;
  border-radius: 8px;
  padding: 12px;
}

.resultsList {
  display: grid;
  gap: 12px;
}

.resultCard {
  display: grid;
  gap: 10px;
}

@media (max-width: 800px) {
  .appShell {
    grid-template-columns: 1fr;
  }

  .sidebar {
    border-right: 0;
    border-bottom: 1px solid #d8dee6;
  }
}
```

- [ ] **Step 6: Verify web package**

Run:

```bash
yarn workspace @svs/web test
yarn workspace @svs/web typecheck
yarn workspace @svs/web build
```

Expected: all commands exit 0.

- [ ] **Step 7: Commit**

```bash
git add apps/web
git commit -m "feat: add video search workbench"
```

## Task 9: Wire End-To-End Local Verification

**Files:**
- Create: `README.md`
- Modify: `package.json`

- [ ] **Step 1: Add local run documentation**

Create `README.md`:

````md
# Video Knowledge Base

Personal video knowledge base MVP for importing individual YouTube videos, indexing available captions, searching transcript segments with OpenAI embeddings, and opening YouTube at matching timestamps.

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

Set `OPENAI_API_KEY` in `.env`.

## Run

```bash
yarn dev
```

Open `http://localhost:5173`.

## Verify

```bash
yarn test
yarn typecheck
yarn build
```
````

- [ ] **Step 2: Add a root check script**

Modify the root `package.json` scripts:

```json
{
  "scripts": {
    "dev": "concurrently -n api,worker,web \"yarn workspace @svs/api dev\" \"yarn workspace @svs/worker dev\" \"yarn workspace @svs/web dev\"",
    "build": "yarn workspaces run build",
    "typecheck": "yarn workspaces run typecheck",
    "test": "yarn workspaces run test",
    "check": "yarn test && yarn typecheck && yarn build",
    "db:migrate": "yarn workspace @svs/db migrate"
  }
}
```

- [ ] **Step 3: Run full automated verification**

Run:

```bash
yarn check
```

Expected: all workspace tests, typechecks, and builds exit 0.

- [ ] **Step 4: Run local services manually**

Run:

```bash
docker compose -f infra/docker-compose.yml up -d
yarn db:migrate
yarn dev
```

Expected:

- API logs `API listening on http://localhost:4000`.
- Web is available at `http://localhost:5173`.
- Worker stays running without crashing.

- [ ] **Step 5: Manual MVP smoke test**

In the browser:

1. Open `http://localhost:5173`.
2. Import a public YouTube video with available captions.
3. Wait for status to become `indexed`.
4. Search for a phrase or topic from the video.
5. Open the timestamp result.

Expected: YouTube opens at the timestamp shown in the result.

- [ ] **Step 6: Commit**

```bash
git add README.md package.json
git commit -m "docs: add local verification workflow"
```

## Coverage Map

- YouTube URL import: Task 2 and Task 5.
- Metadata and captions: Task 6 and Task 7.
- Transcript timestamp segmentation: Task 6.
- OpenAI embeddings: Task 5 and Task 7.
- Postgres + pgvector storage: Task 3 and Task 4.
- Postgres-backed jobs: Task 3, Task 4, and Task 7.
- Semantic search: Task 4 and Task 5.
- Timestamp navigation: Task 2, Task 4, and Task 8.
- Single-screen MVP UX: Task 8.
- Local hybrid setup: Task 1, Task 3, and Task 9.

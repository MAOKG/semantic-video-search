import { describe, expect, it, vi } from "vitest";
import type { SearchResult, VideoRecord } from "@svs/shared";
import { createApp, type ApiDependencies } from "../src/app";
import { loadConfig } from "../src/config";

function videoRecord(overrides: Partial<VideoRecord> = {}): VideoRecord {
  return {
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
    indexedAt: null,
    ...overrides
  };
}

function deps(): ApiDependencies {
  const video = videoRecord();
  const searchResults: SearchResult[] = [
    {
      videoId: "00000000-0000-4000-8000-000000000001",
      source: "youtube",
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
  ];

  return {
    videos: {
      createOrGetVideo: vi.fn(async () => video),
      listRecent: vi.fn(async () => [])
    },
    jobs: {
      enqueueIndexingJob: vi.fn(async () => undefined)
    },
    segments: {
      search: vi.fn(async () => searchResults)
    },
    embedQuery: vi.fn(async () =>
      Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0))
    )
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
    expect(dependencies.jobs.enqueueIndexingJob).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001"
    );
  });

  it("does not enqueue indexing for videos already indexed or indexing", async () => {
    for (const status of ["indexed", "indexing"] as const) {
      const dependencies = deps();
      vi.mocked(dependencies.videos.createOrGetVideo).mockResolvedValueOnce(
        videoRecord({ status })
      );
      const app = createApp(dependencies);

      const response = await app.request("/api/videos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" })
      });

      expect(response.status).toBe(201);
      expect(dependencies.jobs.enqueueIndexingJob).not.toHaveBeenCalled();
    }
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

  it("returns a sanitized import error when video creation fails", async () => {
    const dependencies = deps();
    vi.mocked(dependencies.videos.createOrGetVideo).mockRejectedValueOnce(
      new Error("relation videos does not exist")
    );
    const app = createApp(dependencies);

    const response = await app.request("/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" })
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Import failed" });
  });

  it("returns a sanitized import error when enqueueing fails", async () => {
    const dependencies = deps();
    vi.mocked(dependencies.jobs.enqueueIndexingJob).mockRejectedValueOnce(
      new Error("duplicate key value violates unique constraint")
    );
    const app = createApp(dependencies);

    const response = await app.request("/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" })
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Import failed" });
  });

  it("returns a sanitized recent videos error when loading fails", async () => {
    const dependencies = deps();
    vi.mocked(dependencies.videos.listRecent).mockRejectedValueOnce(
      new Error("connection terminated")
    );
    const app = createApp(dependencies);

    const response = await app.request("/api/videos/recent");

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Could not load recent videos"
    });
  });

  it("returns timestamped search hits", async () => {
    const app = createApp(deps());
    const response = await app.request("/api/search?q=React%20cleanup");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0].timestampUrl).toContain("&t=12s");
  });

  it("returns a sanitized search error when embedding fails", async () => {
    const dependencies = deps();
    vi.mocked(dependencies.embedQuery).mockRejectedValueOnce(
      new Error("invalid API key")
    );
    const app = createApp(dependencies);

    const response = await app.request("/api/search?q=React%20cleanup");

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Search failed" });
  });

  it("returns a sanitized search error when segment search fails", async () => {
    const dependencies = deps();
    vi.mocked(dependencies.segments.search).mockRejectedValueOnce(
      new Error("operator does not exist")
    );
    const app = createApp(dependencies);

    const response = await app.request("/api/search?q=React%20cleanup");

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Search failed" });
  });
});

describe("loadConfig", () => {
  it("rejects unsupported embedding models for the 1536-dim vector schema", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/svs");
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-large");

    expect(() => loadConfig()).toThrow(
      "OPENAI_EMBEDDING_MODEL must be text-embedding-3-small for 1536-dim pgvector schema"
    );
  });
});

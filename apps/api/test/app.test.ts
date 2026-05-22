import { describe, expect, it, vi } from "vitest";
import type { SearchResult, VideoRecord } from "@svs/shared";
import { createApp, type ApiDependencies } from "../src/app";

function deps(): ApiDependencies {
  const video: VideoRecord = {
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
  };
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

import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchResponse, VideoRecord } from "@svs/shared";
import api from "../src/api";

function videoRecord(overrides: Partial<VideoRecord> = {}): VideoRecord {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    source: "youtube",
    sourceVideoId: "dQw4w9WgXcQ",
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    title: "React Hooks Deep Dive",
    channelName: "Example Channel",
    thumbnailUrl: null,
    durationSeconds: null,
    status: "indexed",
    failureReason: null,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    indexedAt: new Date(0).toISOString(),
    ...overrides
  };
}

function searchResponse(): SearchResponse {
  return {
    query: "cleanup effect",
    results: [
      {
        videoId: "00000000-0000-4000-8000-000000000001",
        source: "youtube",
        sourceVideoId: "dQw4w9WgXcQ",
        title: "React Hooks Deep Dive",
        channelName: null,
        thumbnailUrl: null,
        startSeconds: 12,
        endSeconds: 18,
        snippet: "cleanup runs before the effect runs again",
        score: 0.91,
        timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"
      }
    ]
  };
}

function jsonResponse(body: unknown, ok = true) {
  return {
    ok,
    json: vi.fn(async () => body)
  };
}

describe("web api client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns wrapped import, recent videos, and search responses", async () => {
    const imported = { video: videoRecord() };
    const recent = { videos: [videoRecord()] };
    const search = searchResponse();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(imported))
      .mockResolvedValueOnce(jsonResponse(recent))
      .mockResolvedValueOnce(jsonResponse(search));
    vi.stubGlobal("fetch", fetch);

    await expect(
      api.importVideo("https://youtu.be/dQw4w9WgXcQ")
    ).resolves.toEqual(imported);
    await expect(api.listRecentVideos()).resolves.toEqual(recent);
    await expect(api.search("cleanup effect")).resolves.toEqual(search);
  });

  it("throws backend error messages from non-ok responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "Nope" }, false))
    );

    await expect(api.listRecentVideos()).rejects.toThrow("Nope");
  });

  it("throws when an ok response is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: vi.fn(async () => {
          throw new SyntaxError("Unexpected token");
        })
      }))
    );

    await expect(api.listRecentVideos()).rejects.toThrow("Request failed");
  });

  it("encodes search queries", async () => {
    const fetch = vi.fn(async () => jsonResponse(searchResponse()));
    vi.stubGlobal("fetch", fetch);

    await api.search("cleanup effect/hooks");

    const firstCall = fetch.mock.calls.at(0) as [string] | undefined;
    expect(firstCall?.[0]).toBe("/api/search?q=cleanup+effect%2Fhooks");
  });

  it("propagates fetch rejections", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Network down");
      })
    );

    await expect(api.listRecentVideos()).rejects.toThrow("Network down");
  });
});

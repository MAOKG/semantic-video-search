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

  it("preserves the source platform in search results", () => {
    expect(
      searchResponseSchema.parse({
        query: "chorus",
        results: [
          {
            videoId: "5de43722-8c72-46a8-bc9e-7eeb0490269f",
            source: "youtube",
            sourceVideoId: "dQw4w9WgXcQ",
            title: "Demo video",
            channelName: null,
            thumbnailUrl: null,
            startSeconds: 42,
            endSeconds: 54,
            snippet: "Never gonna give you up",
            score: 0.94,
            timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s"
          }
        ]
      })
    ).toEqual({
      query: "chorus",
      results: [
        {
          videoId: "5de43722-8c72-46a8-bc9e-7eeb0490269f",
          source: "youtube",
          sourceVideoId: "dQw4w9WgXcQ",
          title: "Demo video",
          channelName: null,
          thumbnailUrl: null,
          startSeconds: 42,
          endSeconds: 54,
          snippet: "Never gonna give you up",
          score: 0.94,
          timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s"
        }
      ]
    });
  });
});

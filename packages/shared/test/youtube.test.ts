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

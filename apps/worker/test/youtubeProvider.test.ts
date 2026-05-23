import { describe, expect, it } from "vitest";
import { mapTranscriptItemsToCues } from "../src/youtubeProvider";

describe("mapTranscriptItemsToCues", () => {
  it("normalizes millisecond-style transcript timing", () => {
    expect(mapTranscriptItemsToCues([{ text: "hello", offset: 12000, duration: 4000 }])).toEqual([
      { text: "hello", startSeconds: 12, durationSeconds: 4 }
    ]);
  });

  it("preserves classic seconds-style transcript timing", () => {
    expect(mapTranscriptItemsToCues([{ text: "hello", offset: 1200.5, duration: 4.25 }])).toEqual([
      { text: "hello", startSeconds: 1200.5, durationSeconds: 4.25 }
    ]);
  });
});

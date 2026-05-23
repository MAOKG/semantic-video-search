import { describe, expect, it } from "vitest";
import { detectTranscriptTimingUnit, mapTranscriptItemsToCues } from "../src/youtubeProvider";

describe("detectTranscriptTimingUnit", () => {
  it("detects srv3 millisecond timing", () => {
    expect(detectTranscriptTimingUnit('<timedtext><body><p t="12000" d="4000">hello</p></body></timedtext>')).toBe(
      "milliseconds"
    );
  });

  it("detects classic seconds timing", () => {
    expect(detectTranscriptTimingUnit('<transcript><text start="1200.5" dur="4.25">hello</text></transcript>')).toBe(
      "seconds"
    );
  });
});

describe("mapTranscriptItemsToCues", () => {
  it("normalizes explicit millisecond transcript timing", () => {
    expect(mapTranscriptItemsToCues([{ text: "hello", offset: 12000, duration: 4000 }], "milliseconds")).toEqual([
      { text: "hello", startSeconds: 12, durationSeconds: 4 }
    ]);
  });

  it("preserves explicit classic seconds transcript timing", () => {
    expect(mapTranscriptItemsToCues([{ text: "hello", offset: 1200.5, duration: 4.25 }], "seconds")).toEqual([
      { text: "hello", startSeconds: 1200.5, durationSeconds: 4.25 }
    ]);
  });

  it("preserves long classic seconds transcript timing when unit is explicit", () => {
    expect(mapTranscriptItemsToCues([{ text: "hello", offset: 1200.5, duration: 90 }], "seconds")).toEqual([
      { text: "hello", startSeconds: 1200.5, durationSeconds: 90 }
    ]);
  });
});

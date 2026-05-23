import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, segmentCaptions, type CaptionCue } from "../src/segmenter";

describe("segmentCaptions", () => {
  it("exports the default segment options", () => {
    expect(DEFAULT_OPTIONS).toEqual({ maxDurationSeconds: 60, maxChars: 700 });
  });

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
      { startSeconds: 0, endSeconds: 20, text: "first" },
      { startSeconds: 20, endSeconds: 40, text: "second" },
      { startSeconds: 40, endSeconds: 60, text: "third" }
    ]);
  });

  it("splits before appending a cue that would exceed the duration limit", () => {
    const cues: CaptionCue[] = [
      { text: "almost full", startSeconds: 0, durationSeconds: 34 },
      { text: "overflow", startSeconds: 34, durationSeconds: 2 }
    ];

    expect(segmentCaptions(cues, { maxDurationSeconds: 35, maxChars: 200 })).toEqual([
      { startSeconds: 0, endSeconds: 34, text: "almost full" },
      { startSeconds: 34, endSeconds: 36, text: "overflow" }
    ]);
  });
});

import { describe, expect, it, vi } from "vitest";
import { createJobProcessor, type WorkerDependencies } from "../src/processor";

const embedding = Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0));

function createDependencies(overrides: Partial<WorkerDependencies> = {}): WorkerDependencies {
  const dependencies: WorkerDependencies = {
    jobs: {
      claimNextJob: vi.fn(async () => ({
        id: "job-1",
        videoId: "video-1",
        status: "running" as const,
        attempts: 1,
        lockedAt: new Date("2026-05-23T12:00:00.000Z"),
        lastError: null,
        createdAt: new Date("2026-05-23T11:00:00.000Z"),
        updatedAt: new Date("2026-05-23T12:00:00.000Z"),
        finishedAt: null
      })),
      completeJob: vi.fn(async () => undefined),
      recordFailedAttempt: vi.fn(async () => true),
      failJob: vi.fn(async () => undefined)
    },
    videos: {
      getVideoForJob: vi.fn(async () => ({
        id: "video-1",
        source: "youtube" as const,
        sourceVideoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        title: null,
        channelName: null,
        thumbnailUrl: null,
        durationSeconds: null,
        status: "pending" as const,
        failureReason: null,
        createdAt: "2026-05-23T11:00:00.000Z",
        updatedAt: "2026-05-23T11:00:00.000Z",
        indexedAt: null
      })),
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
    embedTexts: vi.fn(async () => [embedding]),
    lockTimeoutSeconds: 600,
    maxAttempts: 3
  };

  return { ...dependencies, ...overrides };
}

describe("createJobProcessor", () => {
  it("indexes captions and completes the job", async () => {
    const dependencies = createDependencies();
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.jobs.claimNextJob).toHaveBeenCalledWith({ lockTimeoutSeconds: 600, maxAttempts: 3 });
    expect(dependencies.videos.markIndexing).toHaveBeenCalledWith("video-1");
    expect(dependencies.youtube.fetchMetadata).toHaveBeenCalledWith("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(dependencies.videos.updateMetadata).toHaveBeenCalledWith("video-1", {
      title: "React Hooks Deep Dive",
      channelName: "Example Channel",
      thumbnailUrl: "https://i.ytimg.com/example.jpg",
      durationSeconds: null
    });
    expect(dependencies.youtube.fetchCaptions).toHaveBeenCalledWith("dQw4w9WgXcQ");
    expect(dependencies.embedTexts).toHaveBeenCalledWith(["cleanup runs before effects rerun"]);
    expect(dependencies.segments.replaceSegments).toHaveBeenCalledWith("video-1", [
      {
        startSeconds: 12,
        endSeconds: 16,
        text: "cleanup runs before effects rerun",
        language: "en",
        embedding
      }
    ]);
    expect(dependencies.videos.markIndexed).toHaveBeenCalledWith("video-1");
    expect(dependencies.jobs.completeJob).toHaveBeenCalledWith("job-1");
    expect(dependencies.jobs.failJob).not.toHaveBeenCalled();
    expect(dependencies.videos.markFailed).not.toHaveBeenCalled();
  });

  it("marks the job and video failed when captions are missing", async () => {
    const dependencies = createDependencies({
      youtube: {
        fetchMetadata: vi.fn(async () => ({ title: null, channelName: null, thumbnailUrl: null, durationSeconds: null })),
        fetchCaptions: vi.fn(async () => ({ language: null, cues: [] }))
      }
    });
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.videos.markFailed).toHaveBeenCalledWith("video-1", "No usable captions found");
    expect(dependencies.jobs.recordFailedAttempt).toHaveBeenCalledWith("job-1", "No usable captions found", 3);
    expect(dependencies.segments.replaceSegments).not.toHaveBeenCalled();
    expect(dependencies.jobs.completeJob).not.toHaveBeenCalled();
  });

  it("records a retryable failure without marking the video failed", async () => {
    const dependencies = createDependencies({
      jobs: {
        claimNextJob: vi.fn(async () => ({
          id: "job-1",
          videoId: "video-1",
          status: "running" as const,
          attempts: 1,
          lockedAt: new Date("2026-05-23T12:00:00.000Z"),
          lastError: null,
          createdAt: new Date("2026-05-23T11:00:00.000Z"),
          updatedAt: new Date("2026-05-23T12:00:00.000Z"),
          finishedAt: null
        })),
        completeJob: vi.fn(async () => undefined),
        recordFailedAttempt: vi.fn(async () => false),
        failJob: vi.fn(async () => undefined)
      },
      youtube: {
        fetchMetadata: vi.fn(async () => {
          throw new Error("YouTube temporarily unavailable");
        }),
        fetchCaptions: vi.fn(async () => ({ language: null, cues: [] }))
      }
    });
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.jobs.recordFailedAttempt).toHaveBeenCalledWith("job-1", "YouTube temporarily unavailable", 3);
    expect(dependencies.videos.markFailed).not.toHaveBeenCalled();
    expect(dependencies.jobs.completeJob).not.toHaveBeenCalled();
  });

  it("marks the video failed when a handled failure exhausts attempts", async () => {
    const dependencies = createDependencies({
      jobs: {
        claimNextJob: vi.fn(async () => ({
          id: "job-1",
          videoId: "video-1",
          status: "running" as const,
          attempts: 3,
          lockedAt: new Date("2026-05-23T12:00:00.000Z"),
          lastError: null,
          createdAt: new Date("2026-05-23T11:00:00.000Z"),
          updatedAt: new Date("2026-05-23T12:00:00.000Z"),
          finishedAt: null
        })),
        completeJob: vi.fn(async () => undefined),
        recordFailedAttempt: vi.fn(async () => true),
        failJob: vi.fn(async () => undefined)
      },
      youtube: {
        fetchMetadata: vi.fn(async () => {
          throw new Error("OpenAI rate limit");
        }),
        fetchCaptions: vi.fn(async () => ({ language: null, cues: [] }))
      }
    });
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.jobs.recordFailedAttempt).toHaveBeenCalledWith("job-1", "OpenAI rate limit", 3);
    expect(dependencies.videos.markFailed).toHaveBeenCalledWith("video-1", "OpenAI rate limit");
    expect(dependencies.jobs.completeJob).not.toHaveBeenCalled();
  });

  it("returns false when there is no job and does not call downstream dependencies", async () => {
    const dependencies = createDependencies({
      jobs: {
        claimNextJob: vi.fn(async () => null),
        completeJob: vi.fn(async () => undefined),
        recordFailedAttempt: vi.fn(async () => false),
        failJob: vi.fn(async () => undefined)
      }
    });
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(false);
    expect(dependencies.videos.getVideoForJob).not.toHaveBeenCalled();
    expect(dependencies.youtube.fetchMetadata).not.toHaveBeenCalled();
    expect(dependencies.youtube.fetchCaptions).not.toHaveBeenCalled();
    expect(dependencies.embedTexts).not.toHaveBeenCalled();
    expect(dependencies.segments.replaceSegments).not.toHaveBeenCalled();
    expect(dependencies.jobs.completeJob).not.toHaveBeenCalled();
    expect(dependencies.jobs.failJob).not.toHaveBeenCalled();
    expect(dependencies.jobs.recordFailedAttempt).not.toHaveBeenCalled();
  });

  it("marks failed instead of writing segments when embedding count does not match segment count", async () => {
    const dependencies = createDependencies({
      embedTexts: vi.fn(async () => [])
    });
    const processor = createJobProcessor(dependencies);

    const processed = await processor.processNext();

    expect(processed).toBe(true);
    expect(dependencies.segments.replaceSegments).not.toHaveBeenCalled();
    expect(dependencies.videos.markFailed).toHaveBeenCalledWith("video-1", "Embedding count did not match segment count");
    expect(dependencies.jobs.recordFailedAttempt).toHaveBeenCalledWith(
      "job-1",
      "Embedding count did not match segment count",
      3
    );
    expect(dependencies.jobs.completeJob).not.toHaveBeenCalled();
  });
});

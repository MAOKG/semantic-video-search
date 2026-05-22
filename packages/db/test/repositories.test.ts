import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "../src/client";
import { claimNextJob, enqueueIndexingJob } from "../src/repositories/jobs";
import { replaceSegments, search } from "../src/repositories/transcriptSegments";
import { createOrGetVideo } from "../src/repositories/videos";

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const db = hasDatabase ? getDb() : undefined;

function randomVideoId() {
  return randomUUID().replaceAll("-", "").slice(0, 11);
}

function fakeEmbedding(seed = 0) {
  return Array.from({ length: 1536 }, (_, index) => (index === seed ? 1 : 0));
}

describeDb("database repositories", () => {
  beforeEach(async () => {
    await db!.query("DELETE FROM indexing_jobs");
    await db!.query("DELETE FROM transcript_segments");
    await db!.query("DELETE FROM videos");
  });

  afterAll(async () => {
    await closeDb();
  });

  it("createOrGetVideo deduplicates by source and sourceVideoId", async () => {
    const sourceVideoId = randomVideoId();
    const first = await createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });
    const second = await createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    expect(second.id).toBe(first.id);
    expect(second.source).toBe("youtube");
    expect(second.sourceVideoId).toBe(sourceVideoId);
  });

  it("enqueueIndexingJob and claimNextJob claim the oldest pending job", async () => {
    const olderSourceVideoId = randomVideoId();
    const newerSourceVideoId = randomVideoId();
    const olderVideo = await createOrGetVideo({
      source: "youtube",
      sourceVideoId: olderSourceVideoId,
      url: `https://www.youtube.com/watch?v=${olderSourceVideoId}`
    });
    const newerVideo = await createOrGetVideo({
      source: "youtube",
      sourceVideoId: newerSourceVideoId,
      url: `https://www.youtube.com/watch?v=${newerSourceVideoId}`
    });

    await enqueueIndexingJob(olderVideo.id);
    await enqueueIndexingJob(newerVideo.id);

    const claimed = await claimNextJob({ lockTimeoutSeconds: 60, maxAttempts: 3 });

    expect(claimed?.videoId).toBe(olderVideo.id);
    expect(claimed?.status).toBe("running");
    expect(claimed?.attempts).toBe(1);
    expect(claimed?.lockedAt).toBeInstanceOf(Date);
  });

  it("replaceSegments and search return youtube result metadata with a snippet", async () => {
    const sourceVideoId = randomVideoId();
    const video = await createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    await replaceSegments(video.id, [
      {
        startSeconds: 12.4,
        endSeconds: 18.2,
        text: "A useful transcript snippet about embeddings",
        language: "en",
        embedding: fakeEmbedding()
      }
    ]);

    const results = await search(fakeEmbedding(), 1);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      videoId: video.id,
      source: "youtube",
      sourceVideoId,
      title: "Untitled video",
      snippet: "A useful transcript snippet about embeddings",
      startSeconds: 12.4,
      endSeconds: 18.2
    });
    expect(results[0]?.timestampUrl).toBe(`https://www.youtube.com/watch?v=${sourceVideoId}&t=12s`);
  });
});

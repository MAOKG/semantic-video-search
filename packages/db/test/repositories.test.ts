import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../src/client";
import { createJobRepository } from "../src/repositories/jobs";
import { createTranscriptSegmentRepository } from "../src/repositories/transcriptSegments";
import { createVideoRepository } from "../src/repositories/videos";

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const db = hasDatabase ? createDb() : undefined;
const videos = db ? createVideoRepository(db) : undefined;
const jobs = db ? createJobRepository(db) : undefined;
const segments = db ? createTranscriptSegmentRepository(db) : undefined;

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
    await db?.end();
  });

  it("createOrGetVideo deduplicates by source and sourceVideoId", async () => {
    const sourceVideoId = randomVideoId();
    const first = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });
    const second = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });
    const jobVideo = await videos!.getVideoForJob(first.id);

    expect(second.id).toBe(first.id);
    expect(second.source).toBe("youtube");
    expect(second.sourceVideoId).toBe(sourceVideoId);
    expect(jobVideo?.id).toBe(first.id);
  });

  it("enqueueIndexingJob and claimNextJob claim the oldest pending job", async () => {
    const olderSourceVideoId = randomVideoId();
    const newerSourceVideoId = randomVideoId();
    const olderVideo = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId: olderSourceVideoId,
      url: `https://www.youtube.com/watch?v=${olderSourceVideoId}`
    });
    const newerVideo = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId: newerSourceVideoId,
      url: `https://www.youtube.com/watch?v=${newerSourceVideoId}`
    });

    await jobs!.enqueueIndexingJob(olderVideo.id);
    await jobs!.enqueueIndexingJob(newerVideo.id);

    const claimed = await jobs!.claimNextJob({ lockTimeoutSeconds: 60, maxAttempts: 3 });

    expect(claimed?.videoId).toBe(olderVideo.id);
    expect(claimed?.status).toBe("running");
    expect(claimed?.attempts).toBe(1);
    expect(claimed?.lockedAt).toBeInstanceOf(Date);
  });

  it("recordFailedAttempt requeues until max attempts are exhausted", async () => {
    const sourceVideoId = randomVideoId();
    const video = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    await jobs!.enqueueIndexingJob(video.id);
    const firstClaim = await jobs!.claimNextJob({ lockTimeoutSeconds: 60, maxAttempts: 3 });
    const firstTerminal = await jobs!.recordFailedAttempt(firstClaim!.id, "temporary outage", 3);
    const firstFailureRows = await db!.query<{
      status: string;
      locked_at: Date | null;
      last_error: string | null;
      finished_at: Date | null;
    }>("SELECT status, locked_at, last_error, finished_at FROM indexing_jobs WHERE id = $1", [firstClaim!.id]);
    const retryClaim = await jobs!.claimNextJob({ lockTimeoutSeconds: 60, maxAttempts: 3 });
    const secondTerminal = await jobs!.recordFailedAttempt(retryClaim!.id, "still down", 2);
    const terminalFailureRows = await db!.query<{
      status: string;
      locked_at: Date | null;
      last_error: string | null;
      finished_at: Date | null;
    }>("SELECT status, locked_at, last_error, finished_at FROM indexing_jobs WHERE id = $1", [retryClaim!.id]);
    const exhaustedClaim = await jobs!.claimNextJob({ lockTimeoutSeconds: 60, maxAttempts: 3 });

    expect(firstTerminal).toBe(false);
    expect(firstFailureRows.rows[0]).toMatchObject({
      status: "pending",
      locked_at: null,
      last_error: "temporary outage",
      finished_at: null
    });
    expect(retryClaim).toMatchObject({
      id: firstClaim!.id,
      status: "running",
      attempts: 2,
      lastError: null
    });
    expect(secondTerminal).toBe(true);
    expect(terminalFailureRows.rows[0]).toMatchObject({
      status: "failed",
      locked_at: null,
      last_error: "still down"
    });
    expect(terminalFailureRows.rows[0]?.finished_at).toBeInstanceOf(Date);
    expect(exhaustedClaim).toBeNull();
  });

  it("replaceSegments and search return youtube result metadata with a snippet", async () => {
    const sourceVideoId = randomVideoId();
    const video = await videos!.createOrGetVideo({
      source: "youtube",
      sourceVideoId,
      url: `https://www.youtube.com/watch?v=${sourceVideoId}`
    });

    await segments!.replaceSegments(video.id, [
      {
        startSeconds: 12.4,
        endSeconds: 18.2,
        text: "A useful transcript snippet about embeddings",
        language: "en",
        embedding: fakeEmbedding()
      }
    ]);

    expect(await segments!.search(fakeEmbedding(), 1)).toHaveLength(0);

    await videos!.markIndexed(video.id);
    const results = await segments!.search(fakeEmbedding(), 1);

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

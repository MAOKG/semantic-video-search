import type { Db } from "../client";
import { mapJob } from "../rows";
import type { JobRow } from "../types";

export type IndexingJobRecord = ReturnType<typeof mapJob>;

export type JobRepository = ReturnType<typeof createJobRepository>;

export function createJobRepository(db: Db) {
  return {
    enqueueIndexingJob(videoId: string): Promise<void> {
      return enqueueIndexingJob(db, videoId);
    },
    claimNextJob(input: { lockTimeoutSeconds: number; maxAttempts: number }): Promise<IndexingJobRecord | null> {
      return claimNextJob(db, input);
    },
    completeJob(jobId: string): Promise<void> {
      return completeJob(db, jobId);
    },
    recordFailedAttempt(jobId: string, message: string, maxAttempts: number): Promise<boolean> {
      return recordFailedAttempt(db, jobId, message, maxAttempts);
    },
    failJob(jobId: string, message: string): Promise<void> {
      return failJob(db, jobId, message);
    }
  };
}

async function enqueueIndexingJob(db: Db, videoId: string): Promise<void> {
  await db.query(
    `
      INSERT INTO indexing_jobs (video_id, status)
      SELECT $1, 'pending'
      WHERE NOT EXISTS (
        SELECT 1
        FROM indexing_jobs
        WHERE video_id = $1
          AND status IN ('pending', 'running')
      )
    `,
    [videoId]
  );
}

async function claimNextJob(
  db: Db,
  input: {
  lockTimeoutSeconds: number;
  maxAttempts: number;
  }
): Promise<IndexingJobRecord | null> {
  const result = await db.query<JobRow>(
    `
      WITH next_job AS (
        SELECT id
        FROM indexing_jobs
        WHERE attempts < $2
          AND (
            status = 'pending'
            OR (
              status = 'running'
              AND locked_at < now() - ($1::text || ' seconds')::interval
            )
          )
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE indexing_jobs
      SET status = 'running',
          attempts = attempts + 1,
          locked_at = now(),
          last_error = NULL,
          updated_at = now()
      FROM next_job
      WHERE indexing_jobs.id = next_job.id
      RETURNING indexing_jobs.*
    `,
    [input.lockTimeoutSeconds, input.maxAttempts]
  );

  return result.rows[0] ? mapJob(result.rows[0]) : null;
}

async function completeJob(db: Db, jobId: string): Promise<void> {
  await db.query(
    `
      UPDATE indexing_jobs
      SET status = 'succeeded',
          locked_at = NULL,
          updated_at = now(),
          finished_at = now()
      WHERE id = $1
    `,
    [jobId]
  );
}

async function recordFailedAttempt(
  db: Db,
  jobId: string,
  message: string,
  maxAttempts: number
): Promise<boolean> {
  const result = await db.query<{ terminal: boolean }>(
    `
      UPDATE indexing_jobs
      SET status = CASE WHEN attempts >= $3 THEN 'failed' ELSE 'pending' END,
          locked_at = NULL,
          last_error = $2,
          updated_at = now(),
          finished_at = CASE WHEN attempts >= $3 THEN now() ELSE NULL END
      WHERE id = $1
      RETURNING status = 'failed' AS terminal
    `,
    [jobId, message, maxAttempts]
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error(`Indexing job ${jobId} not found`);
  }
  return row.terminal;
}

async function failJob(db: Db, jobId: string, message: string): Promise<void> {
  await db.query(
    `
      UPDATE indexing_jobs
      SET status = 'failed',
          locked_at = NULL,
          last_error = $2,
          updated_at = now(),
          finished_at = now()
      WHERE id = $1
    `,
    [jobId, message]
  );
}

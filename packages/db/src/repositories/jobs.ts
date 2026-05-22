import { getDb } from "../client";
import { mapJob } from "../rows";
import type { JobRow } from "../types";

export type IndexingJobRecord = ReturnType<typeof mapJob>;

export async function enqueueIndexingJob(videoId: string): Promise<void> {
  await getDb().query(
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

export async function claimNextJob(input: {
  lockTimeoutSeconds: number;
  maxAttempts: number;
}): Promise<IndexingJobRecord | null> {
  const result = await getDb().query<JobRow>(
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

export async function completeJob(jobId: string): Promise<void> {
  await getDb().query(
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

export async function failJob(jobId: string, message: string): Promise<void> {
  await getDb().query(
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

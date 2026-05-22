import type { VideoRecord } from "@svs/shared";
import { getDb } from "../client";
import { mapVideo } from "../rows";
import type { VideoRow } from "../types";

export async function createOrGetVideo(input: {
  source: "youtube";
  sourceVideoId: string;
  url: string;
}): Promise<VideoRecord> {
  const result = await getDb().query<VideoRow>(
    `
      INSERT INTO videos (source, source_video_id, url, status)
      VALUES ($1, $2, $3, 'pending')
      ON CONFLICT (source, source_video_id)
      DO UPDATE SET updated_at = now()
      RETURNING *
    `,
    [input.source, input.sourceVideoId, input.url]
  );

  return mapVideo(result.rows[0]!);
}

export async function listRecent(limit: number): Promise<VideoRecord[]> {
  const result = await getDb().query<VideoRow>(
    `
      SELECT *
      FROM videos
      ORDER BY created_at DESC
      LIMIT $1
    `,
    [limit]
  );

  return result.rows.map(mapVideo);
}

export async function markIndexing(videoId: string): Promise<void> {
  await getDb().query(
    `
      UPDATE videos
      SET status = 'indexing',
          failure_reason = NULL,
          updated_at = now()
      WHERE id = $1
    `,
    [videoId]
  );
}

export async function updateMetadata(
  videoId: string,
  metadata: {
    title: string | null;
    channelName: string | null;
    thumbnailUrl: string | null;
    durationSeconds: number | null;
  }
): Promise<void> {
  await getDb().query(
    `
      UPDATE videos
      SET title = $2,
          channel_name = $3,
          thumbnail_url = $4,
          duration_seconds = $5,
          updated_at = now()
      WHERE id = $1
    `,
    [videoId, metadata.title, metadata.channelName, metadata.thumbnailUrl, metadata.durationSeconds]
  );
}

export async function markIndexed(videoId: string): Promise<void> {
  await getDb().query(
    `
      UPDATE videos
      SET status = 'indexed',
          failure_reason = NULL,
          indexed_at = now(),
          updated_at = now()
      WHERE id = $1
    `,
    [videoId]
  );
}

export async function markFailed(videoId: string, reason: string): Promise<void> {
  await getDb().query(
    `
      UPDATE videos
      SET status = 'failed',
          failure_reason = $2,
          updated_at = now()
      WHERE id = $1
    `,
    [videoId, reason]
  );
}

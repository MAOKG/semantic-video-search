import type { VideoRecord } from "@svs/shared";
import type { Db } from "../client";
import { mapVideo } from "../rows";
import type { VideoRow } from "../types";

export type CreateVideoInput = {
  source: "youtube";
  sourceVideoId: string;
  url: string;
};

export type VideoMetadataInput = {
  title: string | null;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
};

export type VideoRepository = ReturnType<typeof createVideoRepository>;

export function createVideoRepository(db: Db) {
  return {
    createOrGetVideo(input: CreateVideoInput): Promise<VideoRecord> {
      return createOrGetVideo(db, input);
    },
    listRecent(limit: number): Promise<VideoRecord[]> {
      return listRecent(db, limit);
    },
    markIndexing(videoId: string): Promise<void> {
      return markIndexing(db, videoId);
    },
    updateMetadata(
      videoId: string,
      metadata: VideoMetadataInput
    ): Promise<void> {
      return updateMetadata(db, videoId, metadata);
    },
    markIndexed(videoId: string): Promise<void> {
      return markIndexed(db, videoId);
    },
    markFailed(videoId: string, reason: string): Promise<void> {
      return markFailed(db, videoId, reason);
    },
    getVideoForJob(videoId: string): Promise<VideoRecord | null> {
      return getVideoForJob(db, videoId);
    }
  };
}

async function createOrGetVideo(
  db: Db,
  input: CreateVideoInput
): Promise<VideoRecord> {
  const result = await db.query<VideoRow>(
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

async function listRecent(db: Db, limit: number): Promise<VideoRecord[]> {
  const result = await db.query<VideoRow>(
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

async function markIndexing(db: Db, videoId: string): Promise<void> {
  await db.query(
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

async function updateMetadata(
  db: Db,
  videoId: string,
  metadata: VideoMetadataInput
): Promise<void> {
  await db.query(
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

async function markIndexed(db: Db, videoId: string): Promise<void> {
  await db.query(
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

async function markFailed(db: Db, videoId: string, reason: string): Promise<void> {
  await db.query(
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

async function getVideoForJob(db: Db, videoId: string): Promise<VideoRecord | null> {
  const result = await db.query<VideoRow>(
    `
      SELECT *
      FROM videos
      WHERE id = $1
    `,
    [videoId]
  );

  return result.rows[0] ? mapVideo(result.rows[0]) : null;
}

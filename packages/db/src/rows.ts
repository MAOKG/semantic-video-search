import type { VideoRecord } from "@svs/shared";
import type { JobRow, VideoRow } from "./types";

export function mapVideo(row: VideoRow): VideoRecord {
  return {
    id: row.id,
    source: row.source,
    sourceVideoId: row.source_video_id,
    url: row.url,
    title: row.title,
    channelName: row.channel_name,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_seconds,
    status: row.status,
    failureReason: row.failure_reason,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    indexedAt: row.indexed_at?.toISOString() ?? null
  };
}

export function mapJob(row: JobRow) {
  return {
    id: row.id,
    videoId: row.video_id,
    status: row.status,
    attempts: row.attempts,
    lockedAt: row.locked_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at
  };
}

export function vectorLiteral(values: number[]): string {
  return `[${values.join(",")}]`;
}

import type { SearchResult } from "@svs/shared";
import { buildYouTubeTimestampUrl } from "@svs/shared";
import type { Db } from "../client";
import { vectorLiteral } from "../rows";
import type { SearchRow } from "../types";

export type TranscriptSegmentInput = {
  startSeconds: number;
  endSeconds: number;
  text: string;
  language: string | null;
  embedding: number[];
};

export type TranscriptSegmentRepository = ReturnType<typeof createTranscriptSegmentRepository>;

export function createTranscriptSegmentRepository(db: Db) {
  return {
    replaceSegments(videoId: string, segments: TranscriptSegmentInput[]): Promise<void> {
      return replaceSegments(db, videoId, segments);
    },
    search(queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
      return search(db, queryEmbedding, limit);
    }
  };
}

async function replaceSegments(db: Db, videoId: string, segments: TranscriptSegmentInput[]): Promise<void> {
  const client = await db.connect();

  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM transcript_segments WHERE video_id = $1", [videoId]);

    for (const segment of segments) {
      await client.query(
        `
          INSERT INTO transcript_segments (
            video_id,
            start_seconds,
            end_seconds,
            text,
            language,
            embedding
          )
          VALUES ($1, $2, $3, $4, $5, $6::vector)
        `,
        [
          videoId,
          segment.startSeconds,
          segment.endSeconds,
          segment.text,
          segment.language,
          vectorLiteral(segment.embedding)
        ]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function search(db: Db, queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
  const result = await db.query<SearchRow>(
    `
      SELECT
        v.id AS video_id,
        v.source,
        v.source_video_id,
        v.title,
        v.channel_name,
        v.thumbnail_url,
        ts.start_seconds,
        ts.end_seconds,
        ts.text,
        (ts.embedding <=> $1::vector)::float8 AS distance
      FROM transcript_segments ts
      INNER JOIN videos v ON v.id = ts.video_id
      WHERE v.status = 'indexed'
      ORDER BY ts.embedding <=> $1::vector
      LIMIT $2
    `,
    [vectorLiteral(queryEmbedding), limit]
  );

  return result.rows.map((row) => ({
    videoId: row.video_id,
    source: row.source,
    sourceVideoId: row.source_video_id,
    title: row.title ?? "Untitled video",
    channelName: row.channel_name,
    thumbnailUrl: row.thumbnail_url,
    startSeconds: row.start_seconds,
    endSeconds: row.end_seconds,
    snippet: row.text,
    score: 1 - row.distance,
    timestampUrl: buildYouTubeTimestampUrl(row.source_video_id, row.start_seconds)
  }));
}

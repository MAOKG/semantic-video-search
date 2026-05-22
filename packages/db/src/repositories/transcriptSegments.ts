import type { SearchResult } from "@svs/shared";
import { buildYouTubeTimestampUrl } from "@svs/shared";
import { getDb } from "../client";
import { vectorLiteral } from "../rows";
import type { SearchRow } from "../types";

export type TranscriptSegmentInput = {
  startSeconds: number;
  endSeconds: number;
  text: string;
  language: string | null;
  embedding: number[];
};

export async function replaceSegments(videoId: string, segments: TranscriptSegmentInput[]): Promise<void> {
  const client = await getDb().connect();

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

export async function search(queryEmbedding: number[], limit: number): Promise<SearchResult[]> {
  const result = await getDb().query<SearchRow>(
    `
      SELECT
        videos.id AS video_id,
        videos.source,
        videos.source_video_id,
        videos.title,
        videos.channel_name,
        videos.thumbnail_url,
        transcript_segments.start_seconds,
        transcript_segments.end_seconds,
        transcript_segments.text,
        (transcript_segments.embedding <=> $1::vector)::float8 AS distance
      FROM transcript_segments
      INNER JOIN videos ON videos.id = transcript_segments.video_id
      ORDER BY transcript_segments.embedding <=> $1::vector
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

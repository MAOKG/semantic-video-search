import type { IndexingJobStatus, SourcePlatform, VideoStatus } from "@svs/shared";

export type VideoRow = {
  id: string;
  source: SourcePlatform;
  source_video_id: string;
  url: string;
  title: string | null;
  channel_name: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  status: VideoStatus;
  failure_reason: string | null;
  created_at: Date;
  updated_at: Date;
  indexed_at: Date | null;
};

export type JobRow = {
  id: string;
  video_id: string;
  status: IndexingJobStatus;
  attempts: number;
  locked_at: Date | null;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
  finished_at: Date | null;
};

export type SearchRow = {
  video_id: string;
  source: SourcePlatform;
  source_video_id: string;
  title: string | null;
  channel_name: string | null;
  thumbnail_url: string | null;
  start_seconds: number;
  end_seconds: number;
  text: string;
  distance: number;
};

import type {
  IndexingJobRecord,
  TranscriptSegmentInput,
  VideoMetadataInput
} from "@svs/db";
import type { VideoRecord } from "@svs/shared";
import type { EmbedTexts } from "./embedding";
import { segmentCaptions } from "./segmenter";
import type { YouTubeProvider } from "./youtubeProvider";

export type WorkerDependencies = {
  jobs: {
    claimNextJob(input: { lockTimeoutSeconds: number; maxAttempts: number }): Promise<IndexingJobRecord | null>;
    completeJob(jobId: string): Promise<void>;
    recordFailedAttempt(jobId: string, message: string, maxAttempts: number): Promise<boolean>;
    failJob(jobId: string, message: string): Promise<void>;
  };
  videos: {
    getVideoForJob(videoId: string): Promise<VideoRecord | null>;
    markIndexing(videoId: string): Promise<void>;
    updateMetadata(videoId: string, metadata: VideoMetadataInput): Promise<void>;
    markIndexed(videoId: string): Promise<void>;
    markFailed(videoId: string, reason: string): Promise<void>;
  };
  segments: {
    replaceSegments(videoId: string, segments: TranscriptSegmentInput[]): Promise<void>;
  };
  youtube: YouTubeProvider;
  embedTexts: EmbedTexts;
  lockTimeoutSeconds: number;
  maxAttempts: number;
};

export type JobProcessor = {
  processNext(): Promise<boolean>;
};

function readableErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }
  return "Worker job failed";
}

export function createJobProcessor(dependencies: WorkerDependencies): JobProcessor {
  return {
    async processNext() {
      const job = await dependencies.jobs.claimNextJob({
        lockTimeoutSeconds: dependencies.lockTimeoutSeconds,
        maxAttempts: dependencies.maxAttempts
      });

      if (!job) return false;

      let videoId = job.videoId;

      try {
        const video = await dependencies.videos.getVideoForJob(job.videoId);
        if (!video) {
          throw new Error(`Video ${job.videoId} not found`);
        }

        videoId = video.id;
        await dependencies.videos.markIndexing(video.id);

        const metadata = await dependencies.youtube.fetchMetadata(video.url);
        await dependencies.videos.updateMetadata(video.id, metadata);

        const captions = await dependencies.youtube.fetchCaptions(video.sourceVideoId);
        const drafts = segmentCaptions(captions.cues);
        if (drafts.length === 0) {
          throw new Error("No usable captions found");
        }

        const embeddings = await dependencies.embedTexts(drafts.map((segment) => segment.text));
        if (embeddings.length !== drafts.length) {
          throw new Error("Embedding count did not match segment count");
        }

        const transcriptSegments = drafts.map((segment, index) => ({
          startSeconds: segment.startSeconds,
          endSeconds: segment.endSeconds,
          text: segment.text,
          language: captions.language,
          embedding: embeddings[index]!
        }));

        await dependencies.segments.replaceSegments(video.id, transcriptSegments);
        await dependencies.videos.markIndexed(video.id);
        await dependencies.jobs.completeJob(job.id);
      } catch (error) {
        const message = readableErrorMessage(error);
        const terminal = await dependencies.jobs.recordFailedAttempt(job.id, message, dependencies.maxAttempts);
        if (terminal) {
          await dependencies.videos.markFailed(videoId, message);
        }
      }

      return true;
    }
  };
}

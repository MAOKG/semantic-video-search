import { z } from "zod";

export const sourcePlatformSchema = z.enum(["youtube"]);
export type SourcePlatform = z.infer<typeof sourcePlatformSchema>;

export const videoStatusSchema = z.enum(["pending", "indexing", "indexed", "failed"]);
export type VideoStatus = z.infer<typeof videoStatusSchema>;

export const indexingJobStatusSchema = z.enum(["pending", "running", "succeeded", "failed"]);
export type IndexingJobStatus = z.infer<typeof indexingJobStatusSchema>;

export const importVideoRequestSchema = z.object({
  url: z.string().trim().min(1)
});
export type ImportVideoRequest = z.infer<typeof importVideoRequestSchema>;

export const videoRecordSchema = z.object({
  id: z.string().uuid(),
  source: sourcePlatformSchema,
  sourceVideoId: z.string(),
  url: z.string().url(),
  title: z.string().nullable(),
  channelName: z.string().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  status: videoStatusSchema,
  failureReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  indexedAt: z.string().nullable()
});
export type VideoRecord = z.infer<typeof videoRecordSchema>;

export const searchResultSchema = z.object({
  videoId: z.string().uuid(),
  source: sourcePlatformSchema,
  sourceVideoId: z.string(),
  title: z.string(),
  channelName: z.string().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().nonnegative(),
  snippet: z.string(),
  score: z.number(),
  timestampUrl: z.string().url()
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const searchResponseSchema = z.object({
  query: z.string().min(1),
  results: z.array(searchResultSchema)
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;

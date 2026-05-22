import { Hono } from "hono";
import {
  importVideoRequestSchema,
  parseYouTubeUrl,
  type SearchResult,
  type VideoRecord
} from "@svs/shared";

export type ApiDependencies = {
  videos: {
    createOrGetVideo(input: {
      source: "youtube";
      sourceVideoId: string;
      url: string;
    }): Promise<VideoRecord>;
    listRecent(limit: number): Promise<VideoRecord[]>;
  };
  jobs: {
    enqueueIndexingJob(videoId: string): Promise<void>;
  };
  segments: {
    search(queryEmbedding: number[], limit: number): Promise<SearchResult[]>;
  };
  embedQuery(text: string): Promise<number[]>;
};

export function createApp(dependencies: ApiDependencies) {
  const app = new Hono();

  app.get("/api/health", (context) => context.json({ ok: true }));

  app.post("/api/videos", async (context) => {
    const json = await context.req.json().catch(() => null);
    const parsed = importVideoRequestSchema.safeParse(json);
    if (!parsed.success) {
      return context.json({ error: "A YouTube URL is required" }, 400);
    }

    let youtube: ReturnType<typeof parseYouTubeUrl>;
    try {
      youtube = parseYouTubeUrl(parsed.data.url);
    } catch (error) {
      return context.json(
        {
          error:
            error instanceof Error ? error.message : "Unsupported YouTube URL"
        },
        400
      );
    }

    try {
      const video = await dependencies.videos.createOrGetVideo({
        source: "youtube",
        sourceVideoId: youtube.videoId,
        url: youtube.canonicalUrl
      });

      if (video.status !== "indexed" && video.status !== "indexing") {
        await dependencies.jobs.enqueueIndexingJob(video.id);
      }

      return context.json({ video }, 201);
    } catch {
      return context.json({ error: "Import failed" }, 500);
    }
  });

  app.get("/api/videos/recent", async (context) => {
    try {
      const videos = await dependencies.videos.listRecent(20);
      return context.json({ videos });
    } catch {
      return context.json({ error: "Could not load recent videos" }, 500);
    }
  });

  app.get("/api/search", async (context) => {
    const query = context.req.query("q")?.trim() ?? "";
    if (!query) {
      return context.json({ error: "Search query is required" }, 400);
    }

    try {
      const embedding = await dependencies.embedQuery(query);
      const results = await dependencies.segments.search(embedding, 10);
      return context.json({ query, results });
    } catch {
      return context.json({ error: "Search failed" }, 500);
    }
  });

  return app;
}

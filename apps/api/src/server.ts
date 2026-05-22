import { serve } from "@hono/node-server";
import {
  createDb,
  createJobRepository,
  createTranscriptSegmentRepository,
  createVideoRepository
} from "@svs/db";
import { createApp } from "./app";
import { createOpenAIEmbedQuery } from "./embedding";
import { loadConfig } from "./config";

const config = loadConfig();
const db = createDb(config.databaseUrl);

const app = createApp({
  videos: createVideoRepository(db),
  jobs: createJobRepository(db),
  segments: createTranscriptSegmentRepository(db),
  embedQuery: createOpenAIEmbedQuery({
    apiKey: config.openaiApiKey,
    model: config.embeddingModel
  })
});

serve({ fetch: app.fetch, port: config.port });
console.log(`API listening on http://localhost:${config.port}`);

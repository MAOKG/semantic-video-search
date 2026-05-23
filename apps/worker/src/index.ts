import "dotenv/config";
import {
  createDb,
  createJobRepository,
  createTranscriptSegmentRepository,
  createVideoRepository
} from "@svs/db";
import { createOpenAIEmbedTexts } from "./embedding";
import { createJobProcessor } from "./processor";
import { createYouTubeProvider } from "./youtubeProvider";

const SUPPORTED_EMBEDDING_MODEL = "text-embedding-3-small";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function readNumberEnv(name: string, defaultValue: number): number {
  const rawValue = process.env[name];
  if (rawValue === undefined) return defaultValue;

  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number`);
  }
  return value;
}

const databaseUrl = requireEnv("DATABASE_URL");
const openaiApiKey = requireEnv("OPENAI_API_KEY");
const embeddingModel = process.env.OPENAI_EMBEDDING_MODEL ?? SUPPORTED_EMBEDDING_MODEL;

if (embeddingModel !== SUPPORTED_EMBEDDING_MODEL) {
  throw new Error("OPENAI_EMBEDDING_MODEL must be text-embedding-3-small for 1536-dim pgvector schema");
}

const db = createDb(databaseUrl);
const processor = createJobProcessor({
  jobs: createJobRepository(db),
  videos: createVideoRepository(db),
  segments: createTranscriptSegmentRepository(db),
  youtube: createYouTubeProvider(),
  embedTexts: createOpenAIEmbedTexts({
    apiKey: openaiApiKey,
    model: embeddingModel
  }),
  lockTimeoutSeconds: readNumberEnv("JOB_LOCK_TIMEOUT_SECONDS", 600),
  maxAttempts: 3
});

const pollIntervalMs = readNumberEnv("WORKER_POLL_INTERVAL_MS", 2000);

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWorker(): Promise<void> {
  for (;;) {
    const processed = await processor.processNext();
    if (!processed) {
      await sleep(pollIntervalMs);
    }
  }
}

runWorker().catch((error) => {
  console.error(error);
  process.exit(1);
});

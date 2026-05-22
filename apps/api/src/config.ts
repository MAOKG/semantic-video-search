import "dotenv/config";

export type ApiConfig = {
  port: number;
  databaseUrl: string;
  openaiApiKey: string;
  embeddingModel: string;
};

const SUPPORTED_EMBEDDING_MODEL = "text-embedding-3-small";

export function loadConfig(): ApiConfig {
  const databaseUrl = process.env.DATABASE_URL;
  const openaiApiKey = process.env.OPENAI_API_KEY;
  const embeddingModel =
    process.env.OPENAI_EMBEDDING_MODEL ?? SUPPORTED_EMBEDDING_MODEL;

  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!openaiApiKey) throw new Error("OPENAI_API_KEY is required");
  if (embeddingModel !== SUPPORTED_EMBEDDING_MODEL) {
    throw new Error(
      "OPENAI_EMBEDDING_MODEL must be text-embedding-3-small for 1536-dim pgvector schema"
    );
  }

  return {
    port: Number(process.env.API_PORT ?? 4000),
    databaseUrl,
    openaiApiKey,
    embeddingModel
  };
}

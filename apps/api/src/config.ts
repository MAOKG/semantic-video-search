import "dotenv/config";

export type ApiConfig = {
  port: number;
  databaseUrl: string;
  openaiApiKey: string;
  embeddingModel: string;
};

export function loadConfig(): ApiConfig {
  const databaseUrl = process.env.DATABASE_URL;
  const openaiApiKey = process.env.OPENAI_API_KEY;

  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!openaiApiKey) throw new Error("OPENAI_API_KEY is required");

  return {
    port: Number(process.env.API_PORT ?? 4000),
    databaseUrl,
    openaiApiKey,
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small"
  };
}

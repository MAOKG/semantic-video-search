import OpenAI from "openai";

export type EmbedTexts = (texts: string[]) => Promise<number[][]>;

export function createOpenAIEmbedTexts(options: { apiKey: string; model: string }): EmbedTexts {
  const client = new OpenAI({ apiKey: options.apiKey });

  return async (texts: string[]) => {
    if (texts.length === 0) return [];
    const response = await client.embeddings.create({
      model: options.model,
      input: texts,
      dimensions: 1536
    });
    return response.data.map((item) => item.embedding);
  };
}

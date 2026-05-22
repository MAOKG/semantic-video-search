import OpenAI from "openai";

export type EmbedQuery = (text: string) => Promise<number[]>;

export function createOpenAIEmbedQuery(options: {
  apiKey: string;
  model: string;
}): EmbedQuery {
  const client = new OpenAI({ apiKey: options.apiKey });

  return async (text: string) => {
    const response = await client.embeddings.create({
      model: options.model,
      input: text,
      dimensions: 1536
    });

    const embedding = response.data[0]?.embedding;
    if (!embedding) {
      throw new Error("OpenAI embedding response did not include an embedding");
    }
    return embedding;
  };
}

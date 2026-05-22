import { describe, expect, it } from "vitest";
import { importVideoRequestSchema, searchResponseSchema } from "../src/schemas";

describe("shared schemas", () => {
  it("accepts an import request with a URL", () => {
    expect(importVideoRequestSchema.parse({ url: "https://youtu.be/dQw4w9WgXcQ" })).toEqual({
      url: "https://youtu.be/dQw4w9WgXcQ"
    });
  });

  it("rejects an empty search results payload with a missing query", () => {
    expect(() => searchResponseSchema.parse({ results: [] })).toThrow();
  });
});

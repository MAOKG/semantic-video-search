import type { SearchResponse, VideoRecord } from "@svs/shared";

export type WebApi = {
  importVideo(url: string): Promise<{ video: VideoRecord }>;
  listRecentVideos(): Promise<{ videos: VideoRecord[] }>;
  search(query: string): Promise<SearchResponse>;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  let json: unknown;

  try {
    json = await response.json();
  } catch {
    throw new Error("Request failed");
  }

  if (!response.ok) {
    const message =
      json && typeof json === "object" && "error" in json
        ? String(json.error)
        : "Request failed";
    throw new Error(message);
  }

  return json as T;
}

const api: WebApi = {
  async importVideo(url) {
    return requestJson<{ video: VideoRecord }>("/api/videos", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ url })
    });
  },

  async listRecentVideos() {
    return requestJson<{ videos: VideoRecord[] }>("/api/videos/recent");
  },

  async search(query) {
    const params = new URLSearchParams({ q: query });
    return requestJson<SearchResponse>(`/api/search?${params.toString()}`);
  }
};

export default api;

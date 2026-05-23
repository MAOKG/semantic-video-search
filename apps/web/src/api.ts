import type { SearchResult, VideoRecord } from "@svs/shared";

export type WebApi = {
  importVideo(url: string): Promise<VideoRecord>;
  listRecentVideos(): Promise<VideoRecord[]>;
  search(query: string): Promise<SearchResult[]>;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const json = await response.json().catch(() => ({}));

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
    const response = await requestJson<{ video: VideoRecord }>("/api/videos", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ url })
    });
    return response.video;
  },

  async listRecentVideos() {
    const response = await requestJson<{ videos: VideoRecord[] }>(
      "/api/videos/recent"
    );
    return response.videos;
  },

  async search(query) {
    const params = new URLSearchParams({ q: query });
    const response = await requestJson<{ results: SearchResult[] }>(
      `/api/search?${params.toString()}`
    );
    return response.results;
  }
};

export default api;

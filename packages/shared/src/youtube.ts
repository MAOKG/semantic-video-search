export type ParsedYouTubeUrl = {
  videoId: string;
  canonicalUrl: string;
};

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeUrl(input: string): ParsedYouTubeUrl {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Unsupported YouTube URL");
  }

  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
  let videoId: string | null = null;

  if (host === "youtube.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v");
    } else {
      const [, route, id] = url.pathname.split("/");
      if (route === "shorts" || route === "embed") {
        videoId = id ?? null;
      }
    }
  }

  if (host === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
  }

  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) {
    throw new Error("Unsupported YouTube URL");
  }

  return {
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`
  };
}

export function buildYouTubeTimestampUrl(videoId: string, startSeconds: number): string {
  const seconds = Math.max(0, Math.floor(startSeconds));
  return `https://www.youtube.com/watch?v=${videoId}&t=${seconds}s`;
}

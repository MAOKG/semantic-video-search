import { YoutubeTranscript } from "youtube-transcript";
import type { CaptionCue } from "./segmenter";

export type YouTubeMetadata = {
  title: string | null;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
};

export type YouTubeProvider = {
  fetchMetadata(url: string): Promise<YouTubeMetadata>;
  fetchCaptions(videoId: string): Promise<{ language: string | null; cues: CaptionCue[] }>;
};

type TranscriptItem = {
  text: string;
  offset: number;
  duration: number;
};

export function mapTranscriptItemsToCues(items: TranscriptItem[]): CaptionCue[] {
  return items.map((item) => {
    const timingScale = item.duration > 60 ? 1000 : 1;
    return {
      text: item.text,
      startSeconds: item.offset / timingScale,
      durationSeconds: item.duration / timingScale
    };
  });
}

export function createYouTubeProvider(): YouTubeProvider {
  return {
    async fetchMetadata(url: string) {
      const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
      if (!response.ok) {
        throw new Error(`YouTube metadata fetch failed with status ${response.status}`);
      }
      const json = (await response.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
      return {
        title: json.title ?? null,
        channelName: json.author_name ?? null,
        thumbnailUrl: json.thumbnail_url ?? null,
        durationSeconds: null
      };
    },

    async fetchCaptions(videoId: string) {
      const transcript = await YoutubeTranscript.fetchTranscript(videoId);
      const cues = mapTranscriptItemsToCues(transcript);

      return { language: null, cues };
    }
  };
}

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

export type TranscriptTimingUnit = "milliseconds" | "seconds";

function getXmlAttribute(attributes: string, name: string): string | null {
  const match = attributes.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1] ?? null;
}

export function detectTranscriptTimingUnit(xml: string): TranscriptTimingUnit | null {
  const paragraphMatch = xml.match(/<p\b([^>]*)>/i);
  const paragraphAttributes = paragraphMatch?.[1];
  if (
    paragraphAttributes !== undefined &&
    getXmlAttribute(paragraphAttributes, "t") !== null &&
    getXmlAttribute(paragraphAttributes, "d") !== null
  ) {
    return "milliseconds";
  }

  const textMatch = xml.match(/<text\b([^>]*)>/i);
  const textAttributes = textMatch?.[1];
  if (
    textAttributes !== undefined &&
    getXmlAttribute(textAttributes, "start") !== null &&
    getXmlAttribute(textAttributes, "dur") !== null
  ) {
    return "seconds";
  }

  return null;
}

function inferTranscriptTimingUnit(items: TranscriptItem[]): TranscriptTimingUnit {
  const hasLikelyMillisecondDuration = items.some((item) => Number.isInteger(item.duration) && item.duration >= 1000);
  const hasLikelyMillisecondOffset = items.some((item) => Number.isInteger(item.offset) && item.offset >= 10000);
  return hasLikelyMillisecondDuration || hasLikelyMillisecondOffset ? "milliseconds" : "seconds";
}

export function mapTranscriptItemsToCues(items: TranscriptItem[], unit?: TranscriptTimingUnit | null): CaptionCue[] {
  const timingUnit = unit ?? inferTranscriptTimingUnit(items);
  const timingScale = timingUnit === "milliseconds" ? 1000 : 1;

  return items.map((item) => {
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
      let detectedTimingUnit: TranscriptTimingUnit | null = null;
      const wrappedFetch: typeof globalThis.fetch = async (...args) => {
        const response = await fetch(...args);

        if (typeof response.clone === "function") {
          try {
            const xml = await response.clone().text();
            const timingUnit = detectTranscriptTimingUnit(xml);
            if (timingUnit !== null) {
              detectedTimingUnit = timingUnit;
            }
          } catch {
            // Non-text bodies or clone failures should not interfere with transcript fetching.
          }
        }

        return response;
      };

      const transcript = await YoutubeTranscript.fetchTranscript(videoId, { fetch: wrappedFetch });
      const cues = mapTranscriptItemsToCues(transcript, detectedTimingUnit);

      return { language: null, cues };
    }
  };
}

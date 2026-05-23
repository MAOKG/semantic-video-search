export type CaptionCue = {
  text: string;
  startSeconds: number;
  durationSeconds: number;
};

export type TranscriptSegmentDraft = {
  startSeconds: number;
  endSeconds: number;
  text: string;
};

export type SegmentOptions = {
  maxDurationSeconds: number;
  maxChars: number;
};

export const DEFAULT_OPTIONS: SegmentOptions = {
  maxDurationSeconds: 60,
  maxChars: 700
};

export function segmentCaptions(cues: CaptionCue[], options: SegmentOptions = DEFAULT_OPTIONS): TranscriptSegmentDraft[] {
  const segments: TranscriptSegmentDraft[] = [];
  let current: TranscriptSegmentDraft | null = null;

  for (const cue of cues) {
    const cleanText = cue.text.replace(/\s+/g, " ").trim();
    if (!cleanText) continue;

    const cueEnd = cue.startSeconds + cue.durationSeconds;

    if (!current) {
      current = { startSeconds: cue.startSeconds, endSeconds: cueEnd, text: cleanText };
      continue;
    }

    const nextText: string = `${current.text} ${cleanText}`;
    const currentDuration = current.endSeconds - current.startSeconds;

    if (currentDuration >= options.maxDurationSeconds || nextText.length > options.maxChars) {
      segments.push(current);
      current = { startSeconds: cue.startSeconds, endSeconds: cueEnd, text: cleanText };
    } else {
      current = { ...current, endSeconds: cueEnd, text: nextText };
    }
  }

  if (current) {
    segments.push(current);
  }

  return segments;
}

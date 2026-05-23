import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  fireEvent
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchResponse, SearchResult, VideoRecord } from "@svs/shared";
import { App } from "../src/App";
import type { WebApi } from "../src/api";

function videoRecord(overrides: Partial<VideoRecord> = {}): VideoRecord {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    source: "youtube",
    sourceVideoId: "dQw4w9WgXcQ",
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    title: "React Hooks Deep Dive",
    channelName: "Example Channel",
    thumbnailUrl: null,
    durationSeconds: null,
    status: "pending",
    failureReason: null,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    indexedAt: null,
    ...overrides
  };
}

function searchResult(overrides: Partial<SearchResult> = {}): SearchResult {
  return {
    videoId: "00000000-0000-4000-8000-000000000001",
    source: "youtube",
    sourceVideoId: "dQw4w9WgXcQ",
    title: "React Hooks Deep Dive",
    channelName: null,
    thumbnailUrl: null,
    startSeconds: 12,
    endSeconds: 18,
    snippet: "cleanup runs before the effect runs again",
    score: 0.91,
    timestampUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s",
    ...overrides
  };
}

function createApi(overrides: Partial<WebApi> = {}): WebApi {
  return {
    importVideo: vi.fn(async () => ({ video: videoRecord() })),
    listRecentVideos: vi.fn(async () => ({ videos: [videoRecord()] })),
    search: vi.fn(async (): Promise<SearchResponse> => ({
      query: "cleanup effect",
      results: [searchResult()]
    })),
    ...overrides
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });

  return { promise, resolve };
}

describe("App", () => {
  afterEach(() => {
    cleanup();
  });

  it("loads recent videos, imports a URL, and refreshes the recent list", async () => {
    const api = createApi({
      listRecentVideos: vi
        .fn()
        .mockResolvedValueOnce({ videos: [videoRecord()] })
        .mockResolvedValueOnce({
          videos: [videoRecord({ title: "Queued Import", status: "indexing" })]
        })
    });
    render(<App api={api} />);

    expect(await screen.findByText("React Hooks Deep Dive")).toBeInTheDocument();
    expect(
      screen.getByText("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("YouTube URL"), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add video" }));

    await waitFor(() =>
      expect(api.importVideo).toHaveBeenCalledWith("https://youtu.be/dQw4w9WgXcQ")
    );
    await waitFor(() => expect(api.listRecentVideos).toHaveBeenCalledTimes(2));

    expect(await screen.findByText("Queued Import")).toBeInTheDocument();
    expect(screen.getByText("indexing")).toBeInTheDocument();
    expect(screen.getByText("Video queued for indexing.")).toBeInTheDocument();
  });

  it("shows import errors", async () => {
    const api = createApi({
      importVideo: vi.fn(async () => {
        throw new Error("Unsupported YouTube URL");
      })
    });
    render(<App api={api} />);

    fireEvent.change(screen.getByLabelText("YouTube URL"), {
      target: { value: "https://vimeo.com/123" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add video" }));

    expect(await screen.findByText("Unsupported YouTube URL")).toBeInTheDocument();
  });

  it("keeps refreshed recent videos when the initial load resolves later", async () => {
    const initialRecent = deferred<{ videos: VideoRecord[] }>();
    const api = createApi({
      listRecentVideos: vi
        .fn()
        .mockReturnValueOnce(initialRecent.promise)
        .mockResolvedValueOnce({
          videos: [
            videoRecord({
              id: "00000000-0000-4000-8000-000000000002",
              title: "Fresh Import",
              status: "indexing"
            })
          ]
        })
    });

    render(<App api={api} />);

    expect(screen.getByText("Loading")).toBeInTheDocument();
    expect(screen.queryByText("No recent videos yet.")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("YouTube URL"), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add video" }));

    expect(await screen.findByText("Fresh Import")).toBeInTheDocument();

    await act(async () => {
      initialRecent.resolve({
        videos: [videoRecord({ title: "Stale Mount Result", status: "pending" })]
      });
      await initialRecent.promise;
    });

    await waitFor(() =>
      expect(screen.queryByText("Stale Mount Result")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Fresh Import")).toBeInTheDocument();
  });

  it("searches transcripts and renders timestamp links", async () => {
    const api = createApi({
      listRecentVideos: vi.fn(async () => ({ videos: [] }))
    });
    render(<App api={api} />);

    fireEvent.change(screen.getByLabelText("Search transcripts"), {
      target: { value: "cleanup effect" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(api.search).toHaveBeenCalledWith("cleanup effect"));

    expect(await screen.findByText("React Hooks Deep Dive")).toBeInTheDocument();
    expect(screen.getByText("youtube")).toBeInTheDocument();
    expect(
      screen.getByText("cleanup runs before the effect runs again")
    ).toBeInTheDocument();

    const link = screen.getByRole("link", { name: "Open at 0:12" });
    expect(link).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"
    );
  });
});

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import type { SearchResult, VideoRecord } from "@svs/shared";
import defaultApi, { type WebApi } from "./api";

type AppProps = {
  api?: WebApi;
};

type AsyncStatus = {
  tone: "idle" | "success" | "error";
  message: string;
};

function formatTimestamp(seconds: number) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function App({ api = defaultApi }: AppProps) {
  const [importUrl, setImportUrl] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [recentVideos, setRecentVideos] = useState<VideoRecord[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [importStatus, setImportStatus] = useState<AsyncStatus>({
    tone: "idle",
    message: ""
  });
  const [searchStatus, setSearchStatus] = useState<AsyncStatus>({
    tone: "idle",
    message: ""
  });
  const [isImporting, setIsImporting] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingRecent, setIsLoadingRecent] = useState(true);
  const recentRequestId = useRef(0);

  const loadRecentVideos = useCallback(async () => {
    const requestId = recentRequestId.current + 1;
    recentRequestId.current = requestId;
    setIsLoadingRecent(true);
    try {
      const response = await api.listRecentVideos();
      if (requestId === recentRequestId.current) {
        setRecentVideos(response.videos);
      }
    } catch (error) {
      if (requestId === recentRequestId.current) {
        setImportStatus({
          tone: "error",
          message: errorMessage(error, "Could not load recent videos")
        });
      }
    } finally {
      if (requestId === recentRequestId.current) {
        setIsLoadingRecent(false);
      }
    }
  }, [api]);

  useEffect(() => {
    void loadRecentVideos();
  }, [loadRecentVideos]);

  async function handleImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = importUrl.trim();
    if (!url) {
      setImportStatus({ tone: "error", message: "Enter a YouTube URL." });
      return;
    }

    setIsImporting(true);
    setImportStatus({ tone: "idle", message: "Adding video..." });
    try {
      await api.importVideo(url);
      setImportUrl("");
      setImportStatus({
        tone: "success",
        message: "Video queued for indexing."
      });
      await loadRecentVideos();
    } catch (error) {
      setImportStatus({
        tone: "error",
        message: errorMessage(error, "Import failed")
      });
    } finally {
      setIsImporting(false);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchStatus({ tone: "error", message: "Enter a search query." });
      return;
    }

    setIsSearching(true);
    setSearchStatus({ tone: "idle", message: "Searching transcripts..." });
    try {
      const response = await api.search(query);
      setResults(response.results);
      setSearchStatus({ tone: "idle", message: "" });
    } catch (error) {
      setResults([]);
      setSearchStatus({
        tone: "error",
        message: errorMessage(error, "Search failed")
      });
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <main className="workbench">
      <aside className="sidebar" aria-label="Video import and recent videos">
        <section className="panel">
          <div className="section-heading">
            <h1>Video Knowledge Base</h1>
            <p>Import YouTube videos and search indexed transcript moments.</p>
          </div>

          <form className="stack" onSubmit={handleImport}>
            <label htmlFor="youtube-url">YouTube URL</label>
            <div className="inline-form">
              <input
                id="youtube-url"
                value={importUrl}
                onChange={(event) => setImportUrl(event.target.value)}
                placeholder="https://youtu.be/..."
              />
              <button type="submit" disabled={isImporting}>
                Add video
              </button>
            </div>
          </form>

          {importStatus.message ? (
            <p className={`status ${importStatus.tone}`} role="status">
              {importStatus.message}
            </p>
          ) : null}
        </section>

        <section className="panel recent">
          <div className="section-title">
            <h2>Recent videos</h2>
            {isLoadingRecent ? <span>Loading</span> : null}
          </div>

          {recentVideos.length > 0 ? (
            <ul className="video-list">
              {recentVideos.map((video) => (
                <li key={video.id} className="video-row">
                  <div>
                    <h3>{video.title ?? video.url}</h3>
                    {video.title ? (
                      <p className="source-url">{video.url}</p>
                    ) : null}
                    <p>{video.channelName ?? video.source}</p>
                    {video.failureReason ? (
                      <p className="failure">{video.failureReason}</p>
                    ) : null}
                  </div>
                  <span className={`badge ${video.status}`}>{video.status}</span>
                </li>
              ))}
            </ul>
          ) : !isLoadingRecent ? (
            <p className="empty">No recent videos yet.</p>
          ) : null}
        </section>
      </aside>

      <section className="search-area" aria-label="Transcript search">
        <form className="search-form" onSubmit={handleSearch}>
          <label htmlFor="transcript-search">Search transcripts</label>
          <div className="inline-form">
            <input
              id="transcript-search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Ask about a topic, quote, or moment"
            />
            <button type="submit" disabled={isSearching}>
              Search
            </button>
          </div>
        </form>

        {searchStatus.message ? (
          <p className={`status ${searchStatus.tone}`} role="status">
            {searchStatus.message}
          </p>
        ) : null}

        <div className="results" aria-live="polite">
          {results.map((result) => (
            <article className="result-card" key={`${result.videoId}-${result.startSeconds}`}>
              <div className="result-meta">
                <h2>{result.title}</h2>
                <span>{result.channelName ?? result.source}</span>
              </div>
              <p>{result.snippet}</p>
              <a href={result.timestampUrl} target="_blank" rel="noreferrer">
                Open at {formatTimestamp(result.startSeconds)}
              </a>
            </article>
          ))}
          {results.length === 0 && !searchStatus.message ? (
            <p className="empty">Search results will appear here.</p>
          ) : null}
        </div>
      </section>
    </main>
  );
}

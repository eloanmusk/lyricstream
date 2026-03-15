import React, { useState, useCallback, useRef } from "react";
import SearchView from "./components/SearchView";
import PlayerView from "./components/PlayerView";
import { saveToHistory } from "./components/SearchView";
import "./App.css";

const API = process.env.REACT_APP_API_URL || "";

// Related search terms to queue up after a song
function relatedQuery(song) {
  const artists = [song.author, song.author.split(" ")[0]];
  const pick = artists[Math.floor(Math.random() * artists.length)];
  return pick;
}

export default function App() {
  const [view, setView] = useState("search");
  const [selectedSong, setSelectedSong] = useState(null);
  const [queue, setQueue] = useState([]);       // upcoming songs
  const [playHistory, setPlayHistory] = useState([]); // previously played songs
  const fetchingNext = useRef(false);

  const prefetchQueue = useCallback(async (song) => {
    if (fetchingNext.current) return;
    fetchingNext.current = true;
    try {
      const q = relatedQuery(song);
      const res = await fetch(`${API}/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      const videos = (data.videos || []).filter(v => v.id !== song.id);
      setQueue(videos.slice(0, 5));
    } catch {}
    fetchingNext.current = false;
  }, []);

  const handleSelectSong = useCallback((song) => {
    saveToHistory(song);
    setSelectedSong(song);
    setView("player");
    setQueue([]);
    setPlayHistory([]);
    prefetchQueue(song);
  }, [prefetchQueue]);

  // Next: advance queue
  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const [next, ...rest] = queue;
    saveToHistory(next);
    setPlayHistory(h => selectedSong ? [selectedSong, ...h].slice(0, 20) : h);
    setSelectedSong(next);
    setQueue(rest);
    prefetchQueue(next);
  }, [queue, selectedSong, prefetchQueue]);

  // Previous: pop play history
  const handlePrev = useCallback(() => {
    if (playHistory.length === 0) return;
    const [prev, ...rest] = playHistory;
    // Push current song back to front of queue
    setQueue(q => selectedSong ? [selectedSong, ...q] : q);
    setSelectedSong(prev);
    setPlayHistory(rest);
  }, [playHistory, selectedSong]);

  const handleSongEnd = useCallback(() => {
    handleNext();
  }, [handleNext]);

  const handleSearchNew = useCallback(() => {
    setSelectedSong(null);
    setView("search");
    setQueue([]);
    setPlayHistory([]);
  }, []);

  return (
    <div className="app-root">
      {view === "search" ? (
        <SearchView onSelectSong={handleSelectSong} />
      ) : (
        <PlayerView
          song={selectedSong}
          onSearchNew={handleSearchNew}
          onSongEnd={handleSongEnd}
          onNext={handleNext}
          onPrev={handlePrev}
          nextSong={queue[0] || null}
          hasPrev={playHistory.length > 0}
          hasNext={queue.length > 0}
        />
      )}
    </div>
  );
}

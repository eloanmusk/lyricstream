import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import LyricsDisplay from "./LyricsDisplay";
import { useLyrics, getActiveLine } from "../hooks/useLyrics";
import "./PlayerView.css";

const API = process.env.REACT_APP_API_URL || "";

function PlayPauseIcon({ isPlaying, loading }) {
  if (loading) {
    return (
      <motion.svg width="24" height="24" viewBox="0 0 24 24" fill="none"
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"
          strokeDasharray="36" strokeDashoffset="12" strokeLinecap="round"/>
      </motion.svg>
    );
  }
  return (
    <AnimatePresence mode="wait">
      {isPlaying ? (
        <motion.svg key="pause" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"
          initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }} transition={{ duration: 0.15 }}>
          <rect x="5" y="4" width="5" height="16" rx="1.5"/>
          <rect x="14" y="4" width="5" height="16" rx="1.5"/>
        </motion.svg>
      ) : (
        <motion.svg key="play" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"
          initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }} transition={{ duration: 0.15 }}>
          <path d="M6 4.5L20 12L6 19.5V4.5Z"/>
        </motion.svg>
      )}
    </AnimatePresence>
  );
}

export default function PlayerView({ song, onSearchNew, onSongEnd, onNext, onPrev, nextSong, hasPrev, hasNext }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioReady, setAudioReady] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [volume, setVolume] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const rafRef = useRef(null);
  const lastTimeRef = useRef(0);
  const progressRef = useRef(null);

  const { lines, plainLyrics, loading: lyricsLoading, error: lyricsError } = useLyrics(song);
  const activeLine = getActiveLine(lines, currentTime);
  const streamUrl = song ? `${API}/api/stream?videoId=${song.id}` : "";

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const tick = () => {
      const t = audio.currentTime;
      if (Math.abs(t - lastTimeRef.current) > 0.016) {
        lastTimeRef.current = t;
        setCurrentTime(t);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    if (isPlaying) rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [isPlaying]);

  const handlePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !audioReady) return;
    if (isPlaying) { audio.pause(); setIsPlaying(false); }
    else {
      try { await audio.play(); setIsPlaying(true); }
      catch { setAudioError("Playback blocked. Tap play again."); }
    }
  }, [isPlaying, audioReady]);

  const seekFromEvent = useCallback((clientX) => {
    const audio = audioRef.current;
    const el = progressRef.current;
    if (!audio || !duration || !el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  }, [duration]);

  const handlePointerDown = useCallback((e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    seekFromEvent(e.clientX);
  }, [seekFromEvent]);

  const handlePointerMove = useCallback((e) => {
    if (!isDragging) return;
    seekFromEvent(e.clientX);
  }, [isDragging, seekFromEvent]);

  const handlePointerUp = useCallback(() => { setIsDragging(false); }, []);

  const handleLyricSeek = useCallback((time) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = time;
    if (!isPlaying) audio.play().then(() => setIsPlaying(true)).catch(() => {});
  }, [isPlaying]);

  useEffect(() => {
    const h = (e) => {
      if (e.target.tagName === "INPUT") return;
      if (e.code === "Space") { e.preventDefault(); handlePlayPause(); }
      if (e.code === "ArrowRight" && hasNext) { e.preventDefault(); onNext(); }
      if (e.code === "ArrowLeft" && hasPrev) { e.preventDefault(); onPrev(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [handlePlayPause, onNext, onPrev, hasNext, hasPrev]);

  const fmt = (s) => {
    if (!s || isNaN(s)) return "0:00";
    return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
  };

  if (!song) return null;

  const pct = duration ? (currentTime / duration) * 100 : 0;
  const artHQ = song.thumbnail?.replace("default.jpg", "maxresdefault.jpg") || song.thumbnail;

  return (
    <div className="pv-root">
      {/* ── Full-screen blurred album art backdrop ── */}
      <AnimatePresence>
        <motion.div key={song.id} className="pv-backdrop"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 1.2 }}>
          <img src={artHQ} alt="" className="pv-backdrop-img" aria-hidden="true" />
          <div className="pv-backdrop-scrim" />
        </motion.div>
      </AnimatePresence>

      {/* ── Page layout ── */}
      <div className="pv-layout">

        {/* ── TOP NAV ── */}
        <div className="pv-nav">
          <motion.button className="pv-btn-back" onClick={onSearchNew}
            whileTap={{ scale: 0.92 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M5 12L11 6M5 12L11 18" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span>Search</span>
          </motion.button>
          <span className="pv-nav-label">Now Playing</span>
          <div style={{ width: 80 }} />
        </div>

        {/* ── MAIN CONTENT: art + lyrics side by side on desktop ── */}
        <div className="pv-content">

          {/* ── LEFT / TOP: Album hero ── */}
          <motion.div className="pv-hero"
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: [0.16,1,0.3,1] }}>

            {/* Art with floating glow rings */}
            <div className="pv-art-wrap">
              <div className="pv-art-glow" />
              <motion.img
                key={song.id}
                src={song.thumbnail}
                alt={song.title}
                className="pv-art"
                initial={{ scale: 0.88, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 1, ease: [0.16,1,0.3,1] }}
              />
              {isPlaying && (
                <>
                  <motion.div className="pv-ring pv-ring-1"
                    animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0, 0.35] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }} />
                  <motion.div className="pv-ring pv-ring-2"
                    animate={{ scale: [1, 1.32, 1], opacity: [0.2, 0, 0.2] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }} />
                </>
              )}
            </div>

            {/* Song info */}
            <div className="pv-meta">
              <p className="pv-title">{song.title}</p>
              <p className="pv-artist">{song.author}</p>
            </div>

            {/* Up Next */}
            {nextSong && (
              <motion.div className="pv-up-next"
                onClick={onNext}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6, duration: 0.5 }}
                style={{ cursor: "pointer" }}>
                <span className="pv-up-next-label">Up Next — click to skip</span>
                <div className="pv-up-next-row">
                  <img src={nextSong.thumbnail} alt="" className="pv-up-next-thumb" />
                  <div className="pv-up-next-info">
                    <p className="pv-up-next-title">{nextSong.title}</p>
                    <p className="pv-up-next-artist">{nextSong.author}</p>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Error */}
            {audioError && <p className="pv-error">{audioError}</p>}

            {/* ── SEEK BAR ── */}
            <div className="pv-seek-area">
              <div
                ref={progressRef}
                className={`pv-seek-track ${isDragging ? "dragging" : ""}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <div className="pv-seek-bg" />
                <div className="pv-seek-fill" style={{ width: `${pct}%` }} />
                <div className="pv-seek-thumb" style={{ left: `${pct}%` }} />
              </div>
              <div className="pv-seek-times">
                <span>{fmt(currentTime)}</span>
                <span>{fmt(duration)}</span>
              </div>
            </div>

            {/* ── CONTROLS ── */}
            <div className="pv-controls">
              {/* Prev / Play / Next row */}
              <div className="pv-btn-row">
                <motion.button
                  className={`pv-skip-btn ${!hasPrev ? "disabled" : ""}`}
                  onClick={onPrev} disabled={!hasPrev}
                  whileHover={{ scale: hasPrev ? 1.1 : 1 }}
                  whileTap={{ scale: hasPrev ? 0.9 : 1 }}
                  title="Previous">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/>
                  </svg>
                </motion.button>

                <motion.button
                  className={`pv-playpause ${!audioReady ? "is-loading" : ""}`}
                  onClick={handlePlayPause}
                  disabled={!audioReady}
                  whileHover={{ scale: audioReady ? 1.07 : 1 }}
                  whileTap={{ scale: audioReady ? 0.92 : 1 }}
                  transition={{ type: "spring", stiffness: 400, damping: 20 }}>
                  <PlayPauseIcon isPlaying={isPlaying} loading={!audioReady} />
                </motion.button>

                <motion.button
                  className={`pv-skip-btn ${!hasNext ? "disabled" : ""}`}
                  onClick={onNext} disabled={!hasNext}
                  whileHover={{ scale: hasNext ? 1.1 : 1 }}
                  whileTap={{ scale: hasNext ? 0.9 : 1 }}
                  title="Next">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 18l8.5-6L6 6v12zm8.5-6v6h2V6h-2z"/>
                  </svg>
                </motion.button>
              </div>

              {/* Volume — full width row below */}
              <div className="pv-vol">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" opacity="0.5"/>
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="1.8"
                    strokeLinecap="round" opacity="0.5"/>
                </svg>
                <input type="range" min="0" max="1" step="0.01" value={volume}
                  className="pv-vol-slider"
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    setVolume(v);
                    if (audioRef.current) audioRef.current.volume = v;
                  }} />
              </div>
            </div>
          </motion.div>

          {/* ── RIGHT / BOTTOM: Lyrics ── */}
          <motion.div className="pv-lyrics-col"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.2 }}>
            <LyricsDisplay
              lines={lines}
              plainLyrics={plainLyrics}
              activeLine={activeLine}
              loading={lyricsLoading}
              error={lyricsError}
              onSeek={handleLyricSeek}
              isPlaying={isPlaying}
            />
          </motion.div>
        </div>
      </div>

      {/* Hidden audio */}
      <audio ref={audioRef} src={streamUrl}
        onCanPlay={() => setAudioReady(true)}
        onLoadedMetadata={e => setDuration(e.target.duration)}
        onEnded={() => { setIsPlaying(false); onSongEnd && onSongEnd(); }}
        onError={() => setAudioError("Stream failed. Check backend.")}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        preload="auto" />
    </div>
  );
}

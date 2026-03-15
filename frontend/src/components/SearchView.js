import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import "./SearchView.css";

const API = process.env.REACT_APP_API_URL || "";

// ── Curated seed queries — diverse, popular, across genres ──────────────────
const SEEDS = [
  "Drake girls want girls",
  "The Weeknd Blinding Lights",
  "Taylor Swift Anti-Hero",
  "Kendrick Lamar HUMBLE",
  "Olivia Rodrigo drivers license",
  "Harry Styles As It Was",
  "Bad Bunny Me Porto Bonito",
  "SZA Kill Bill",
  "Post Malone Circles",
  "Arctic Monkeys Do I Wanna Know",
  "Billie Eilish bad guy",
  "Doja Cat Say So",
  "Frank Ocean Nights",
  "Tame Impala The Less I Know The Better",
  "Lana Del Rey Video Games",
  "Tyler the Creator EARFQUAKE",
  "Dua Lipa Levitating",
  "Playboi Carti Magnolia",
  "Rex Orange County Corduroy Dreams",
  "Daniel Caesar Best Part",
];

// Pick N random items from array
function pickRandom(arr, n) {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

// localStorage helpers
const LS_KEY = "lyricstream_history";
function getHistory() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); }
  catch { return []; }
}
function saveToHistory(song) {
  try {
    const h = getHistory().filter(s => s.id !== song.id);
    h.unshift({ id: song.id, title: song.title, author: song.author, thumbnail: song.thumbnail, duration: song.duration });
    localStorage.setItem(LS_KEY, JSON.stringify(h.slice(0, 20)));
  } catch {}
}

export { saveToHistory };

// ── Suggestion card ─────────────────────────────────────────────────────────
function SuggestionCard({ video, index, onClick }) {
  return (
    <motion.div
      className="sug-card"
      onClick={() => onClick(video)}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.045, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3, transition: { duration: 0.2 } }}
      whileTap={{ scale: 0.97 }}
    >
      <div className="sug-thumb-wrap">
        <img className="sug-thumb" src={video.thumbnail} alt="" loading="lazy" />
        <div className="sug-thumb-overlay">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
            <path d="M6 4.5L20 12L6 19.5V4.5Z"/>
          </svg>
        </div>
      </div>
      <div className="sug-info">
        <p className="sug-title">{video.title}</p>
        <p className="sug-author">{video.author}</p>
      </div>
      <span className="sug-duration">{video.duration}</span>
    </motion.div>
  );
}

// ── Main SearchView ──────────────────────────────────────────────────────────
export default function SearchView({ onSelectSong }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const [suggestions, setSuggestions] = useState([]);
  const [sugLoading, setSugLoading] = useState(true);
  const [history] = useState(getHistory);

  // Load suggestions on mount — fetch 3-4 random seeds in parallel
  useEffect(() => {
    const seeds = pickRandom(SEEDS, 4);
    setSugLoading(true);

    Promise.allSettled(
      seeds.map(seed =>
        fetch(`${API}/api/search?q=${encodeURIComponent(seed)}`)
          .then(r => r.json())
          .then(d => d.videos?.[0] || null)
          .catch(() => null)
      )
    ).then(results => {
      const valid = results
        .filter(r => r.status === "fulfilled" && r.value)
        .map(r => r.value);
      // Fill remaining slots with more seeds if needed
      if (valid.length < 8) {
        const extra = pickRandom(SEEDS.filter(s => !seeds.includes(s)), 4);
        Promise.allSettled(
          extra.map(seed =>
            fetch(`${API}/api/search?q=${encodeURIComponent(seed)}`)
              .then(r => r.json())
              .then(d => d.videos?.[0] || null)
              .catch(() => null)
          )
        ).then(r2 => {
          const extra2 = r2.filter(r => r.status === "fulfilled" && r.value).map(r => r.value);
          setSuggestions([...valid, ...extra2].slice(0, 10));
          setSugLoading(false);
        });
      } else {
        setSuggestions(valid.slice(0, 10));
        setSugLoading(false);
      }
    });
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true); setError(""); setResults([]);
    try {
      const res = await fetch(`${API}/api/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResults(data.videos || []);
      setHasSearched(true);
    } catch (err) {
      setError(err.message || "Search failed. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (video) => {
    saveToHistory(video);
    onSelectSong(video);
  };

  return (
    <div className="search-root">
      <div className="search-container">

        {/* ── Masthead ── */}
        <motion.div className="masthead"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
          <div className="masthead-kicker">Now playing the words</div>
          <h1 className="masthead-title">Lyric<em>Stream</em></h1>
        </motion.div>

        {/* ── Search form ── */}
        <motion.div className="search-form-wrap"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.6 }}>
          <form onSubmit={handleSearch}>
            <div className="search-input-row">
              <span className="search-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2"/>
                  <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </span>
              <input
                className="search-input"
                type="text"
                placeholder="Search artist or song…"
                value={query}
                onChange={e => setQuery(e.target.value)}
                autoComplete="off"
              />
              <motion.button className="search-btn" type="submit"
                disabled={loading || !query.trim()} whileTap={{ scale: 0.96 }}>
                {loading ? <span className="spinner" /> : <>Find <span className="btn-arrow">→</span></>}
              </motion.button>
            </div>
          </form>
          {error && <p className="search-error">✕ {error}</p>}
        </motion.div>

        {/* ── Search results ── */}
        <AnimatePresence>
          {results.length > 0 && (
            <motion.div className="results-section"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
              <div className="section-header">
                <span className="section-label">Results</span>
                <span className="section-count">{results.length} found</span>
              </div>
              <div className="results-list">
                {results.map((v, i) => (
                  <motion.div key={v.id} className="result-row"
                    onClick={() => handleSelect(v)}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05, duration: 0.35 }}
                    whileHover={{ x: 5 }}>
                    <span className="result-index">{String(i+1).padStart(2,"0")}</span>
                    <img className="result-thumb" src={v.thumbnail} alt="" loading="lazy" />
                    <div className="result-body">
                      <p className="result-title">{v.title}</p>
                      <p className="result-author">{v.author}</p>
                    </div>
                    <span className="result-duration">{v.duration}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {hasSearched && !results.length && !loading && !error && (
          <p className="no-results">No results — try a different query.</p>
        )}

        {/* ── Recently played ── */}
        {history.length > 0 && !hasSearched && (
          <motion.div className="home-section"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}>
            <div className="section-header">
              <span className="section-label">Recently Played</span>
              <button className="section-clear" onClick={() => {
                localStorage.removeItem(LS_KEY);
                window.location.reload();
              }}>Clear</button>
            </div>
            <div className="sug-grid">
              {history.slice(0, 5).map((v, i) => (
                <SuggestionCard key={v.id} video={v} index={i} onClick={handleSelect} />
              ))}
            </div>
          </motion.div>
        )}

        {/* ── Suggested for you ── */}
        {!hasSearched && (
          <motion.div className="home-section"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.5 }}>
            <div className="section-header">
              <span className="section-label">Suggested For You</span>
              {sugLoading && <span className="section-loading">
                <span className="dot-pulse" /><span className="dot-pulse" /><span className="dot-pulse" />
              </span>}
            </div>
            {sugLoading ? (
              <div className="sug-grid">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="sug-skeleton">
                    <div className="skel-thumb" />
                    <div className="skel-body">
                      <div className="skel-line skel-title" />
                      <div className="skel-line skel-author" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sug-grid">
                {suggestions.map((v, i) => (
                  <SuggestionCard key={v.id} video={v} index={i} onClick={handleSelect} />
                ))}
              </div>
            )}
          </motion.div>
        )}

      </div>

      <footer className="search-footer">
        <span>LyricStream</span>
        <span>Lyrics sourced live · No ads · No accounts</span>
      </footer>
    </div>
  );
}

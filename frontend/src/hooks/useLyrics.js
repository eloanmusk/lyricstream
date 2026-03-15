import { useState, useEffect, useCallback, useRef } from "react";

const API = process.env.REACT_APP_API_URL || "";

/**
 * Parse LRC format into array of { time: seconds, text: string }
 */
function parseLRC(lrc) {
  if (!lrc) return [];
  const lines = lrc.split("\n");
  const parsed = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;

  for (const line of lines) {
    const timestamps = [];
    let match;
    timeRegex.lastIndex = 0;
    while ((match = timeRegex.exec(line)) !== null) {
      const mins = parseInt(match[1]);
      const secs = parseInt(match[2]);
      const ms = parseInt(match[3].padEnd(3, "0"));
      timestamps.push(mins * 60 + secs + ms / 1000);
    }
    const text = line.replace(/\[.*?\]/g, "").trim();
    for (const t of timestamps) {
      if (text) parsed.push({ time: t, text });
    }
  }
  return parsed.sort((a, b) => a.time - b.time);
}

export function useLyrics(song) {
  const [lines, setLines] = useState([]);
  const [plainLyrics, setPlainLyrics] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fetchedFor = useRef(null);

  useEffect(() => {
    if (!song) return;
    const key = `${song.author}-${song.title}`;
    if (fetchedFor.current === key) return;
    fetchedFor.current = key;

    setLoading(true);
    setLines([]);
    setPlainLyrics("");
    setError("");

    const params = new URLSearchParams({
      artist: song.author,
      track: song.title,
    });

    fetch(`${API}/api/lyrics?${params}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.synced) {
          const parsed = parseLRC(data.synced);
          setLines(parsed);
        } else if (data.plain) {
          setPlainLyrics(data.plain);
        } else {
          setError("No lyrics found for this track.");
        }
      })
      .catch(() => setError("Failed to fetch lyrics."))
      .finally(() => setLoading(false));
  }, [song]);

  return { lines, plainLyrics, loading, error };
}

/**
 * Given sorted lyric lines and current time, find the active line index
 */
export function getActiveLine(lines, currentTime) {
  if (!lines.length) return -1;
  let active = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= currentTime) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

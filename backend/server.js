const express = require("express");
const cors = require("cors");
const { spawn } = require("child_process");
const yts = require("yt-search");
const fetch = require("node-fetch");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: [
    /^http:\/\/localhost:\d+$/,
    /^http:\/\/192\.168\.\d+\.\d+:\d+$/,
    /\.vercel\.app$/,
    /\.railway\.app$/,
  ],
  methods: ["GET", "POST"],
}));
app.use(express.json());

// ─── yt-dlp audio URL ────────────────────────────────────────────────────────
function getAudioUrl(videoId) {
  return new Promise((resolve, reject) => {
    const proc = spawn("yt-dlp", [
      "-f", "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio",
      "--no-playlist", "--no-warnings", "-g",
      `https://www.youtube.com/watch?v=${videoId}`,
    ]);
    let out = "", err = "";
    proc.stdout.on("data", d => out += d);
    proc.stderr.on("data", d => err += d);
    proc.on("close", code => {
      const url = out.trim().split("\n")[0];
      code === 0 && url ? resolve(url) : reject(new Error(err.trim() || "yt-dlp failed"));
    });
    proc.on("error", e => reject(new Error(`yt-dlp not found: ${e.message}`)));
  });
}

// ─── Text cleaners ────────────────────────────────────────────────────────────
function cleanTrack(raw) {
  return raw
    .replace(/\(.*?(official|video|audio|lyrics|hd|hq|mv|feat\.?.*?|live|remaster.*?)\)/gi, "")
    .replace(/\[.*?\]/gi, "")
    .replace(/official\s*(video|audio|lyrics|visualizer)?/gi, "")
    .replace(/\s*[-|]\s*(official|lyrics|audio|video).*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanArtist(raw) {
  return raw
    .replace(/VEVO|Official|Music|-\s*Topic/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Strip "feat. xxx" variants from title to improve matching
function stripFeat(str) {
  return str.replace(/\s*(ft\.?|feat\.?|featuring)\s+.*/gi, "").trim();
}

// ─── LYRICS SOURCES ───────────────────────────────────────────────────────────

// 1. LRCLIB — exact match
async function fromLrclibExact(artist, track) {
  try {
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(track)}`;
    const r = await fetch(url, { timeout: 6000 });
    if (!r.ok) return null;
    const d = await r.json();
    if (d.syncedLyrics || d.plainLyrics)
      return { synced: d.syncedLyrics || null, plain: d.plainLyrics || null, src: "lrclib-exact" };
  } catch {}
  return null;
}

// 2. LRCLIB — search (tries multiple query variants)
async function fromLrclibSearch(artist, track) {
  const queries = [
    { q: `${artist} ${track}` },
    { q: `${stripFeat(artist)} ${stripFeat(track)}` },
    { q: track },
  ];
  for (const { q } of queries) {
    try {
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
      const r = await fetch(url, { timeout: 6000 });
      if (!r.ok) continue;
      const results = await r.json();
      if (!results.length) continue;
      const best = results.find(x => x.syncedLyrics) || results.find(x => x.plainLyrics) || results[0];
      if (best.syncedLyrics || best.plainLyrics)
        return { synced: best.syncedLyrics || null, plain: best.plainLyrics || null, src: "lrclib-search" };
    } catch {}
  }
  return null;
}

// 3. Lyrics.ovh — plain lyrics (good coverage)
async function fromLyricsOvh(artist, track) {
  try {
    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(track)}`;
    const r = await fetch(url, { timeout: 6000 });
    if (!r.ok) return null;
    const d = await r.json();
    if (d.lyrics && d.lyrics.trim())
      return { synced: null, plain: d.lyrics.trim(), src: "lyrics.ovh" };
  } catch {}
  return null;
}

// 4. Happi.dev — no key needed for basic queries
async function fromHappi(artist, track) {
  try {
    const url = `https://api.happi.dev/v1/music?q=${encodeURIComponent(artist + " " + track)}&limit=5&apikey=`;
    // Happi free tier works without key at limited rate
    const r = await fetch(url, { timeout: 5000 });
    if (!r.ok) return null;
    const d = await r.json();
    const hit = d.result?.find(x => x.haslyrics);
    if (!hit) return null;
    const lyricsRes = await fetch(hit.api_lyrics, { timeout: 5000 });
    if (!lyricsRes.ok) return null;
    const ld = await lyricsRes.json();
    if (ld.result?.lyrics)
      return { synced: null, plain: ld.result.lyrics, src: "happi" };
  } catch {}
  return null;
}

// 5. Megalobiz LRC search — community-uploaded synced lyrics
async function fromMegalobiz(artist, track) {
  try {
    const q = encodeURIComponent(`${artist} ${track}`);
    const searchUrl = `https://www.megalobiz.com/search/all?qry=${q}&display=more`;
    const r = await fetch(searchUrl, {
      timeout: 7000,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LyricStream/1.0)" }
    });
    if (!r.ok) return null;
    const html = await r.text();
    // Find first LRC link
    const match = html.match(/href="(\/lrc\/maker\/[^"]+)"/);
    if (!match) return null;
    const lrcPage = await fetch(`https://www.megalobiz.com${match[1]}`, {
      timeout: 7000,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LyricStream/1.0)" }
    });
    if (!lrcPage.ok) return null;
    const lrcHtml = await lrcPage.text();
    // Extract LRC content from the page
    const lrcMatch = lrcHtml.match(/id="lrc_current_content"[^>]*>([\s\S]*?)<\/span>/);
    if (!lrcMatch) return null;
    const lrc = lrcMatch[1]
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&#39;/g, "'").replace(/&quot;/g, '"')
      .trim();
    if (lrc && lrc.includes("["))
      return { synced: lrc, plain: null, src: "megalobiz" };
  } catch {}
  return null;
}

// 6. NetEase (via public API proxy) — massive Chinese + international catalog
async function fromNetease(artist, track) {
  try {
    const q = encodeURIComponent(`${artist} ${track}`);
    const searchUrl = `https://music.163.com/api/search/get?s=${q}&type=1&limit=5`;
    const r = await fetch(searchUrl, {
      timeout: 6000,
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://music.163.com"
      }
    });
    if (!r.ok) return null;
    const d = await r.json();
    const song = d.result?.songs?.[0];
    if (!song) return null;
    const lyricsRes = await fetch(`https://music.163.com/api/song/lyric?id=${song.id}&lv=1&kv=1&tv=-1`, {
      timeout: 6000,
      headers: { "Referer": "https://music.163.com", "User-Agent": "Mozilla/5.0" }
    });
    if (!lyricsRes.ok) return null;
    const ld = await lyricsRes.json();
    const synced = ld.lrc?.lyric;
    const plain = ld.nolyric ? null : ld.lrc?.lyric?.replace(/\[\d+:\d+\.\d+\]/g, "").replace(/\n+/g, "\n").trim();
    if (synced && synced.includes("["))
      return { synced, plain: null, src: "netease" };
    if (plain)
      return { synced: null, plain, src: "netease-plain" };
  } catch {}
  return null;
}

// ─── Master lyrics resolver — waterfall with parallelism ─────────────────────
async function fetchLyrics(rawArtist, rawTrack) {
  const artist = cleanArtist(rawArtist);
  const track = cleanTrack(rawTrack);
  const artistShort = stripFeat(artist);
  const trackShort = stripFeat(track);

  console.log(`  [lyrics] Resolving: "${artist}" - "${track}"`);

  // Round 1: Try the best synced sources first in parallel
  const round1 = await Promise.allSettled([
    fromLrclibExact(artist, track),
    fromLrclibExact(artistShort, trackShort),
    fromMegalobiz(artist, track),
    fromNetease(artist, track),
  ]);

  for (const r of round1) {
    if (r.status === "fulfilled" && r.value?.synced) {
      console.log(`  [lyrics] ✓ synced from ${r.value.src}`);
      return r.value;
    }
  }

  // Round 2: LRCLIB search variants + parallel plain sources
  const round2 = await Promise.allSettled([
    fromLrclibSearch(artist, track),
    fromLyricsOvh(artist, track),
    fromLyricsOvh(artistShort, trackShort),
    fromNetease(artistShort, trackShort),
  ]);

  // Prefer synced from round2 first
  for (const r of round2) {
    if (r.status === "fulfilled" && r.value?.synced) {
      console.log(`  [lyrics] ✓ synced (round2) from ${r.value.src}`);
      return r.value;
    }
  }
  // Then plain
  for (const r of [...round1, ...round2]) {
    if (r.status === "fulfilled" && r.value?.plain) {
      console.log(`  [lyrics] ✓ plain from ${r.value.src}`);
      return r.value;
    }
  }

  // Round 3: Last-ditch with stripped titles
  const round3 = await Promise.allSettled([
    fromLrclibExact(artistShort, trackShort),
    fromMegalobiz(artistShort, trackShort),
    fromHappi(artistShort, trackShort),
  ]);

  for (const r of round3) {
    if (r.status === "fulfilled" && r.value?.synced) {
      console.log(`  [lyrics] ✓ synced (round3) from ${r.value.src}`);
      return r.value;
    }
  }
  for (const r of round3) {
    if (r.status === "fulfilled" && r.value?.plain) {
      console.log(`  [lyrics] ✓ plain (round3) from ${r.value.src}`);
      return r.value;
    }
  }

  console.log("  [lyrics] ✗ no lyrics found across all sources");
  return { synced: null, plain: null };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get("/api/search", async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: "Query required" });
  try {
    const result = await yts(q);
    const videos = result.videos.slice(0, 5).map(v => ({
      id: v.videoId,
      title: v.title,
      author: v.author.name,
      duration: v.timestamp,
      thumbnail: v.thumbnail,
      url: v.url,
    }));
    res.json({ videos });
  } catch (err) {
    res.status(500).json({ error: "Search failed", details: err.message });
  }
});

app.get("/api/stream", async (req, res) => {
  const { videoId } = req.query;
  if (!videoId) return res.status(400).json({ error: "videoId required" });
  try {
    const directUrl = await getAudioUrl(videoId);
    const headers = { "User-Agent": "Mozilla/5.0 (compatible; LyricStream/1.0)" };
    if (req.headers.range) headers["Range"] = req.headers.range;
    const upstream = await fetch(directUrl, { headers });
    if (!upstream.ok && upstream.status !== 206)
      throw new Error(`Upstream returned ${upstream.status}`);
    ["content-type","content-length","content-range","accept-ranges"].forEach(h => {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    });
    res.setHeader("Cache-Control", "no-cache");
    res.status(upstream.status);
    upstream.body.pipe(res);
    req.on("close", () => upstream.body.destroy());
  } catch (err) {
    if (!res.headersSent)
      res.status(500).json({ error: "Stream failed", details: err.message });
  }
});

app.get("/api/lyrics", async (req, res) => {
  const { artist, track } = req.query;
  if (!artist || !track) return res.status(400).json({ error: "artist and track required" });
  try {
    const result = await fetchLyrics(artist, track);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Lyrics fetch failed", details: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n🎵 LyricStream running on http://localhost:${PORT}\n`);
  console.log("  Sources: LRCLIB · Megalobiz · NetEase · Lyrics.ovh · Happi\n");
});

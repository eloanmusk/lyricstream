# 🎵 LyricStream

A Dark Academia–styled full-stack app that streams YouTube audio and syncs it with LRCLIB lyrics using smooth Framer Motion animations.

---

## Project Structure

```
lyricstream/
├── backend/
│   ├── server.js        # Express API (search, stream, lyrics)
│   └── package.json
└── frontend/
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── App.js
    │   ├── App.css          # Global Dark Academia theme
    │   ├── index.js
    │   ├── hooks/
    │   │   └── useLyrics.js # LRC parser + LRCLIB fetcher
    │   └── components/
    │       ├── SearchView.js / .css   # YouTube search grid
    │       ├── PlayerView.js / .css   # Audio player + controls
    │       └── LyricsDisplay.js / .css # Synced lyrics renderer
    └── package.json
```

---

## Setup & Running

### Prerequisites
- Node.js 16+ and npm
- **`yt-dlp`** (replaces the abandoned `ytdl-core`):
  ```bash
  pip install yt-dlp          # macOS / Linux / Windows
  # OR
  brew install yt-dlp         # macOS with Homebrew
  # OR download binary: https://github.com/yt-dlp/yt-dlp/releases
  ```

### 1. Start the Backend

```bash
cd backend
npm install
npm run dev        # uses nodemon for auto-reload
# OR
npm start
```

Backend runs on **http://localhost:3001**

### 2. Start the Frontend

```bash
cd frontend
npm install
npm start
```

Frontend runs on **http://localhost:3000**  
The `"proxy": "http://localhost:3001"` in `frontend/package.json` handles API routing automatically in development.

---

## API Endpoints

| Method | Path | Params | Description |
|--------|------|--------|-------------|
| GET | `/api/search` | `q=query` | Returns top 3 YouTube results |
| GET | `/api/stream` | `videoId=id` | Pipes audio stream (supports Range requests for seeking) |
| GET | `/api/lyrics` | `artist=`, `track=` | Fetches synced LRC from LRCLIB, falls back to search |

---

## Features

- **YouTube Search** — Top 3 results with thumbnails in a Dark Academia grid
- **Audio Streaming** — `ytdl-core` pipes audio directly; `<audio>` tag with Range support for seeking
- **Lyrics Sync** — Parses LRC timestamps, uses `requestAnimationFrame` for sub-20ms sync accuracy
- **"MS Word" Cursor** — Active lyric line gets a blinking `|` cursor effect via Framer Motion
- **Smooth Scroll** — Custom easing rAF scroll (no `scroll-behavior: smooth` jank)
- **Dynamic Background** — Blurred YouTube thumbnail fills the screen (CSS `blur(40px)`)
- **Glassmorphism Controls** — Play/pause button, volume slider, progress bar
- **Keyboard Support** — Spacebar to play/pause

---

## Troubleshooting

**"Stream failed / yt-dlp not found"** — Install `yt-dlp` first (see Prerequisites above). Keep it updated — YouTube changes regularly:
```bash
pip install -U yt-dlp
# OR
brew upgrade yt-dlp
```

**No lyrics found** — LRCLIB may not have the track. The app shows plain lyrics as a fallback, or a "No lyrics found" message.

**CORS errors** — Make sure both servers are running. The frontend proxy only works with `npm start` (not production builds without configuration).

---

## Production Build

```bash
cd frontend && npm run build
```

Then serve the `build/` folder via the Express backend by adding:
```js
app.use(express.static(path.join(__dirname, '../frontend/build')));
```

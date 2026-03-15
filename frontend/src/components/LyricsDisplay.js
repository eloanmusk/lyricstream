import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import "./LyricsDisplay.css";

/* ─── Spring scroll — drives scrollTop with physics ─────────────────────── */
function useSpringScroll(ref) {
  const s = useRef({ cur: 0, vel: 0, target: 0, raf: null });

  const goTo = useCallback((target) => {
    if (!ref.current) return;
    // Sync current position before starting
    s.current.cur = ref.current.scrollTop;
    s.current.target = target;
    cancelAnimationFrame(s.current.raf);

    const STIFF = 160, DAMP = 22;
    const tick = () => {
      const dt = 1 / 60;
      s.current.vel += (-STIFF * (s.current.cur - s.current.target) - DAMP * s.current.vel) * dt;
      s.current.cur += s.current.vel * dt;
      if (ref.current) ref.current.scrollTop = s.current.cur;
      const settled = Math.abs(s.current.vel) < 0.4 && Math.abs(s.current.cur - s.current.target) < 0.4;
      if (!settled) s.current.raf = requestAnimationFrame(tick);
    };
    s.current.raf = requestAnimationFrame(tick);
  }, [ref]);

  useEffect(() => () => cancelAnimationFrame(s.current.raf), []);
  return goTo;
}

/* ─── Single lyric line ─────────────────────────────────────────────────── */
const LyricLine = React.memo(function LyricLine({ line, index, activeLine, onSeek, lineRef }) {
  const [ripple, setRipple] = useState(null);
  const isActive = index === activeLine;
  const dist = Math.abs(index - activeLine);

  // Opacity: active = 1, drops off progressively. Floor at 0.10.
  const opacity = isActive
    ? 1
    : index < activeLine
      ? Math.max(0.10, 0.55 - dist * 0.10)
      : Math.max(0.10, 0.42 - dist * 0.08);

  // Blur: 0 for active, grows with distance, cap at 3px
  const blurPx = isActive ? 0 : Math.min(dist * 0.6, 3);

  // Scale: active slightly larger
  const scale = isActive ? 1 : 0.96;

  const handleClick = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setRipple({ x: e.clientX - rect.left, y: e.clientY - rect.top, id });
    setTimeout(() => setRipple(null), 700);
    onSeek(line.time);
  }, [line.time, onSeek]);

  return (
    <motion.div
      ref={lineRef}
      className={`ls-line ${isActive ? "is-active" : ""}`}
      onClick={handleClick}
      animate={{
        opacity,
        scale,
        filter: `blur(${blurPx}px)`,
      }}
      transition={{
        duration: 0.45,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
      style={{ willChange: "opacity, transform, filter" }}
    >
      <span className="ls-line-text">{line.text}</span>
      <AnimatePresence>
        {ripple && (
          <motion.span key={ripple.id} className="ls-ripple"
            style={{ left: ripple.x, top: ripple.y }}
            initial={{ scale: 0, opacity: 0.8 }}
            animate={{ scale: 5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.2, 0.6, 0.4, 1] }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
});

/* ─── Main LyricsDisplay ────────────────────────────────────────────────── */
export default function LyricsDisplay({ lines, plainLyrics, activeLine, loading, error, onSeek, isPlaying }) {
  const containerRef = useRef(null);
  const lineRefs = useRef({});
  const lastScrolled = useRef(-2);
  const goTo = useSpringScroll(containerRef);

  /* Auto-scroll to active line */
  useEffect(() => {
    if (activeLine < 0 || activeLine === lastScrolled.current) return;
    lastScrolled.current = activeLine;

    // Small delay to ensure DOM has painted
    const id = setTimeout(() => {
      const container = containerRef.current;
      const lineEl = lineRefs.current[activeLine];
      if (!container || !lineEl) return;
      const target = lineEl.offsetTop - container.clientHeight / 2 + lineEl.clientHeight / 2;
      goTo(Math.max(0, target));
    }, 30);
    return () => clearTimeout(id);
  }, [activeLine, goTo]);

  // ── Loading ──
  if (loading) {
    return (
      <div className="ls-stage">
        <div className="ls-state">
          <div className="ls-loader">
            {[0,1,2,3,4].map(i => (
              <motion.span key={i} className="ls-loader-bar"
                animate={{ scaleY: [0.15, 1, 0.15] }}
                transition={{ duration: 0.85, repeat: Infinity, delay: i * 0.13, ease: "easeInOut" }}
              />
            ))}
          </div>
          <p>Fetching lyrics…</p>
        </div>
      </div>
    );
  }

  // ── Error ──
  if (error) {
    return (
      <div className="ls-stage">
        <div className="ls-state"><p className="err">{error}</p></div>
      </div>
    );
  }

  // ── Plain lyrics ──
  if (plainLyrics && !lines.length) {
    return (
      <div className="ls-stage">
        <div className="ls-header">
          <span className="ls-header-label">Lyrics</span>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.55rem", opacity: 0.4,
            color: "var(--chalk)", letterSpacing: "0.1em" }}>No sync data</span>
        </div>
        <div className="ls-plain-scroll">
          <pre className="ls-plain">{plainLyrics}</pre>
        </div>
      </div>
    );
  }

  // ── Empty ──
  if (!lines.length) {
    return (
      <div className="ls-stage">
        <div className="ls-state">
          <motion.p
            animate={{ opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 3, repeat: Infinity }}>
            {isPlaying ? "Syncing lyrics…" : "Press play to begin"}
          </motion.p>
        </div>
      </div>
    );
  }

  // ── Synced lyrics ──
  return (
    <div className="ls-stage">
      <div className="ls-header">
        <span className="ls-header-label">Lyrics</span>
        {isPlaying && <span className="ls-sync-dot" />}
      </div>

      {/* Wrapper gives context for absolute fade masks */}
      <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <div className="ls-fade-top" />

        <div className="ls-scroll" ref={containerRef}>
          <div className="ls-inner">
            <div className="ls-spacer-top" />
            {lines.map((line, i) => (
              <LyricLine
                key={i}
                line={line}
                index={i}
                activeLine={activeLine}
                onSeek={onSeek}
                lineRef={el => { lineRefs.current[i] = el; }}
              />
            ))}
            <div className="ls-spacer-bottom" />
          </div>
        </div>

        <div className="ls-fade-bottom" />
      </div>
    </div>
  );
}

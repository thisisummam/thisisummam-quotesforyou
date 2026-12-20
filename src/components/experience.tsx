import { Check, Moon, Share2, Sun, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { audio } from "@/lib/audio-bus";
import { copy, type Lang } from "@/lib/i18n";
import { loadBag, takeNext, type Bag } from "@/lib/quote-bag";
import { shareQuoteCard } from "@/lib/share-card";

type Theme = "dark" | "light";
type Phase = "loading" | "error" | "entering" | "idle" | "opening" | "open" | "closing";

type QuoteRecord = {
  en: string;
  id: string;
  author: string;
};

const THEME_KEY = "thisisummam-theme";
const LANG_KEY = "thisisummam-lang";
const MUSIC_KEY = "thisisummam-music-muted";

function motionMs(ms: number) {
  if (typeof window === "undefined") return ms;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 20 : ms;
}

function sizeOf(text: string) {
  if (text.length > 700) return "xl";
  if (text.length > 320) return "l";
  if (text.length > 140) return "m";
  return "s";
}

function isQuote(value: unknown): value is QuoteRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<QuoteRecord>;
  return typeof record.en === "string" && typeof record.id === "string" && typeof record.author === "string";
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("light", theme === "light");
  root.classList.toggle("dark", theme !== "light");
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", theme === "light" ? "#eef3fa" : "#000000");
}

export function Experience() {
  const envHitRef = useRef<HTMLButtonElement | null>(null);

function resetEnvTilt() {
  const el = envHitRef.current;
  if (!el) return;
  el.dataset.hover = "false";
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
  el.style.setProperty("--tx", "0px");
  el.style.setProperty("--ty", "0px");
  el.style.setProperty("--sx", "0px");
  el.style.setProperty("--scale", "1");
  el.style.setProperty("--shadow-scale", "1");
  el.style.setProperty("--gx", "50%");
  el.style.setProperty("--gy", "35%");
  el.style.setProperty("--flap-lift", "0deg");
}

function handleEnvEnter(e: PointerEvent<HTMLButtonElement>) {
  if (phase !== "idle" || e.pointerType === "touch") return;
  const el = envHitRef.current;
  if (!el) return;
  audio.unlock();
  audio.playHold();
  el.dataset.hover = "true";
  el.style.setProperty("--scale", "1.5");
  el.style.setProperty("--shadow-scale", "1.35");
}

function handleEnvMove(e: PointerEvent<HTMLButtonElement>) {
  if (phase !== "idle" || e.pointerType === "touch") return;
  const el = envHitRef.current;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  const dx = nx - 0.5;
  const dy = ny - 0.5;

  // Miring sesuai titik sentuh kursor & geser halus mengikuti arah kursor
  const rx = -dy * 24;
  const ry = dx * 26;
  const tx = dx * 12;
  const ty = dy * 10 - 6;
  const sx = -dx * 18;

  // Jika kursor menyentuh bagian atas (flap), lipatan atas sedikit terangkat mengintip
  const flapLift = ny < 0.5 ? (1 - ny / 0.5) * 18 : 0;

  el.dataset.hover = "true";
  el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
  el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  el.style.setProperty("--tx", `${tx.toFixed(2)}px`);
  el.style.setProperty("--ty", `${ty.toFixed(2)}px`);
  el.style.setProperty("--sx", `${sx.toFixed(2)}px`);
  el.style.setProperty("--gx", `${(nx * 100).toFixed(1)}%`);
  el.style.setProperty("--gy", `${(ny * 100).toFixed(1)}%`);
  el.style.setProperty("--flap-lift", `${flapLift.toFixed(2)}deg`);
}
  const [phase, setPhase] = useState<Phase>("loading");
  const [lang, setLang] = useState<Lang>("id");
  const [theme, setTheme] = useState<Theme>("dark");
  const [musicMuted, setMusicMuted] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const bagRef = useRef<Bag | null>(null);
  const lockRef = useRef(false);
  const timers = useRef<number[]>([]);

  const text = copy[lang];
  const quote = current != null ? quotes[current] : undefined;
  const message = quote ? (lang === "id" ? quote.id || quote.en : quote.en) : "";
  const flapOpen = phase === "opening" || phase === "open" || phase === "closing";

  useLayoutEffect(() => {
    const storedTheme = localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
    const storedLang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "id";
    const storedMuted = localStorage.getItem(MUSIC_KEY) === "true";
    setTheme(storedTheme);
    setLang(storedLang);
    setMusicMuted(storedMuted);
    audio.setMusicMuted(storedMuted);
    applyTheme(storedTheme);
    document.documentElement.lang = storedLang;
  }, []);

  useEffect(() => {
    const active = timers.current;
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("./data/quotes.json");
        if (!response.ok) throw new Error(String(response.status));
        const data: unknown = await response.json();
        if (!Array.isArray(data) || data.length < 1000 || !data.every(isQuote)) {
          throw new Error("invalid quote library");
        }
        if (cancelled) return;
        bagRef.current = loadBag(data.length);
        setQuotes(data);
        setPhase("entering");
      } catch {
        if (!cancelled) setPhase("error");
      }
    }
    void load();
    return () => {
      cancelled = true;
      active.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (phase !== "entering") return;
    const id = window.setTimeout(() => setPhase("idle"), motionMs(1150));
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "open" && !musicMuted) audio.startMusic();
  }, [phase, musicMuted]);

  function later(run: () => void, ms: number) {
    const id = window.setTimeout(run, ms);
    timers.current.push(id);
  }

  function chooseLanguage(next: Lang) {
    if (next === lang) {
      audio.unlock();
      audio.playClick();
      return;
    }
    audio.unlock();
    audio.playClick();
    setLang(next);
    localStorage.setItem(LANG_KEY, next);
    document.documentElement.lang = next;
  }

  function toggleTheme() {
    audio.unlock();
    audio.playClick();
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  }

  function toggleMusic() {
    audio.unlock();
    audio.playClick();
    const next = !musicMuted;
    setMusicMuted(next);
    localStorage.setItem(MUSIC_KEY, String(next));
    audio.setMusicMuted(next);
    if (!next && phase === "open" && !audio.hasActiveMusic()) {
      audio.startMusic();
    }
  }

  async function handleShare() {
    if (!quote || phase !== "open" || sharing) return;
    audio.unlock();
    audio.playClick();
    setSharing(true);
    setShareNote(null);
    try {
      const result = await shareQuoteCard({
        quote: message,
        author: quote.author || undefined,
        theme,
        lang,
      });
      if (result === "downloaded") {
        setShareNote(text.shareDone);
        later(() => setShareNote(null), 2600);
      }
    } catch {
      setShareNote(text.shareError);
      later(() => setShareNote(null), 2600);
    } finally {
      setSharing(false);
    }
  }

function openEnvelope() {
  if (phase !== "idle" || lockRef.current || !bagRef.current) return;
  resetEnvTilt();
  lockRef.current = true;
  audio.unlock();
  audio.playOpen();
  const drawn = takeNext(bagRef.current);
  bagRef.current = drawn.bag;
  setCurrent(drawn.id);
  setPhase("opening");
  later(() => setPhase("open"), motionMs(720));
  later(() => {
    lockRef.current = false;
  }, motionMs(1450));
}

function openNext() {
  if (phase !== "open" || lockRef.current) return;
  lockRef.current = true;
  audio.unlock();
  audio.playClick();
  audio.stopMusic();
  setShareNote(null);
  setPhase("closing");
  later(() => {
    setPhase("idle");
    setCurrent(null);
    lockRef.current = false;
  }, motionMs(1280));
}

  return (
    <div className={`world is-${phase}`}>
      <div className="bg" />
      <div className="bokeh" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
        <span className="orb orb-d" />
        <span className="orb orb-e" />
        <span className="orb orb-f" />
        <span className="orb orb-g" />
      </div>

      <header className="topbar">
        <div className="brand">
          <p className="brand-name">thisisummam</p>
          <p className="brand-tag">Quotes for you</p>
        </div>
        <div className="controls">
          <div className="lang-switch" role="group" aria-label={text.language}>
            <button
              type="button"
              className={lang === "id" ? "lang-btn is-active" : "lang-btn"}
              aria-pressed={lang === "id"}
              aria-label={text.indonesian}
              onClick={() => chooseLanguage("id")}
            >
              ID
            </button>
            <button
              type="button"
              className={lang === "en" ? "lang-btn is-active" : "lang-btn"}
              aria-pressed={lang === "en"}
              aria-label={text.english}
              onClick={() => chooseLanguage("en")}
            >
              EN
            </button>
          </div>
          <button
            type="button"
            className="theme-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? text.themeToLight : text.themeToDark}
          >
            {theme === "dark" ? <Moon strokeWidth={1.75} /> : <Sun strokeWidth={1.75} />}
          </button>
        </div>
      </header>

      <main className="stage">
        {phase === "loading" || phase === "error" ? (
          <p className={phase === "error" ? "status is-error" : "status"} role="status">
            {phase === "error" ? text.error : text.preparing}
          </p>
        ) : (
          <div className="hero">
            <p className="hint">{text.hint}</p>
            <button
              ref={envHitRef}
              type="button"
              className="env-hit"
              onClick={openEnvelope}
              onPointerEnter={handleEnvEnter}
              onPointerMove={handleEnvMove}
              onPointerLeave={resetEnvTilt}
              aria-label={text.openLabel}
              aria-disabled={phase !== "idle"}
              tabIndex={phase === "idle" ? 0 : -1}
            >
              <span className="env-shadow" aria-hidden="true" />
              <span className="env" aria-hidden="true">
                <span className="env-back" />
                <span className="env-peek">
                  {quote ? (
                    <span className="env-peek-text" aria-hidden="true">
                      {message}
                    </span>
                  ) : null}
                </span>
                <span className="fold fold-left" />
                <span className="fold fold-right" />
                <span className="fold fold-bottom" />
                <span className={flapOpen ? "flap is-open" : "flap"}>
                  <span className="flap-face flap-out" />
                  <span className="flap-face flap-in" />
                </span>
              </span>
            </button>
          </div>
        )}

        <div className="letter-layer" aria-hidden={phase !== "open"}>
          <article
            className="letter"
            data-size={sizeOf(message)}
            aria-label={text.letter}
            aria-live="polite"
          >
            {quote ? (
              <>
                <span className="mark" aria-hidden="true">
                  “
                </span>
                <p className="quote-text">{message}</p>
                {quote.author ? <p className="author">{quote.author}</p> : null}
              </>
            ) : null}
          </article>
          <div className="letter-actions">
            <button type="button" className="next-btn" onClick={openNext} tabIndex={phase === "open" ? 0 : -1}>
              {text.next}
            </button>
            <button
              type="button"
              className={musicMuted ? "music-btn is-muted" : "music-btn"}
              onClick={toggleMusic}
              aria-label={musicMuted ? text.musicUnmute : text.musicMute}
              aria-pressed={musicMuted}
              title={musicMuted ? text.musicUnmute : text.musicMute}
              tabIndex={phase === "open" ? 0 : -1}
            >
              {musicMuted ? <VolumeX strokeWidth={1.9} /> : <Volume2 strokeWidth={1.9} />}
            </button>
            <button
              type="button"
              className={shareNote === text.shareDone ? "share-btn is-done" : "share-btn"}
              onClick={() => void handleShare()}
              disabled={sharing}
              aria-label={text.share}
              title={text.share}
              tabIndex={phase === "open" ? 0 : -1}
            >
              {shareNote === text.shareDone ? <Check strokeWidth={2.2} /> : <Share2 strokeWidth={1.9} />}
            </button>
          </div>
          {shareNote ? (
            <p className="share-note" role="status">
              {shareNote}
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
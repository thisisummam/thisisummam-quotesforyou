import { ArrowLeft, Check, History, Moon, Search, Share2, Sun, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { audio } from "@/lib/audio-bus";
import { copy, type Lang } from "@/lib/i18n";
import { loadBag, takeNext, type Bag } from "@/lib/quote-bag";
import {
  addQuoteHistory,
  clearQuoteHistory,
  loadQuoteHistory,
  removeQuoteHistory,
  type QuoteHistoryEntry,
} from "@/lib/quote-history";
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

function formatHistoryTime(ts: number, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

export function Experience() {
  const envHitRef = useRef<HTMLButtonElement | null>(null);
  const themeBtnRef = useRef<HTMLButtonElement | null>(null);
  const themeTransitionRef = useRef<{ skipTransition?: () => void } | null>(null);
  const themeWaveTimerRef = useRef<number | null>(null);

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
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const [history, setHistory] = useState<QuoteHistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [historyShareId, setHistoryShareId] = useState<number | null>(null);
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
    setTheme(storedTheme);
    setLang(storedLang);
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
        setHistory(loadQuoteHistory(data.length));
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
      if (themeWaveTimerRef.current != null) window.clearTimeout(themeWaveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== "entering") return;
    const id = window.setTimeout(() => setPhase("idle"), motionMs(1150));
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (!historyOpen) {
      setConfirmClear(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        audio.unlock();
        audio.playClick();
        setHistoryOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [historyOpen]);

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history
      .map((entry) => {
        const item = quotes[entry.id];
        if (!item) return null;
        const body = lang === "id" ? item.id || item.en : item.en;
        if (
          q &&
          !body.toLowerCase().includes(q) &&
          !item.en.toLowerCase().includes(q) &&
          !item.id.toLowerCase().includes(q) &&
          !item.author.toLowerCase().includes(q)
        ) {
          return null;
        }
        return { entry, item, body };
      })
      .filter((x): x is { entry: QuoteHistoryEntry; item: QuoteRecord; body: string } => x !== null);
  }, [history, quotes, lang, historyQuery]);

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
    const next: Theme = theme === "dark" ? "light" : "dark";

    const commitTheme = () => {
      setTheme(next);
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    };

    if (typeof window === "undefined") {
      commitTheme();
      return;
    }

    const root = document.documentElement;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const btn = themeBtnRef.current;
    const rect = btn?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
    const y = rect ? rect.top + rect.height / 2 : 36;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const feather = Math.max(180, Math.round(endRadius * 0.28));

    root.style.setProperty("--theme-x", `${x.toFixed(1)}px`);
    root.style.setProperty("--theme-y", `${y.toFixed(1)}px`);
    root.style.setProperty("--theme-end-radius", `${Math.ceil(endRadius)}px`);
    root.style.setProperty("--theme-feather", `${feather}px`);

    const docWithTransition = document as Document & {
      startViewTransition?: (callback: () => void) => {
        finished: Promise<void>;
        skipTransition?: () => void;
      };
    };

    if (prefersReduced) {
      commitTheme();
      return;
    }

    if (typeof docWithTransition.startViewTransition === "function") {
      themeTransitionRef.current?.skipTransition?.();
      root.classList.add("is-theme-transitioning");
      root.dataset.themeDirection = next === "light" ? "to-light" : "to-dark";

      const transition = docWithTransition.startViewTransition(() => {
        flushSync(() => {
          commitTheme();
        });
      });

      themeTransitionRef.current = transition;
      void transition.finished.finally(() => {
        if (themeTransitionRef.current === transition) {
          themeTransitionRef.current = null;
          root.classList.remove("is-theme-transitioning");
          delete root.dataset.themeDirection;
        }
      });
      return;
    }

    // Fallback halus untuk browser tanpa View Transitions API
    if (themeWaveTimerRef.current != null) {
      window.clearTimeout(themeWaveTimerRef.current);
      themeWaveTimerRef.current = null;
    }
    const existingWave = document.querySelector(".theme-wave-fallback");
    existingWave?.remove();

    const wave = document.createElement("div");
    wave.className = `theme-wave-fallback is-${next}`;
    wave.style.setProperty("--theme-x", `${x.toFixed(1)}px`);
    wave.style.setProperty("--theme-y", `${y.toFixed(1)}px`);
    wave.style.setProperty("--theme-end-radius", `${Math.ceil(endRadius)}px`);
    document.body.appendChild(wave);

    window.requestAnimationFrame(() => {
      wave.classList.add("is-active");
    });

    themeWaveTimerRef.current = window.setTimeout(() => {
      commitTheme();
      wave.classList.add("is-fading");
      themeWaveTimerRef.current = window.setTimeout(() => {
        wave.remove();
        themeWaveTimerRef.current = null;
      }, 420);
    }, 320);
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
  setHistory((prev) => addQuoteHistory(prev, drawn.id));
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
  audio.playClose();
  setShareNote(null);
  setPhase("closing");
  later(() => {
    setPhase("idle");
    setCurrent(null);
    lockRef.current = false;
  }, motionMs(1280));
}

  function openHistoryView() {
    audio.unlock();
    audio.playClick();
    setConfirmClear(false);
    setHistoryOpen(true);
  }

  function closeHistoryView() {
    audio.unlock();
    audio.playClick();
    setConfirmClear(false);
    setHistoryOpen(false);
  }

  function handleRemoveHistoryItem(id: number) {
    audio.unlock();
    audio.playClick();
    setHistory((prev) => removeQuoteHistory(prev, id));
  }

  function handleClearHistoryClick() {
    audio.unlock();
    audio.playClick();
    if (!confirmClear) {
      setConfirmClear(true);
      later(() => setConfirmClear(false), 3500);
      return;
    }
    setHistory(clearQuoteHistory());
    setConfirmClear(false);
  }

  async function handleShareFromHistory(id: number, item: QuoteRecord, body: string) {
    if (historyShareId != null) return;
    audio.unlock();
    audio.playClick();
    setHistoryShareId(id);
    try {
      await shareQuoteCard({
        quote: body,
        author: item.author || undefined,
        theme,
        lang,
      });
    } catch {
      // Ignore share errors in history modal
    } finally {
      setHistoryShareId(null);
    }
  }

  return (
    <div className={`world is-${phase}${historyOpen ? " is-history-open" : ""}`}>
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
          <button
            type="button"
            className={historyOpen ? "history-toggle-btn is-active" : "history-toggle-btn"}
            onClick={openHistoryView}
            aria-label={text.historyTitle}
            title={text.historyTitle}
          >
            <History size={16} strokeWidth={2} aria-hidden="true" />
            <span className="history-toggle-label">{text.history}</span>
            {history.length > 0 ? (
              <span className="history-badge" aria-hidden="true">
                {history.length > 99 ? "99+" : history.length}
              </span>
            ) : null}
          </button>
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
            ref={themeBtnRef}
            type="button"
            className="theme-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? text.themeToLight : text.themeToDark}
          >
            <span className="theme-icon-wrap" aria-hidden="true">
              <Moon className="theme-icon theme-icon-moon" strokeWidth={1.75} />
              <Sun className="theme-icon theme-icon-sun" strokeWidth={1.75} />
            </span>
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

      {historyOpen ? (
        <section
          className="history-view"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-view-title"
        >
          <div className="history-shell">
            <header className="history-header">
              <div className="history-heading">
                <h2 id="history-view-title" className="history-title">
                  {text.historyTitle}
                </h2>
                <p className="history-count">{text.historyCount(history.length)}</p>
              </div>
              <div className="history-header-actions">
                {history.length > 0 ? (
                  <button
                    type="button"
                    className={confirmClear ? "history-clear-btn is-confirm" : "history-clear-btn"}
                    onClick={handleClearHistoryClick}
                  >
                    <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                    <span>{confirmClear ? text.historyClearConfirm : text.historyClear}</span>
                  </button>
                ) : null}
                <button type="button" className="history-back-btn" onClick={closeHistoryView}>
                  <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{text.historyBack}</span>
                </button>
              </div>
            </header>

            {history.length > 0 ? (
              <div className="history-search-wrap">
                <Search size={16} strokeWidth={2} className="history-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="history-search-input"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder={text.historySearch}
                  aria-label={text.historySearch}
                />
              </div>
            ) : null}

            <div className="history-list-wrap">
              {history.length === 0 ? (
                <div className="history-empty">
                  <History size={28} strokeWidth={1.6} aria-hidden="true" />
                  <p>{text.historyEmpty}</p>
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="history-empty">
                  <Search size={24} strokeWidth={1.6} aria-hidden="true" />
                  <p>{text.historyNoMatch}</p>
                </div>
              ) : (
                <ul className="history-list">
                  {filteredHistory.map(({ entry, item, body }) => (
                    <li key={entry.id} className="history-card">
                      <p className="history-card-quote">“{body}”</p>
                      <div className="history-card-meta">
                        <div className="history-card-info">
                          {item.author ? (
                            <span className="history-card-author">{item.author}</span>
                          ) : null}
                          <time className="history-card-time" dateTime={new Date(entry.ts).toISOString()}>
                            {formatHistoryTime(entry.ts, lang)}
                          </time>
                        </div>
                        <div className="history-card-actions">
                          <button
                            type="button"
                            className="history-icon-btn"
                            onClick={() => void handleShareFromHistory(entry.id, item, body)}
                            disabled={historyShareId === entry.id}
                            aria-label={text.share}
                            title={text.share}
                          >
                            <Share2 size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="history-icon-btn is-danger"
                            onClick={() => handleRemoveHistoryItem(entry.id)}
                            aria-label={text.historyRemoveItem}
                            title={text.historyRemoveItem}
                          >
                            <X size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
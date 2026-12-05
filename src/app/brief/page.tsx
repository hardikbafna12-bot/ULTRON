"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  ExternalLink,
  Loader2,
  Plus,
  ShieldAlert,
  Sunrise,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
  Video,
} from "lucide-react";
import { loadWatchlist, saveWatchlist } from "@/lib/memory-client";
import { speakWithUltron, stopUltronSpeech } from "@/lib/voice-client";
import type { MorningBriefResponse, WatchlistStock } from "@/types/ultron";

export default function MorningBriefPage() {
  const [watchlist, setWatchlist] = useState<WatchlistStock[]>([]);
  const [newTicker, setNewTicker] = useState("");
  const [newName, setNewName] = useState("");
  const [loading, setLoading] = useState(false);
  const [brief, setBrief] = useState<MorningBriefResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setWatchlist(loadWatchlist());
    });
    return () => {
      cancelAnimationFrame(raf);
      stopUltronSpeech();
    };
  }, []);

  function addStock(e: React.FormEvent) {
    e.preventDefault();
    const sym = newTicker.trim().toUpperCase();
    if (!sym) return;
    const next = [...watchlist, { symbol: sym, name: newName.trim() || sym }];
    setWatchlist(next);
    saveWatchlist(next);
    setNewTicker("");
    setNewName("");
  }

  function removeStock(sym: string) {
    const next = watchlist.filter((w) => w.symbol !== sym);
    setWatchlist(next);
    saveWatchlist(next);
  }

  async function runMorningBrief() {
    setLoading(true);
    setError(null);
    stopUltronSpeech();
    setSpeaking(false);

    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch("/api/morning-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlist,
          timeZone,
          nowIso: new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to generate Morning Brief.");
      }
      setBrief(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate Morning Brief.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleSpeakBrief() {
    if (!brief) return;
    if (speaking) {
      stopUltronSpeech();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    await speakWithUltron(brief.spokenSummary, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
            <Sunrise className="h-6 w-6 text-cyan-400" />
            Pre-Market Morning Brief
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            One tap for today&apos;s Calendar, YouTube pulse, and live Google Search-grounded watchlist news.
          </p>
        </div>

        <button
          type="button"
          onClick={runMorningBrief}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff3046] to-[#d91e36] px-6 py-3 text-sm font-semibold text-white shadow-[0_0_26px_rgba(255,48,70,0.45)] hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Scanning Markets &amp; Feeds...
            </>
          ) : (
            <>
              <Sunrise className="h-4 w-4" />
              Generate Morning Brief
            </>
          )}
        </button>
      </div>

      {/* Mandatory Disclaimer Banner */}
      <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          <strong className="text-amber-100">Notice:</strong> General info, not investment advice. Always verify market data before trading.
        </span>
      </div>

      {/* Watchlist Editor */}
      <section className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-300">
            <TrendingUp className="h-4 w-4" />
            Watchlist Tickers
          </h2>
          <span className="font-mono text-[10px] text-zinc-500">{watchlist.length} TRACKED</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {watchlist.map((item) => (
            <span
              key={item.symbol}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100"
            >
              <span className="font-mono font-semibold">{item.symbol}</span>
              <span className="text-cyan-200/70">{item.name}</span>
              <button
                type="button"
                onClick={() => removeStock(item.symbol)}
                className="hover:text-[#ff3046] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>

        <form onSubmit={addStock} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            value={newTicker}
            onChange={(e) => setNewTicker(e.target.value)}
            placeholder="Symbol (e.g. INFY.NS, AAPL)"
            className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Label (optional)"
            className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs text-zinc-200 hover:border-cyan-400/50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </section>

      {error && (
        <div className="rounded-2xl border border-[#ff3046]/40 bg-[#ff3046]/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {brief && (
        <div className="space-y-4">
          {/* Speak Header */}
          <div className="flex items-center justify-between rounded-2xl border border-cyan-400/30 bg-[#080e16] px-4 py-3">
            <div>
              <p className="font-mono text-[11px] text-cyan-300">{brief.dateLabel}</p>
              <p className="text-sm font-semibold text-white">ULTRON Executive Briefing</p>
            </div>
            <button
              type="button"
              onClick={toggleSpeakBrief}
              className="flex items-center gap-2 rounded-xl border border-[#ff3046]/50 bg-[#ff3046]/20 px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff3046]/35 transition cursor-pointer"
            >
              {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {speaking ? "Stop Voice" : "Read Aloud"}
            </button>
          </div>

          {/* Calendar & YouTube Pulse Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-4 space-y-2">
              <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-300">
                <Calendar className="h-4 w-4" />
                Today&apos;s Calendar
              </h3>
              <p className="text-xs text-zinc-400">{brief.calendarStatus}</p>
              {brief.calendarEvents.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {brief.calendarEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between text-xs border-b border-white/5 pb-1"
                    >
                      <span className="text-zinc-100">{ev.summary}</span>
                      <span className="font-mono text-cyan-300">
                        {new Date(ev.start).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-4 space-y-2">
              <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#ff3046]">
                <Video className="h-4 w-4" />
                YouTube Channel Pulse
              </h3>
              <p className="text-xs text-zinc-400">{brief.youtubeStatus}</p>
              {brief.youtubeStats && (
                <div className="grid grid-cols-3 gap-2 pt-2">
                  <div className="rounded-xl bg-black/50 p-2.5 border border-white/5">
                    <p className="font-mono text-[10px] text-zinc-500">SUBS</p>
                    <p className="text-sm font-bold text-white">
                      {Number(brief.youtubeStats.subscriberCount).toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl bg-black/50 p-2.5 border border-white/5">
                    <p className="font-mono text-[10px] text-zinc-500">VIEWS</p>
                    <p className="text-sm font-bold text-white">
                      {Number(brief.youtubeStats.viewCount).toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl bg-black/50 p-2.5 border border-white/5">
                    <p className="font-mono text-[10px] text-zinc-500">VIDEOS</p>
                    <p className="text-sm font-bold text-white">
                      {Number(brief.youtubeStats.videoCount).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Grounded Market Brief */}
          <div className="rounded-2xl border border-[#ff3046]/35 bg-gradient-to-br from-[#14070b] to-[#080b11] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs uppercase tracking-widest text-[#ff3046]">
                Watchlist Market &amp; News Brief (Google Search Grounded)
              </h3>
              <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-mono text-amber-200">
                {brief.disclaimer}
              </span>
            </div>

            <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
              {brief.marketBrief}
            </div>

            {brief.sources.length > 0 && (
              <div className="border-t border-white/10 pt-3">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  Search Grounding Sources
                </p>
                <div className="flex flex-wrap gap-2">
                  {brief.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-[11px] text-cyan-300 hover:border-cyan-400"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span className="max-w-[200px] truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <p className="border-t border-white/10 pt-2 font-mono text-[11px] text-amber-300/90">
              Disclaimer: {brief.disclaimer}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

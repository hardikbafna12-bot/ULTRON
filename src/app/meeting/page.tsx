"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BrainCircuit,
  CheckCircle2,
  Loader2,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import { loadMemories, upsertExtractedMemories } from "@/lib/memory-client";
import {
  getSpeechRecognitionCtor,
  speakWithUltron,
  SpeechRecognitionLike,
  stopUltronSpeech,
} from "@/lib/voice-client";
import type { MeetingSummaryResponse } from "@/types/ultron";

export default function MeetingModePage() {
  const [listening, setListening] = useState(false);
  const [paused, setPaused] = useState(false);
  const [lang, setLang] = useState<"en-IN" | "en-US" | "hi-IN">("en-IN");
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<MeetingSummaryResponse | null>(null);
  const [savedToMemory, setSavedToMemory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const startRecognizerRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!listening || paused) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [listening, paused]);

  const stopRecognizer = useCallback(() => {
    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      stopRecognizer();
      stopUltronSpeech();
    };
  }, [stopRecognizer]);

  const startRecognizer = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError("Web Speech API is not supported in this browser. You can paste meeting notes below.");
      activeRef.current = false;
      setListening(false);
      return;
    }

    stopRecognizer();
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;

    rec.onresult = (event) => {
      let interimChunk = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || "";
        if (res.isFinal) {
          finalChunk += txt + " ";
        } else {
          interimChunk += txt;
        }
      }
      setInterim(interimChunk);
      if (finalChunk.trim()) {
        const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        setTranscript((prev) => `${prev}${prev ? "\n" : ""}[${stamp}] ${finalChunk.trim()}`);
        setInterim("");
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setError("Microphone permission denied.");
        activeRef.current = false;
        setListening(false);
      }
    };

    rec.onend = () => {
      recRef.current = null;
      if (activeRef.current && !pausedRef.current) {
        setTimeout(() => {
          if (activeRef.current && !pausedRef.current) {
            startRecognizerRef.current();
          }
        }, 250);
      }
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore
    }
  }, [lang, stopRecognizer]);

  useEffect(() => {
    startRecognizerRef.current = startRecognizer;
  }, [startRecognizer]);

  function handleStart() {
    setError(null);
    setSummary(null);
    setSavedToMemory(false);
    activeRef.current = true;
    pausedRef.current = false;
    setListening(true);
    setPaused(false);
    startRecognizer();
  }

  function handleTogglePause() {
    if (!listening) return;
    if (paused) {
      pausedRef.current = false;
      setPaused(false);
      startRecognizer();
    } else {
      pausedRef.current = true;
      setPaused(true);
      stopRecognizer();
    }
  }

  async function handleEndAndSummarize() {
    activeRef.current = false;
    pausedRef.current = false;
    setListening(false);
    setPaused(false);
    stopRecognizer();

    const fullText = `${transcript}${interim ? `\n${interim}` : ""}`.trim();
    setInterim("");
    if (fullText.length < 10) {
      setError("Capture or enter a bit more conversation before summarizing, Boss.");
      return;
    }

    setSummarizing(true);
    setError(null);

    try {
      const existingMemories = loadMemories();
      const res = await fetch("/api/meeting/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: fullText,
          memories: existingMemories.slice(0, 15),
          nowIso: new Date().toISOString(),
        }),
      });
      const data: MeetingSummaryResponse & { error?: string } = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to summarize meeting.");
      }

      setSummary(data);

      // Save meeting summary & action items directly into Memory Matrix
      const toSave: Array<{ category: "meeting" | "task"; content: string }> = [
        {
          category: "meeting",
          content: `${data.title}: ${data.memoryNote}`,
        },
        ...data.actionItems.slice(0, 5).map((item) => ({
          category: "task" as const,
          content: `${item.task}${item.owner ? ` (Owner: ${item.owner})` : ""}${
            item.due ? ` [Due: ${item.due}]` : ""
          }`,
        })),
      ];

      upsertExtractedMemories(existingMemories, toSave, "meeting");
      setSavedToMemory(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Summarization failed.");
    } finally {
      setSummarizing(false);
    }
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
            <Users className="h-6 w-6 text-[#ff3046]" />
            Meeting Mode
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Place your phone or laptop near speaker audio. ULTRON transcribes, extracts action items, and saves to Memory.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as "en-IN" | "en-US" | "hi-IN")}
            className="rounded-xl border border-white/15 bg-[#0a0d13] px-3 py-2 text-xs text-zinc-200"
          >
            <option value="en-IN">EN + Hinglish (en-IN)</option>
            <option value="en-US">English (en-US)</option>
            <option value="hi-IN">Hindi (hi-IN)</option>
          </select>
          <span className="rounded-xl border border-white/10 bg-black px-3 py-2 font-mono text-xs text-cyan-300">
            {mm}:{ss}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#090c12]/90 p-4">
        {!listening ? (
          <button
            type="button"
            onClick={handleStart}
            className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(255,48,70,0.45)] hover:bg-[#ff4559] transition cursor-pointer"
          >
            <Mic className="h-4 w-4" />
            Start Listening to Meeting
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleTogglePause}
              className="flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 cursor-pointer"
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              onClick={handleEndAndSummarize}
              disabled={summarizing}
              className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(255,48,70,0.5)] cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" />
              End &amp; Summarize
            </button>
          </>
        )}

        {!listening && transcript.trim().length > 10 && (
          <button
            type="button"
            onClick={handleEndAndSummarize}
            disabled={summarizing}
            className="flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/25 cursor-pointer"
          >
            {summarizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <BrainCircuit className="h-4 w-4" />}
            Summarize &amp; Save to Memory
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setTranscript("");
            setInterim("");
            setElapsedSec(0);
            setSummary(null);
            setSavedToMemory(false);
          }}
          className="ml-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-zinc-400 hover:text-red-400 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Live Transcript Box */}
      <div className="rounded-2xl border border-white/10 bg-[#07090e] p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-wider text-zinc-400">
            Live Transcript {listening && !paused ? "· RECORDING" : ""}
          </span>
          {listening && !paused && (
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff3046] animate-ping" />
          )}
        </div>
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={9}
          placeholder="Transcript appears here automatically while listening on speaker (or paste/edit meeting notes here)..."
          className="w-full rounded-xl border border-white/10 bg-black/60 p-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-400 focus:outline-none"
        />
        {interim && (
          <p className="text-xs italic text-cyan-300/80">Live: {interim}</p>
        )}
      </div>

      {/* Summary Output */}
      {summarizing && (
        <div className="flex items-center gap-3 rounded-2xl border border-cyan-400/30 bg-cyan-400/10 p-4 text-sm text-cyan-200">
          <Loader2 className="h-5 w-5 animate-spin" />
          Distilling decisions &amp; action items into Memory Matrix...
        </div>
      )}

      {summary && (
        <div className="rounded-2xl border border-[#ff3046]/35 bg-gradient-to-br from-[#14070b] to-[#080b11] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">{summary.title}</h2>
              {savedToMemory && (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-cyan-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Summary &amp; action items saved to ULTRON Memory
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => speakWithUltron(summary.spokenSummary)}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 cursor-pointer self-start"
            >
              <Volume2 className="h-4 w-4" />
              Speak Summary
            </button>
          </div>

          <p className="text-sm leading-relaxed text-zinc-200">{summary.summary}</p>

          {summary.decisions.length > 0 && (
            <div>
              <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-2">
                Key Decisions
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-zinc-300">
                {summary.decisions.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.actionItems.length > 0 && (
            <div>
              <h3 className="font-mono text-xs uppercase tracking-wider text-[#ff3046] mb-2">
                Action Items
              </h3>
              <div className="space-y-2">
                {summary.actionItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <span>{item.task}</span>
                    <span className="font-mono text-[11px] text-cyan-300">
                      {[item.owner, item.due].filter(Boolean).join(" · ") || "Assigned"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

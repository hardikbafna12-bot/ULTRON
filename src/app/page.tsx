"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  Calendar,
  Ear,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Sunrise,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Video,
} from "lucide-react";
import { CoreState, UltronCore } from "@/components/UltronCore";
import {
  loadChatHistory,
  loadMemories,
  saveChatHistory,
  selectRelevantMemories,
  upsertExtractedMemories,
} from "@/lib/memory-client";
import {
  getSpeechRecognitionCtor,
  playWakeChime,
  redirectToUrl,
  speakWithUltron,
  SpeechRecognitionLike,
  stopUltronSpeech,
} from "@/lib/voice-client";
import type { ChatMessage, HealthStatus, MemoryItem } from "@/types/ultron";

type SpeechLang = "en-IN" | "en-US" | "hi-IN";

export default function UltronHomePage() {
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [lang, setLang] = useState<SpeechLang>("en-IN");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [wakeMode, setWakeMode] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [bannerNote, setBannerNote] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeModeRef = useRef(false);
  const isListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const awaitingWakeCommandRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const startVoiceSessionRef = useRef<(mode: "direct" | "wake") => void>(() => {});

  useEffect(() => {
    wakeModeRef.current = wakeMode;
  }, [wakeMode]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setMemories(loadMemories());
      const storedHistory = loadChatHistory();
      if (storedHistory.length > 0) {
        setMessages(storedHistory);
      } else {
        setMessages([
          {
            id: "welcome",
            role: "ultron",
            text: 'Neural core online, Boss. Tap the mic or enable "Hey Ultron" whenever you are ready.',
            timestamp: new Date().toISOString(),
          },
        ]);
      }
      setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    });

    fetch("/api/health")
      .then((r) => r.json())
      .then((h: HealthStatus) => setHealth(h))
      .catch(() => {});

    return () => {
      cancelAnimationFrame(raf);
      stopUltronSpeech();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimText]);

  const stopRecognition = useCallback(() => {
    isListeningRef.current = false;
    awaitingWakeCommandRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const speakReply = useCallback(
    async (text: string) => {
      if (!autoSpeak) return;
      isSpeakingRef.current = true;
      // Pause wake listener while Ultron speaks so it does not hear itself
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }

      setCoreState("speaking");
      await speakWithUltron(text, {
        onStart: () => setCoreState("speaking"),
        onAmplitude: (lvl) => setAudioLevel(lvl),
        onFallbackNote: (note) => setBannerNote(note),
        onEnd: () => {
          isSpeakingRef.current = false;
          setAudioLevel(0);
          setCoreState(wakeModeRef.current ? "wake" : "idle");
        },
      });
    },
    [autoSpeak]
  );

  const sendToUltron = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      stopUltronSpeech();
      setInterimText("");
      setInputText("");
      setBannerNote(null);

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      saveChatHistory(nextHistory);
      setCoreState("thinking");

      try {
        const currentMemories = loadMemories();
        const relevant = selectRelevantMemories(currentMemories, text);
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
            memories: relevant,
            nowIso: new Date().toISOString(),
            timeZone,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Ultron brain error.");
        }

        const extracted = Array.isArray(data.newMemories) ? data.newMemories : [];
        let savedList = extracted;
        if (extracted.length > 0) {
          const { updated, added } = upsertExtractedMemories(currentMemories, extracted, "auto");
          setMemories(updated);
          savedList = added.map((a) => ({ category: a.category, content: a.content }));
        }

        const ultronMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: "ultron",
          text: data.reply,
          timestamp: new Date().toISOString(),
          memoriesSaved: savedList.length > 0 ? savedList : undefined,
          actionCard: data.actionCard,
        };

        const updatedMsgs = [...nextHistory, ultronMsg];
        setMessages(updatedMsgs);
        saveChatHistory(updatedMsgs);

        await speakReply(data.reply);
      } catch (err) {
        const errText =
          err instanceof Error
            ? err.message
            : "Connection glitch, Boss. Check your API keys in .env.local.";
        const errMsg: ChatMessage = {
          id: `e-${Date.now()}`,
          role: "ultron",
          text: errText,
          timestamp: new Date().toISOString(),
        };
        const updatedMsgs = [...nextHistory, errMsg];
        setMessages(updatedMsgs);
        saveChatHistory(updatedMsgs);
        setCoreState(wakeModeRef.current ? "wake" : "idle");
      }
    },
    [messages, speakReply]
  );

  const startVoiceSession = useCallback(
    (mode: "direct" | "wake") => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setSpeechSupported(false);
        setBannerNote("Web Speech API is unavailable in this browser. Use Chrome/Edge or type below.");
        return;
      }

      stopRecognition();
      stopUltronSpeech();

      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = mode === "wake";

      isListeningRef.current = mode === "direct";
      awaitingWakeCommandRef.current = false;

      if (mode === "direct") {
        setCoreState("listening");
      } else {
        setCoreState("wake");
      }

      rec.onresult = (event) => {
        let interim = "";
        let finalChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || "";
          if (result.isFinal) {
            finalChunk += transcript + " ";
          } else {
            interim += transcript;
          }
        }

        if (mode === "direct") {
          setInterimText(interim || finalChunk);
          if (finalChunk.trim()) {
            const cmd = finalChunk.trim();
            stopRecognition();
            sendToUltron(cmd);
          }
          return;
        }

        // Wake phrase mode ("Hey Ultron")
        const combined = (finalChunk || interim).trim();
        const lower = combined.toLowerCase();
        const wakeMatch = lower.match(/\b(?:hey\s+)?ultron\b[\s,.:;-]*(.*)/i);

        if (awaitingWakeCommandRef.current) {
          setInterimText(combined);
          if (finalChunk.trim()) {
            awaitingWakeCommandRef.current = false;
            setInterimText("");
            sendToUltron(finalChunk.trim());
          }
        } else if (wakeMatch) {
          const trailing = (wakeMatch[1] || "").trim();
          if (finalChunk.trim()) {
            playWakeChime();
            if (trailing.length >= 2) {
              setInterimText("");
              sendToUltron(trailing);
            } else {
              awaitingWakeCommandRef.current = true;
              setCoreState("listening");
              setInterimText("Yes Boss, listening...");
            }
          } else {
            setCoreState("listening");
            setInterimText(combined);
          }
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setBannerNote("Microphone permission denied. Allow mic access in browser settings.");
          setWakeMode(false);
          wakeModeRef.current = false;
          isListeningRef.current = false;
          setCoreState("idle");
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (wakeModeRef.current && !isSpeakingRef.current) {
          setTimeout(() => {
            if (wakeModeRef.current && !isSpeakingRef.current && !recognitionRef.current) {
              startVoiceSessionRef.current("wake");
            }
          }, 260);
        } else if (isListeningRef.current) {
          isListeningRef.current = false;
          setInterimText("");
          setCoreState("idle");
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        // Ignore duplicate start race
      }
    },
    [lang, sendToUltron, stopRecognition]
  );

  useEffect(() => {
    startVoiceSessionRef.current = startVoiceSession;
  }, [startVoiceSession]);

  // Restart wake listener automatically after Ultron finishes speaking
  useEffect(() => {
    if (wakeMode && coreState === "wake" && !recognitionRef.current && !isSpeakingRef.current) {
      const raf = requestAnimationFrame(() => {
        startVoiceSessionRef.current("wake");
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [wakeMode, coreState]);

  function handleMicButton() {
    if (coreState === "speaking") {
      stopUltronSpeech();
      setAudioLevel(0);
      setCoreState(wakeMode ? "wake" : "idle");
      return;
    }

    if (coreState === "listening") {
      stopRecognition();
      if (interimText.trim() && interimText !== "Yes Boss, listening...") {
        sendToUltron(interimText.trim());
      } else {
        setInterimText("");
        setCoreState(wakeMode ? "wake" : "idle");
      }
      return;
    }

    startVoiceSession("direct");
  }

  function toggleWakeMode() {
    if (wakeMode) {
      setWakeMode(false);
      wakeModeRef.current = false;
      stopRecognition();
      setInterimText("");
      setCoreState("idle");
    } else {
      setWakeMode(true);
      wakeModeRef.current = true;
      startVoiceSession("wake");
    }
  }

  async function handleBookDraft(msgId: string, draft: NonNullable<ChatMessage["actionCard"]>["draft"]) {
    if (!draft) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    const res = await fetch("/api/google/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...draft, timeZone }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.needsCalendarWriteScope) {
        redirectToUrl("/api/auth/google?upgrade=calendar_write&returnTo=/");
        return;
      }
      setBannerNote(data.error || "Could not create event.");
      return;
    }

    setMessages((prev) => {
      const next = prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              actionCard: {
                type: "calendar_created" as const,
                title: "Meeting Scheduled",
                event: data.event,
              },
            }
          : m
      );
      saveChatHistory(next);
      return next;
    });
  }

  function clearHistory() {
    const fresh: ChatMessage[] = [
      {
        id: `reset-${Date.now()}`,
        role: "ultron",
        text: "Chat log purged, Boss. Memory matrix remains intact.",
        timestamp: new Date().toISOString(),
      },
    ];
    setMessages(fresh);
    saveChatHistory(fresh);
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center px-4 pt-4 pb-8">
      {/* Config Warnings (if env keys not set yet) */}
      {health && (!health.geminiConfigured || !health.elevenLabsConfigured) && (
        <div className="mb-4 w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-100">Environment setup needed in .env.local</p>
            <p className="text-amber-200/80">
              {!health.geminiConfigured && "• GEMINI_API_KEY is missing (AI brain disabled). "}
              {!health.elevenLabsConfigured &&
                "• ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID missing (using browser speech fallback)."}
            </p>
          </div>
        </div>
      )}

      {bannerNote && (
        <div className="mb-3 w-full rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-xs text-cyan-200 flex items-center justify-between">
          <span>{bannerNote}</span>
          <button
            onClick={() => setBannerNote(null)}
            className="text-cyan-300 hover:text-white font-mono text-[10px] ml-3 cursor-pointer"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* Center Glowing Red Core */}
      <section className="flex flex-col items-center justify-center py-2">
        <UltronCore state={coreState} audioLevel={audioLevel} onClick={handleMicButton} />

        {/* Live Transcript Preview */}
        {interimText && (
          <div className="mt-3 max-w-md rounded-full border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-1.5 text-center text-xs text-red-100 backdrop-blur">
            “{interimText}”
          </div>
        )}

        {/* Big Mic Button + Voice Controls */}
        <div className="mt-5 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleMicButton}
            disabled={!speechSupported && coreState !== "speaking"}
            className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all duration-200 cursor-pointer ${
              coreState === "listening"
                ? "border-[#ff3046] bg-[#ff3046] text-white shadow-[0_0_40px_rgba(255,48,70,0.85)] scale-105"
                : coreState === "speaking"
                ? "border-cyan-400 bg-cyan-500/20 text-cyan-200 shadow-[0_0_32px_rgba(0,240,255,0.55)]"
                : "border-[#ff3046]/70 bg-[#12060a] text-[#ff3046] shadow-[0_0_26px_rgba(255,48,70,0.38)] hover:border-[#ff3046] hover:bg-[#ff3046]/20 hover:text-white"
            }`}
            aria-label={coreState === "listening" ? "Stop listening" : "Talk to Ultron"}
          >
            {coreState === "listening" ? (
              <MicOff className="h-8 w-8" />
            ) : coreState === "speaking" ? (
              <VolumeX className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>

          {/* Voice Control Strip */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={toggleWakeMode}
              disabled={!speechSupported}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                wakeMode
                  ? "border-cyan-400 bg-cyan-400/20 text-cyan-200 shadow-[0_0_16px_rgba(0,240,255,0.3)]"
                  : "border-white/15 bg-white/5 text-zinc-400 hover:text-white"
              }`}
            >
              <Ear className="h-3.5 w-3.5" />
              {wakeMode ? 'Wake ON: "Hey Ultron"' : 'Wake: "Hey Ultron"'}
            </button>

            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as SpeechLang)}
              aria-label="Speech language"
              className="rounded-full border border-white/15 bg-[#0c0f15] px-3 py-1.5 text-xs text-zinc-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="en-IN">EN + Hinglish (en-IN)</option>
              <option value="en-US">English (en-US)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopUltronSpeech();
                setAutoSpeak((v) => !v);
              }}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                autoSpeak
                  ? "border-[#ff3046]/40 bg-[#ff3046]/15 text-red-200"
                  : "border-white/15 bg-white/5 text-zinc-400"
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {autoSpeak ? "Voice Reply ON" : "Muted"}
            </button>
          </div>
        </div>
      </section>

      {/* Quick Command & Mode Shortcuts */}
      <section className="mt-4 grid w-full grid-cols-2 sm:grid-cols-4 gap-2">
        <Link
          href="/brief"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-cyan-400/50 hover:bg-cyan-400/10 transition"
        >
          <Sunrise className="h-4 w-4 text-cyan-400" />
          Morning Brief
        </Link>
        <Link
          href="/meeting"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-[#ff3046]/50 hover:bg-[#ff3046]/10 transition"
        >
          <Users className="h-4 w-4 text-[#ff3046]" />
          Meeting Mode
        </Link>
        <button
          type="button"
          onClick={() => sendToUltron("What is on my calendar today?")}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-cyan-400/50 hover:bg-cyan-400/10 transition cursor-pointer"
        >
          <Calendar className="h-4 w-4 text-cyan-400" />
          Today&apos;s Meetings
        </button>
        <button
          type="button"
          onClick={() => sendToUltron("Give me my YouTube channel stats and latest video update")}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-[#ff3046]/50 hover:bg-[#ff3046]/10 transition cursor-pointer"
        >
          <Video className="h-4 w-4 text-[#ff3046]" />
          YouTube Pulse
        </button>
      </section>

      {/* Text Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendToUltron(inputText);
        }}
        className="mt-4 flex w-full items-center gap-2 rounded-2xl border border-white/15 bg-[#0a0d13]/90 p-2 focus-within:border-[#ff3046]/60 focus-within:shadow-[0_0_24px_rgba(255,48,70,0.2)] transition"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder='Ask ULTRON anything... (e.g. "meeting kal 4 baje set karo")'
          className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || coreState === "thinking"}
          className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(255,48,70,0.5)] hover:bg-[#ff465a] disabled:opacity-40 transition cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>

      {/* Chat History Below */}
      <section className="mt-6 w-full rounded-2xl border border-white/10 bg-[#080a0f]/80 backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#ff3046]" />
            <h2 className="font-mono text-xs font-semibold tracking-widest text-zinc-300">
              COMMS LOG
            </h2>
            <Link
              href="/memory"
              className="ml-2 flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[10px] text-cyan-300 hover:bg-cyan-400/20"
            >
              <BrainCircuit className="h-3 w-3" />
              {memories.length} MEMORIES
            </Link>
          </div>
          <button
            type="button"
            onClick={clearHistory}
            className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-400 transition cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto space-y-4 p-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-white/10 border border-white/15 text-white"
                    : "bg-gradient-to-br from-[#19080d] to-[#0a0f17] border border-[#ff3046]/35 text-zinc-100 shadow-[0_0_20px_rgba(255,48,70,0.08)]"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4">
                  <span
                    className={`font-mono text-[10px] tracking-widest ${
                      msg.role === "user" ? "text-cyan-300" : "text-[#ff3046]"
                    }`}
                  >
                    {msg.role === "user" ? "BOSS" : "ULTRON"}
                  </span>
                  {msg.role === "ultron" && (
                    <button
                      type="button"
                      onClick={() => speakReply(msg.text)}
                      className="text-zinc-400 hover:text-cyan-300 transition cursor-pointer"
                      title="Replay audio"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <p className="whitespace-pre-wrap">{msg.text}</p>

                {/* Auto-saved memories indicator */}
                {msg.memoriesSaved && msg.memoriesSaved.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                    {msg.memoriesSaved.map((mem, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] text-cyan-200"
                      >
                        <BrainCircuit className="h-3 w-3" />
                        Saved [{mem.category}]: {mem.content}
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Card (Calendar / YouTube) */}
                {msg.actionCard && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-black/50 p-3 text-xs">
                    <p className="font-mono text-[10px] tracking-wider text-cyan-300 uppercase">
                      {msg.actionCard.title}
                    </p>

                    {msg.actionCard.type === "calendar_created" && msg.actionCard.event && (
                      <div className="mt-1.5 space-y-1 text-zinc-200">
                        <p className="font-medium text-white">{msg.actionCard.event.summary}</p>
                        <p className="text-zinc-400">
                          {new Date(msg.actionCard.event.start).toLocaleString()}
                        </p>
                        {msg.actionCard.event.htmlLink && (
                          <a
                            href={msg.actionCard.event.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-cyan-300 underline"
                          >
                            Open in Google Calendar
                          </a>
                        )}
                      </div>
                    )}

                    {msg.actionCard.type === "calendar_draft" && msg.actionCard.draft && (
                      <div className="mt-1.5 space-y-2 text-zinc-200">
                        <p className="font-medium text-white">{msg.actionCard.draft.summary}</p>
                        <p className="text-zinc-400">
                          {new Date(msg.actionCard.draft.startIso).toLocaleString()}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {msg.actionCard.needsCalendarWriteScope ? (
                            <a
                              href="/api/auth/google?upgrade=calendar_write&returnTo=/"
                              className="rounded-lg bg-[#ff3046] px-3 py-1.5 font-medium text-white hover:bg-[#ff475b]"
                            >
                              Grant Calendar Write &amp; Connect
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBookDraft(msg.id, msg.actionCard?.draft)}
                              className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
                            >
                              Confirm &amp; Create Event
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {msg.actionCard.type === "calendar_list" && msg.actionCard.events && (
                      <ul className="mt-1.5 space-y-1.5">
                        {msg.actionCard.events.length === 0 ? (
                          <li className="text-zinc-400">No events remaining today.</li>
                        ) : (
                          msg.actionCard.events.map((ev) => (
                            <li
                              key={ev.id}
                              className="flex items-center justify-between gap-2 border-b border-white/5 pb-1 last:border-none"
                            >
                              <span className="text-zinc-200">{ev.summary}</span>
                              <span className="font-mono text-[11px] text-cyan-300">
                                {new Date(ev.start).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </li>
                          ))
                        )}
                      </ul>
                    )}

                    {msg.actionCard.type === "youtube_summary" && msg.actionCard.youtube?.channel && (
                      <div className="mt-1.5 space-y-1 text-zinc-200">
                        <p className="font-medium text-white">
                          {msg.actionCard.youtube.channel.title}
                        </p>
                        <p className="text-zinc-400">
                          Subs:{" "}
                          {Number(msg.actionCard.youtube.channel.subscriberCount).toLocaleString()} ·
                          Views: {Number(msg.actionCard.youtube.channel.viewCount).toLocaleString()}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>
      </section>
    </div>
  );
}

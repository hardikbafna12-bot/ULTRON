"use client";

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function redirectToUrl(url: string): void {
  if (typeof window !== "undefined") {
    window.location.assign(url);
  }
}

export function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function playWakeChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(940, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
    setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {
    // Ignore audio context errors
  }
}

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeRaf: number | null = null;
let activeCtx: AudioContext | null = null;

export function stopUltronSpeech(): void {
  if (activeRaf !== null) {
    cancelAnimationFrame(activeRaf);
    activeRaf = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (activeCtx) {
    activeCtx.close().catch(() => {});
    activeCtx = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakWithUltron(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
    onFallbackNote?: (reason: string) => void;
  }
): Promise<void> {
  stopUltronSpeech();
  const cleanText = text.replace(/[#*_`]/g, "").trim();
  if (!cleanText) {
    callbacks?.onEnd?.();
    return;
  }

  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleanText }),
    });

    if (!res.ok || !res.body) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `TTS HTTP ${res.status}`);
    }

    const canStreamMediaSource =
      typeof window !== "undefined" &&
      "MediaSource" in window &&
      MediaSource.isTypeSupported("audio/mpeg");

    let audioUrl: string;

    if (canStreamMediaSource) {
      const mediaSource = new MediaSource();
      audioUrl = URL.createObjectURL(mediaSource);
      const reader = res.body.getReader();

      mediaSource.addEventListener("sourceopen", () => {
        let sourceBuffer: SourceBuffer;
        try {
          sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
        } catch {
          return;
        }
        const queue: Uint8Array[] = [];
        let streamDone = false;

        const appendNext = () => {
          if (sourceBuffer.updating) return;
          if (queue.length > 0) {
            const chunk = queue.shift()!;
            const copy = new Uint8Array(chunk.byteLength);
            copy.set(chunk);
            sourceBuffer.appendBuffer(copy.buffer);
          } else if (streamDone && mediaSource.readyState === "open") {
            try {
              mediaSource.endOfStream();
            } catch {
              // ignore
            }
          }
        };

        sourceBuffer.addEventListener("updateend", appendNext);

        const pump = async () => {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              streamDone = true;
              appendNext();
              break;
            }
            if (value && value.byteLength > 0) {
              queue.push(value);
              appendNext();
            }
          }
        };

        pump().catch(() => {});
      });
    } else {
      const blob = await res.blob();
      audioUrl = URL.createObjectURL(blob);
    }

    activeObjectUrl = audioUrl;
    const audio = new Audio(audioUrl);
    activeAudio = audio;

    // Connect Web Audio AnalyserNode for reactive core pulse
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        activeCtx = ctx;
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(ctx.destination);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!activeAudio) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / (data.length * 255);
          callbacks?.onAmplitude?.(Math.min(1, avg * 2.2));
          activeRaf = requestAnimationFrame(tick);
        };
        activeRaf = requestAnimationFrame(tick);
      }
    } catch {
      // Fallback: synthetic speech pulse if Web Audio analyser unavailable
    }

    await new Promise<void>((resolve) => {
      audio.onplay = () => callbacks?.onStart?.();
      audio.onended = () => {
        stopUltronSpeech();
        callbacks?.onAmplitude?.(0);
        callbacks?.onEnd?.();
        resolve();
      };
      audio.onerror = () => {
        stopUltronSpeech();
        callbacks?.onAmplitude?.(0);
        callbacks?.onEnd?.();
        resolve();
      };
      audio.play().catch(() => {
        stopUltronSpeech();
        callbacks?.onEnd?.();
        resolve();
      });
    });
  } catch (err) {
    callbacks?.onFallbackNote?.(
      err instanceof Error ? err.message : "ElevenLabs unavailable; using browser voice fallback."
    );
    // Graceful browser SpeechSynthesis fallback if ElevenLabs keys are not yet configured
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      await new Promise<void>((resolve) => {
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.rate = 1.03;
        utter.pitch = 0.88;
        let pulseInterval: ReturnType<typeof setInterval> | null = null;
        utter.onstart = () => {
          callbacks?.onStart?.();
          pulseInterval = setInterval(() => {
            callbacks?.onAmplitude?.(0.25 + Math.random() * 0.55);
          }, 90);
        };
        utter.onend = () => {
          if (pulseInterval) clearInterval(pulseInterval);
          callbacks?.onAmplitude?.(0);
          callbacks?.onEnd?.();
          resolve();
        };
        utter.onerror = () => {
          if (pulseInterval) clearInterval(pulseInterval);
          callbacks?.onAmplitude?.(0);
          callbacks?.onEnd?.();
          resolve();
        };
        window.speechSynthesis.speak(utter);
      });
    } else {
      callbacks?.onEnd?.();
    }
  }
}

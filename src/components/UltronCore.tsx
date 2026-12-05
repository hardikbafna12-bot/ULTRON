"use client";

import React from "react";

export type CoreState = "idle" | "wake" | "listening" | "thinking" | "speaking";

interface UltronCoreProps {
  state: CoreState;
  audioLevel?: number; // 0 to 1
  onClick?: () => void;
}

export function UltronCore({ state, audioLevel = 0, onClick }: UltronCoreProps) {
  const dynamicScale =
    state === "speaking"
      ? 1 + Math.min(audioLevel, 1) * 0.24
      : state === "listening"
      ? 1.07
      : state === "thinking"
      ? 1.03
      : 1;

  const glowIntensity =
    state === "speaking"
      ? 0.65 + Math.min(audioLevel, 1) * 0.35
      : state === "listening"
      ? 0.9
      : state === "thinking"
      ? 0.75
      : 0.45;

  const stateLabel =
    state === "listening"
      ? "LISTENING..."
      : state === "speaking"
      ? "SPEAKING"
      : state === "thinking"
      ? "PROCESSING..."
      : state === "wake"
      ? 'STANDBY · SAY "HEY ULTRON"'
      : "CORE ONLINE";

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label="Ultron Core"
        className="relative flex h-60 w-60 sm:h-72 sm:w-72 items-center justify-center rounded-full focus:outline-none cursor-pointer group"
      >
        {/* Ambient outer cyan + red aura */}
        <div
          className="absolute inset-0 rounded-full transition-all duration-150"
          style={{
            background: `radial-gradient(circle, rgba(255,48,70,${
              glowIntensity * 0.45
            }) 0%, rgba(0,240,255,${glowIntensity * 0.14}) 48%, transparent 72%)`,
            transform: `scale(${1 + audioLevel * 0.18})`,
          }}
        />

        {/* Listening sonar shockwaves */}
        {state === "listening" && (
          <>
            <span className="absolute inset-6 rounded-full border border-[#ff3046]/70 animate-sonar" />
            <span
              className="absolute inset-6 rounded-full border border-cyan-400/50 animate-sonar"
              style={{ animationDelay: "0.75s" }}
            />
          </>
        )}

        {/* Outer cyan dashed telemetry ring */}
        <svg
          viewBox="0 0 240 240"
          className={`absolute inset-0 h-full w-full ${
            state === "thinking" ? "animate-spin-fast" : "animate-spin-slow"
          }`}
        >
          <circle
            cx="120"
            cy="120"
            r="110"
            fill="none"
            stroke="rgba(0, 240, 255, 0.35)"
            strokeWidth="1.2"
            strokeDasharray="10 8 2 8"
          />
          <circle
            cx="120"
            cy="120"
            r="102"
            fill="none"
            stroke="rgba(255, 48, 70, 0.4)"
            strokeWidth="1"
            strokeDasharray="36 22"
          />
        </svg>

        {/* Counter-rotating red neural ring */}
        <svg
          viewBox="0 0 240 240"
          className={`absolute inset-4 h-[calc(100%-2rem)] w-[calc(100%-2rem)] ${
            state === "thinking" || state === "speaking"
              ? "animate-spin-reverse"
              : "animate-spin-reverse opacity-75"
          }`}
        >
          <circle
            cx="120"
            cy="120"
            r="96"
            fill="none"
            stroke="#ff3046"
            strokeWidth="2"
            strokeOpacity="0.6"
            strokeDasharray="48 18 12 18"
          />
          <circle
            cx="120"
            cy="120"
            r="84"
            fill="none"
            stroke="#00f0ff"
            strokeWidth="1.5"
            strokeOpacity="0.45"
            strokeDasharray="6 14"
          />
        </svg>

        {/* Central Reactive Crimson Energy Core */}
        <div
          className={`relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border border-[#ff3046]/80 transition-transform duration-75 ${
            state === "idle" || state === "wake" ? "animate-core-breathe" : ""
          }`}
          style={{
            transform: `scale(${dynamicScale})`,
            background:
              "radial-gradient(circle at 38% 35%, #ff8b96 0%, #ff3046 38%, #7a0918 76%, #140205 100%)",
            boxShadow: `0 0 ${28 + audioLevel * 45}px rgba(255,48,70,${glowIntensity}), inset 0 0 24px rgba(255,255,255,0.28), 0 0 ${
              45 + audioLevel * 50
            }px rgba(0,240,255,0.18)`,
          }}
        >
          {/* Inner plasma core aperture */}
          <div
            className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border border-cyan-300/60 bg-gradient-to-br from-white/75 via-[#ff3046] to-[#3a030c] shadow-[0_0_24px_#ff3046]"
            style={{
              transform: `scale(${1 + audioLevel * 0.25})`,
            }}
          />

          {/* Equalizer bars when speaking */}
          {state === "speaking" && (
            <div className="absolute inset-x-4 bottom-4 flex items-end justify-center gap-1 h-6">
              {[0.55, 0.9, 1, 0.75, 0.5].map((mult, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-cyan-300/90 shadow-[0_0_6px_#00f0ff] transition-all duration-75"
                  style={{
                    height: `${Math.max(4, Math.min(22, 4 + audioLevel * 22 * mult))}px`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </button>

      {/* Telemetry State Pill */}
      <div className="mt-1 flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3.5 py-1 backdrop-blur">
        <span
          className={`h-2 w-2 rounded-full ${
            state === "listening"
              ? "bg-[#ff3046] animate-ping"
              : state === "speaking"
              ? "bg-cyan-400 shadow-[0_0_8px_#00f0ff]"
              : state === "thinking"
              ? "bg-amber-400 animate-pulse"
              : state === "wake"
              ? "bg-cyan-400"
              : "bg-[#ff3046]"
          }`}
        />
        <span className="font-mono text-[11px] tracking-[0.2em] text-zinc-300">
          {stateLabel}
        </span>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BrainCircuit,
  Cpu,
  Download,
  Globe,
  Mic,
  Sunrise,
  Users,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const NAV_ITEMS = [
  { href: "/", label: "Core", icon: Cpu },
  { href: "/memory", label: "Memory", icon: BrainCircuit },
  { href: "/brief", label: "Morning", icon: Sunrise },
  { href: "/meeting", label: "Meeting", icon: Users },
  { href: "/google", label: "Google", icon: Globe },
];

export function Navbar() {
  const pathname = usePathname();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d) => setGoogleConnected(Boolean(d.connected)))
      .catch(() => setGoogleConnected(false));

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, [pathname]);

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === "accepted") {
      setInstallPrompt(null);
    }
  }

  return (
    <>
      {/* Top HUD Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040507]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-3 group">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#ff3046]/60 bg-[#ff3046]/15 shadow-[0_0_18px_rgba(255,48,70,0.45)]">
              <span className="h-3 w-3 rounded-full bg-[#ff3046] shadow-[0_0_10px_#ff3046]" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold tracking-[0.26em] text-white group-hover:text-[#ff3046] transition-colors">
                  ULTRON
                </span>
                <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-cyan-300">
                  v2.5
                </span>
              </div>
              <p className="hidden sm:block font-mono text-[10px] tracking-widest text-zinc-500">
                PERSONAL VOICE INTELLIGENCE
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? "bg-[#ff3046]/20 text-white border border-[#ff3046]/50 shadow-[0_0_16px_rgba(255,48,70,0.28)]"
                      : "text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-[#ff3046]" : "text-cyan-400/80"}`} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Status + PWA Install */}
          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                onClick={handleInstall}
                className="flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-400/20 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            <Link
              href="/google"
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono transition ${
                googleConnected
                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                  : "border-white/15 bg-white/5 text-zinc-400 hover:text-white"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  googleConnected ? "bg-cyan-400 shadow-[0_0_8px_#00f0ff]" : "bg-zinc-500"
                }`}
              />
              {googleConnected ? "GOOGLE LINKED" : "LINK GOOGLE"}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Bottom PWA Dock */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-[#040507]/95 backdrop-blur-xl px-2 py-1.5">
        <div className="flex items-center justify-around">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] font-medium transition ${
                  active ? "text-white" : "text-zinc-500"
                }`}
              >
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                    active
                      ? "bg-[#ff3046]/20 text-[#ff3046] border border-[#ff3046]/50 shadow-[0_0_12px_rgba(255,48,70,0.4)]"
                      : ""
                  }`}
                >
                  {item.href === "/" ? <Mic className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

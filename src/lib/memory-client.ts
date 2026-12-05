import type { ChatMessage, MemoryCategory, MemoryItem, WatchlistStock } from "@/types/ultron";

const MEMORIES_KEY = "ultron_memories_v1";
const CHAT_KEY = "ultron_chat_history_v1";
const WATCHLIST_KEY = "ultron_watchlist_v1";

export const DEFAULT_WATCHLIST: WatchlistStock[] = [
  { symbol: "NIFTY 50", name: "NSE Nifty 50 Index" },
  { symbol: "RELIANCE.NS", name: "Reliance Industries" },
  { symbol: "TCS.NS", name: "Tata Consultancy Services" },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank" },
  { symbol: "NVDA", name: "NVIDIA Corp" },
];

export function loadMemories(): MemoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemories(memories: MemoryItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MEMORIES_KEY, JSON.stringify(memories));
  // Best-effort sync to local dev JSON backup (graceful no-op on Vercel)
  fetch("/api/memory", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memories }),
  }).catch(() => {});
}

export function upsertExtractedMemories(
  existing: MemoryItem[],
  extracted: Array<{ category: MemoryCategory; content: string }>,
  source: "auto" | "manual" | "meeting" = "auto"
): { updated: MemoryItem[]; added: MemoryItem[] } {
  const now = new Date().toISOString();
  const next = [...existing];
  const added: MemoryItem[] = [];

  for (const item of extracted) {
    const normalized = item.content.trim();
    if (!normalized) continue;
    const lower = normalized.toLowerCase();
    const duplicate = next.some(
      (m) =>
        m.content.toLowerCase() === lower ||
        (m.content.toLowerCase().includes(lower) && m.category === item.category)
    );
    if (duplicate) continue;

    const entry: MemoryItem = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      category: item.category,
      content: normalized,
      createdAt: now,
      updatedAt: now,
      source,
    };
    next.unshift(entry);
    added.push(entry);
  }

  if (added.length > 0) {
    saveMemories(next);
  }
  return { updated: next, added };
}

/**
 * Selects the most relevant memories for a query while always including
 * Boss's core identity, preferences, and goals.
 */
export function selectRelevantMemories(memories: MemoryItem[], query: string, limit = 18): MemoryItem[] {
  if (memories.length <= limit) return memories;

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scored = memories.map((m) => {
    let score = 0;
    if (m.category === "identity") score += 10;
    if (m.category === "preference") score += 6;
    if (m.category === "goal") score += 5;
    if (m.category === "task") score += 3;

    const hay = m.content.toLowerCase();
    for (const token of tokens) {
      if (hay.includes(token)) score += 8;
    }
    return { memory: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.memory);
}

export function loadChatHistory(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-60)));
}

export function loadWatchlist(): WatchlistStock[] {
  if (typeof window === "undefined") return DEFAULT_WATCHLIST;
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

export function saveWatchlist(stocks: WatchlistStock[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(stocks));
}

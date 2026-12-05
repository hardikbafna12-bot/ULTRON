"use client";

import React, { useEffect, useState } from "react";
import {
  BrainCircuit,
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  loadMemories,
  loadWatchlist,
  saveMemories,
  saveWatchlist,
} from "@/lib/memory-client";
import type { MemoryCategory, MemoryItem, WatchlistStock } from "@/types/ultron";

const CATEGORIES: MemoryCategory[] = [
  "identity",
  "goal",
  "preference",
  "person",
  "task",
  "meeting",
  "watchlist",
  "other",
];

export default function MemoryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistStock[]>([]);
  const [filterCategory, setFilterCategory] = useState<MemoryCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [newCategory, setNewCategory] = useState<MemoryCategory>("goal");
  const [newContent, setNewContent] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState<MemoryCategory>("other");

  const [stockSymbol, setStockSymbol] = useState("");
  const [stockName, setStockName] = useState("");

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setMemories(loadMemories());
      setWatchlist(loadWatchlist());
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  function handleAddMemory(e: React.FormEvent) {
    e.preventDefault();
    const content = newContent.trim();
    if (!content) return;
    const now = new Date().toISOString();
    const entry: MemoryItem = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
      category: newCategory,
      content,
      createdAt: now,
      updatedAt: now,
      source: "manual",
    };
    const next = [entry, ...memories];
    setMemories(next);
    saveMemories(next);
    setNewContent("");
  }

  function startEdit(item: MemoryItem) {
    setEditingId(item.id);
    setEditContent(item.content);
    setEditCategory(item.category);
  }

  function saveEdit(id: string) {
    const trimmed = editContent.trim();
    if (!trimmed) return;
    const next = memories.map((m) =>
      m.id === id
        ? {
            ...m,
            content: trimmed,
            category: editCategory,
            updatedAt: new Date().toISOString(),
          }
        : m
    );
    setMemories(next);
    saveMemories(next);
    setEditingId(null);
  }

  function deleteMemory(id: string) {
    const next = memories.filter((m) => m.id !== id);
    setMemories(next);
    saveMemories(next);
  }

  function handleAddStock(e: React.FormEvent) {
    e.preventDefault();
    const sym = stockSymbol.trim().toUpperCase();
    if (!sym) return;
    const next = [...watchlist, { symbol: sym, name: stockName.trim() || sym }];
    setWatchlist(next);
    saveWatchlist(next);
    setStockSymbol("");
    setStockName("");
  }

  function removeStock(symbol: string) {
    const next = watchlist.filter((s) => s.symbol !== symbol);
    setWatchlist(next);
    saveWatchlist(next);
  }

  const filtered = memories.filter((m) => {
    if (filterCategory !== "all" && m.category !== filterCategory) return false;
    if (searchQuery.trim() && !m.content.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
            <BrainCircuit className="h-6 w-6 text-[#ff3046]" />
            ULTRON Memory Matrix
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Facts saved automatically from your chats &amp; meetings. Relevant memories are sent with every request.
          </p>
        </div>
        <div className="font-mono text-xs text-cyan-300 border border-cyan-400/30 bg-cyan-400/10 rounded-full px-3 py-1 self-start">
          {memories.length} STORED NODES
        </div>
      </div>

      {/* Add Memory Form */}
      <form
        onSubmit={handleAddMemory}
        className="rounded-2xl border border-white/10 bg-[#090c12]/90 p-4 space-y-3"
      >
        <p className="font-mono text-xs tracking-wider text-zinc-400 uppercase">Add Memory Node</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-zinc-200 focus:border-cyan-400 focus:outline-none"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="e.g. My YouTube channel focuses on AI & tech tutorials"
            className="flex-1 rounded-xl border border-white/15 bg-black px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff3046] focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff465a] transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </div>
      </form>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-mono transition cursor-pointer ${
              filterCategory === "all"
                ? "bg-[#ff3046] text-white"
                : "bg-white/5 text-zinc-400 hover:text-white"
            }`}
          >
            ALL
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-mono uppercase transition cursor-pointer ${
                filterCategory === cat
                  ? "bg-cyan-400/20 border border-cyan-400/50 text-cyan-200"
                  : "bg-white/5 text-zinc-400 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search memories..."
            className="w-full sm:w-56 rounded-xl border border-white/15 bg-black pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Memory List */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-zinc-500">
            No memories match yet. Chat with ULTRON or add facts above.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-white/10 bg-[#090c12]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#ff3046]/40 transition"
            >
              {editingId === item.id ? (
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                    className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="flex-1 rounded-lg border border-cyan-400/40 bg-black px-3 py-1.5 text-sm text-white focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => saveEdit(item.id)}
                      className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-xs text-cyan-200 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-[#ff3046]/40 bg-[#ff3046]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-red-200">
                        {item.category}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {item.source || "auto"} · {new Date(item.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-100">{item.content}</p>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 hover:text-cyan-300 hover:border-cyan-400/40 transition cursor-pointer"
                      title="Edit memory"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMemory(item.id)}
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 hover:text-[#ff3046] hover:border-[#ff3046]/40 transition cursor-pointer"
                      title="Delete memory"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {/* Watchlist Manager */}
      <section className="rounded-2xl border border-cyan-400/25 bg-[#080c12]/90 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            Morning Brief Stock Watchlist
          </h2>
          <span className="font-mono text-[10px] text-zinc-400">USED BY MORNING BRIEF</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {watchlist.map((stock) => (
            <div
              key={stock.symbol}
              className="flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100"
            >
              <span className="font-mono font-semibold">{stock.symbol}</span>
              <span className="text-cyan-200/70">{stock.name}</span>
              <button
                type="button"
                onClick={() => removeStock(stock.symbol)}
                className="text-cyan-300 hover:text-[#ff3046] cursor-pointer"
                aria-label={`Remove ${stock.symbol}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddStock} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={stockSymbol}
            onChange={(e) => setStockSymbol(e.target.value)}
            placeholder="Ticker (e.g. TATAMOTORS.NS or AAPL)"
            className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            value={stockName}
            onChange={(e) => setStockName(e.target.value)}
            placeholder="Company Name (optional)"
            className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/25 cursor-pointer"
          >
            Add Ticker
          </button>
        </form>
      </section>
    </div>
  );
}

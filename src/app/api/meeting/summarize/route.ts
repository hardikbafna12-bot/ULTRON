import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/env";
import { summarizeMeetingTranscript } from "@/lib/gemini";
import type { MemoryItem } from "@/types/ultron";

export async function POST(request: NextRequest) {
  try {
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is required for Meeting Mode summarization." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
    const memories: MemoryItem[] = Array.isArray(body?.memories) ? body.memories : [];
    const nowIso = typeof body?.nowIso === "string" && body.nowIso ? body.nowIso : new Date().toISOString();

    if (!transcript || transcript.length < 10) {
      return NextResponse.json(
        { error: "Meeting transcript is too short to summarize." },
        { status: 400 }
      );
    }

    const summary = await summarizeMeetingTranscript({
      transcript,
      memories,
      nowIso,
    });

    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to summarize meeting." },
      { status: 500 }
    );
  }
}

import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

const DATA_DIR = path.join(process.cwd(), ".ultron-data");
const MEMORY_FILE = path.join(DATA_DIR, "memories.json");

export async function GET() {
  try {
    const raw = await fs.readFile(MEMORY_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return NextResponse.json({
      memories: Array.isArray(parsed) ? parsed : [],
      persistedToFile: true,
    });
  } catch {
    return NextResponse.json({ memories: [], persistedToFile: false });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const memories = Array.isArray(body?.memories) ? body.memories : [];
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(MEMORY_FILE, JSON.stringify(memories, null, 2), "utf8");
    return NextResponse.json({ ok: true, persistedToFile: true });
  } catch {
    // On Vercel serverless, filesystem is read-only; client localStorage remains primary.
    return NextResponse.json({ ok: true, persistedToFile: false });
  }
}

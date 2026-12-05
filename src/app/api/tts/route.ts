import { NextRequest, NextResponse } from "next/server";
import { getElevenLabsConfig, isElevenLabsConfigured } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    if (!isElevenLabsConfigured()) {
      return NextResponse.json(
        { error: "ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is not set in .env.local." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json({ error: "Text is required for TTS." }, { status: 400 });
    }

    const { apiKey, voiceId, modelId } = getElevenLabsConfig();

    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?optimize_streaming_latency=3`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: text.slice(0, 2000),
          model_id: modelId,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.8,
            style: 0.35,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => "");
      return NextResponse.json(
        { error: `ElevenLabs TTS failed (${upstream.status}): ${errText || "Unknown error"}` },
        { status: upstream.status >= 400 ? upstream.status : 502 }
      );
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Ultron-TTS": "elevenlabs-stream",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "TTS error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

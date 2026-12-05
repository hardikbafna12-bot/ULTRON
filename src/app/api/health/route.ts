import { NextResponse } from "next/server";
import {
  isElevenLabsConfigured,
  isGeminiConfigured,
  isGoogleOAuthConfigured,
} from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    geminiConfigured: isGeminiConfigured(),
    elevenLabsConfigured: isElevenLabsConfigured(),
    googleOAuthConfigured: isGoogleOAuthConfigured(),
  });
}

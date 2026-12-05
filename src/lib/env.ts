export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error("GEMINI_API_KEY is not configured in server environment variables.");
  }
  return key;
}

export function getElevenLabsConfig(): {
  apiKey: string;
  voiceId: string;
  modelId: string;
} {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_flash_v2_5";

  if (!apiKey || !voiceId) {
    throw new Error(
      "ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is not configured in server environment variables."
    );
  }

  return { apiKey, voiceId, modelId };
}

export function getGoogleOAuthConfig(): {
  clientId: string;
  clientSecret: string;
  redirectUriOverride?: string;
} {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUriOverride = process.env.GOOGLE_REDIRECT_URI?.trim() || undefined;

  if (!clientId || !clientSecret) {
    throw new Error(
      "GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not configured in server environment variables."
    );
  }

  return { clientId, clientSecret, redirectUriOverride };
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function isElevenLabsConfigured(): boolean {
  return Boolean(
    process.env.ELEVENLABS_API_KEY?.trim() && process.env.ELEVENLABS_VOICE_ID?.trim()
  );
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { decryptJson, encryptJson } from "./crypto";
import { getGoogleOAuthConfig, isGoogleOAuthConfigured } from "./env";
import type { GoogleConnectionStatus } from "@/types/ultron";

export const GOOGLE_SESSION_COOKIE = "ultron_google_session";
export const GOOGLE_OAUTH_STATE_COOKIE = "ultron_google_oauth_state";

export const READONLY_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
];

export const CALENDAR_WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const YOUTUBE_WRITE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";

export interface GoogleSessionData {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // Unix epoch ms
  scopes: string[];
  email?: string;
  name?: string;
  picture?: string;
}

export function resolveGoogleRedirectUri(request: NextRequest): string {
  const { redirectUriOverride } = getGoogleOAuthConfig();
  if (redirectUriOverride) return redirectUriOverride;

  const proto = request.headers.get("x-forwarded-proto") || "http";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000";
  return `${proto}://${host}/api/auth/google/callback`;
}

export function createOAuthState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function buildGoogleAuthUrl(options: {
  redirectUri: string;
  state: string;
  upgradeScope?: "calendar_write" | "youtube_write" | "all_write" | null;
  existingScopes?: string[];
}): string {
  const { clientId } = getGoogleOAuthConfig();

  const scopeSet = new Set<string>(READONLY_SCOPES);
  for (const existing of options.existingScopes || []) {
    if (existing) scopeSet.add(existing);
  }
  if (options.upgradeScope === "calendar_write" || options.upgradeScope === "all_write") {
    scopeSet.add(CALENDAR_WRITE_SCOPE);
  }
  if (options.upgradeScope === "youtube_write" || options.upgradeScope === "all_write") {
    scopeSet.add(YOUTUBE_WRITE_SCOPE);
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: options.redirectUri,
    response_type: "code",
    scope: Array.from(scopeSet).join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state: options.state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForSession(options: {
  code: string;
  redirectUri: string;
  previousSession?: GoogleSessionData | null;
}): Promise<GoogleSessionData> {
  const { clientId, clientSecret } = getGoogleOAuthConfig();

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: options.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: options.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || tokenJson.error || "Failed to exchange Google OAuth code.");
  }

  const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const userJson = userRes.ok ? await userRes.json() : {};

  const grantedScopes = typeof tokenJson.scope === "string"
    ? tokenJson.scope.split(/\s+/).filter(Boolean)
    : options.previousSession?.scopes || READONLY_SCOPES;

  const expiresInSec = Number(tokenJson.expires_in || 3600);

  return {
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token || options.previousSession?.refreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    scopes: grantedScopes,
    email: userJson.email || options.previousSession?.email,
    name: userJson.name || options.previousSession?.name,
    picture: userJson.picture || options.previousSession?.picture,
  };
}

async function refreshGoogleSession(session: GoogleSessionData): Promise<GoogleSessionData | null> {
  if (!session.refreshToken || !isGoogleOAuthConfigured()) return null;
  const { clientId, clientSecret } = getGoogleOAuthConfig();

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: session.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  if (!data.access_token) return null;

  const expiresInSec = Number(data.expires_in || 3600);
  const scopes =
    typeof data.scope === "string"
      ? data.scope.split(/\s+/).filter(Boolean)
      : session.scopes;

  return {
    ...session,
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresInSec * 1000,
    scopes,
  };
}

export async function getGoogleSession(): Promise<{
  session: GoogleSessionData | null;
  refreshedCookieValue?: string;
}> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GOOGLE_SESSION_COOKIE)?.value;
  if (!raw) return { session: null };

  const decoded = decryptJson<GoogleSessionData>(raw);
  if (!decoded || !decoded.accessToken) return { session: null };

  // Refresh 90 seconds before expiry
  if (Date.now() < decoded.expiresAt - 90_000) {
    return { session: decoded };
  }

  const refreshed = await refreshGoogleSession(decoded);
  if (!refreshed) {
    return { session: null };
  }

  return {
    session: refreshed,
    refreshedCookieValue: encryptJson(refreshed),
  };
}

export function serializeGoogleSessionCookie(session: GoogleSessionData): string {
  return encryptJson(session);
}

export function buildConnectionStatus(session: GoogleSessionData | null): GoogleConnectionStatus {
  const configured = isGoogleOAuthConfigured();
  if (!session) {
    return {
      configured,
      connected: false,
      scopes: [],
      hasCalendarRead: false,
      hasCalendarWrite: false,
      hasYouTubeRead: false,
      hasYouTubeWrite: false,
    };
  }

  const scopes = session.scopes || [];
  const hasCalendarWrite =
    scopes.includes(CALENDAR_WRITE_SCOPE) ||
    scopes.includes("https://www.googleapis.com/auth/calendar");
  const hasCalendarRead =
    hasCalendarWrite || scopes.includes("https://www.googleapis.com/auth/calendar.readonly");
  const hasYouTubeWrite =
    scopes.includes(YOUTUBE_WRITE_SCOPE) ||
    scopes.includes("https://www.googleapis.com/auth/youtube");
  const hasYouTubeRead =
    hasYouTubeWrite || scopes.includes("https://www.googleapis.com/auth/youtube.readonly");

  return {
    configured,
    connected: true,
    email: session.email,
    name: session.name,
    picture: session.picture,
    scopes,
    hasCalendarRead,
    hasCalendarWrite,
    hasYouTubeRead,
    hasYouTubeWrite,
  };
}

export function cookieOptions(maxAgeSeconds = 60 * 60 * 24 * 30) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

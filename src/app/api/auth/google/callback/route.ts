import { NextRequest, NextResponse } from "next/server";
import {
  cookieOptions,
  exchangeCodeForSession,
  getGoogleSession,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SESSION_COOKIE,
  resolveGoogleRedirectUri,
  serializeGoogleSessionCookie,
} from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");

  const stateCookieRaw = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  let expectedState = "";
  let returnTo = "/google";

  if (stateCookieRaw) {
    try {
      const parsed = JSON.parse(stateCookieRaw);
      expectedState = parsed.state || "";
      if (typeof parsed.returnTo === "string" && parsed.returnTo.startsWith("/")) {
        returnTo = parsed.returnTo;
      }
    } catch {
      // ignore invalid state cookie
    }
  }

  const baseOrigin = `${request.headers.get("x-forwarded-proto") || "http"}://${
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000"
  }`;

  if (oauthError) {
    return NextResponse.redirect(`${baseOrigin}${returnTo}?oauth_error=${encodeURIComponent(oauthError)}`);
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${baseOrigin}${returnTo}?oauth_error=invalid_state`);
  }

  try {
    const redirectUri = resolveGoogleRedirectUri(request);
    const { session: previousSession } = await getGoogleSession();
    const session = await exchangeCodeForSession({
      code,
      redirectUri,
      previousSession,
    });

    const res = NextResponse.redirect(`${baseOrigin}${returnTo}?oauth=connected`);
    res.cookies.set(GOOGLE_SESSION_COOKIE, serializeGoogleSessionCookie(session), cookieOptions());
    res.cookies.delete(GOOGLE_OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    return NextResponse.redirect(`${baseOrigin}${returnTo}?oauth_error=${encodeURIComponent(msg)}`);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { isGoogleOAuthConfigured } from "@/lib/env";
import {
  buildGoogleAuthUrl,
  cookieOptions,
  createOAuthState,
  getGoogleSession,
  GOOGLE_OAUTH_STATE_COOKIE,
  resolveGoogleRedirectUri,
} from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured in .env.local." },
      { status: 503 }
    );
  }

  const upgradeParam = request.nextUrl.searchParams.get("upgrade");
  const upgradeScope =
    upgradeParam === "calendar_write" ||
    upgradeParam === "youtube_write" ||
    upgradeParam === "all_write"
      ? upgradeParam
      : null;

  const returnTo = request.nextUrl.searchParams.get("returnTo") || "/google";
  const { session } = await getGoogleSession();

  const state = createOAuthState();
  const redirectUri = resolveGoogleRedirectUri(request);
  const authUrl = buildGoogleAuthUrl({
    redirectUri,
    state,
    upgradeScope,
    existingScopes: session?.scopes,
  });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(
    GOOGLE_OAUTH_STATE_COOKIE,
    JSON.stringify({ state, returnTo }),
    cookieOptions(600)
  );
  return res;
}

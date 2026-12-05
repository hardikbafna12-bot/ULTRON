import { NextResponse } from "next/server";
import {
  buildConnectionStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";

export async function GET() {
  const { session, refreshedCookieValue } = await getGoogleSession();
  const status = buildConnectionStatus(session);

  const res = NextResponse.json(status);
  if (refreshedCookieValue) {
    res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
  }
  return res;
}

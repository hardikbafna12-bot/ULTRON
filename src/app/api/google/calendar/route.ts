import { NextRequest, NextResponse } from "next/server";
import { createCalendarEvent, fetchTodayCalendarEvents } from "@/lib/google-apis";
import {
  buildConnectionStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  const timeZone = request.nextUrl.searchParams.get("timeZone") || "Asia/Kolkata";
  const { session, refreshedCookieValue } = await getGoogleSession();
  const status = buildConnectionStatus(session);

  if (!session || !status.hasCalendarRead) {
    return NextResponse.json(
      { error: "Google Calendar read access is not connected." },
      { status: 401 }
    );
  }

  try {
    const events = await fetchTodayCalendarEvents(session.accessToken, timeZone);
    const res = NextResponse.json({ events });
    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load calendar." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, refreshedCookieValue } = await getGoogleSession();
  const status = buildConnectionStatus(session);

  if (!session) {
    return NextResponse.json({ error: "Google account not connected." }, { status: 401 });
  }

  if (!status.hasCalendarWrite) {
    return NextResponse.json(
      {
        error: "Calendar write scope is not granted yet. Click 'Enable Calendar Write' first.",
        needsCalendarWriteScope: true,
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const summary = typeof body?.summary === "string" ? body.summary.trim() : "";
    const startIso = typeof body?.startIso === "string" ? body.startIso.trim() : "";
    const endIso = typeof body?.endIso === "string" ? body.endIso.trim() : "";
    const timeZone = typeof body?.timeZone === "string" && body.timeZone ? body.timeZone : "Asia/Kolkata";

    if (!summary || !startIso || !endIso) {
      return NextResponse.json(
        { error: "summary, startIso, and endIso are required." },
        { status: 400 }
      );
    }

    const created = await createCalendarEvent(
      session.accessToken,
      {
        summary,
        startIso,
        endIso,
        description: body?.description,
        location: body?.location,
      },
      timeZone
    );

    const res = NextResponse.json({ event: created });
    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create event." },
      { status: 500 }
    );
  }
}

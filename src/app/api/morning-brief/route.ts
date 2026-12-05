import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/env";
import { generateMorningBriefWithSearch } from "@/lib/gemini";
import { fetchTodayCalendarEvents, fetchYouTubeChannelOverview } from "@/lib/google-apis";
import {
  buildConnectionStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";
import type {
  CalendarEventItem,
  MorningBriefResponse,
  WatchlistStock,
  YouTubeChannelStats,
} from "@/types/ultron";

const DISCLAIMER = "General info, not investment advice";

export async function POST(request: NextRequest) {
  try {
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is required to run Morning Brief." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const watchlist: WatchlistStock[] = Array.isArray(body?.watchlist) ? body.watchlist : [];
    const timeZone = typeof body?.timeZone === "string" && body.timeZone ? body.timeZone : "Asia/Kolkata";
    const nowIso = typeof body?.nowIso === "string" && body.nowIso ? body.nowIso : new Date().toISOString();

    const { session, refreshedCookieValue } = await getGoogleSession();
    const status = buildConnectionStatus(session);

    let calendarEvents: CalendarEventItem[] = [];
    let calendarStatus = "Google Calendar not connected.";

    if (session && status.hasCalendarRead) {
      try {
        calendarEvents = await fetchTodayCalendarEvents(session.accessToken, timeZone);
        calendarStatus =
          calendarEvents.length > 0
            ? `${calendarEvents.length} meeting(s) scheduled today.`
            : "No meetings on your calendar today.";
      } catch (err) {
        calendarStatus = `Calendar error: ${err instanceof Error ? err.message : "unavailable"}`;
      }
    }

    let youtubeStats: YouTubeChannelStats | null = null;
    let youtubeStatus = "YouTube not connected.";

    if (session && status.hasYouTubeRead) {
      try {
        const yt = await fetchYouTubeChannelOverview(session.accessToken);
        youtubeStats = yt.channel;
        youtubeStatus = yt.channel
          ? `${yt.channel.title} — ${Number(yt.channel.subscriberCount).toLocaleString()} subs, ${Number(
              yt.channel.viewCount
            ).toLocaleString()} views`
          : "No YouTube channel found on connected account.";
      } catch (err) {
        youtubeStatus = `YouTube error: ${err instanceof Error ? err.message : "unavailable"}`;
      }
    }

    const brief = await generateMorningBriefWithSearch({
      watchlist,
      calendarEvents,
      calendarStatus,
      youtubeStats,
      youtubeStatus,
      nowIso,
      timeZone,
    });

    const dateLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(new Date());

    const payload: MorningBriefResponse = {
      dateLabel,
      calendarEvents,
      calendarStatus,
      youtubeStats,
      youtubeStatus,
      marketBrief: brief.marketBrief,
      spokenSummary: `${brief.spokenSummary} ${DISCLAIMER}.`,
      sources: brief.sources,
      disclaimer: DISCLAIMER,
    };

    const res = NextResponse.json(payload);
    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Morning Brief failed." },
      { status: 500 }
    );
  }
}

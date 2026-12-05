import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/env";
import { generateUltronChatReply } from "@/lib/gemini";
import {
  createCalendarEvent,
  fetchTodayCalendarEvents,
  fetchYouTubeChannelOverview,
} from "@/lib/google-apis";
import {
  buildConnectionStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";
import type { ChatActionCard, MemoryItem } from "@/types/ultron";

export async function POST(request: NextRequest) {
  try {
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured. Add it to .env.local and restart the server." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const history = Array.isArray(body?.history) ? body.history : [];
    const memories: MemoryItem[] = Array.isArray(body?.memories) ? body.memories : [];
    const timeZone = typeof body?.timeZone === "string" && body.timeZone ? body.timeZone : "Asia/Kolkata";
    const nowIso = typeof body?.nowIso === "string" && body.nowIso ? body.nowIso : new Date().toISOString();

    const { session, refreshedCookieValue } = await getGoogleSession();
    const googleStatus = buildConnectionStatus(session);

    const brain = await generateUltronChatReply({
      message,
      history,
      memories,
      nowIso,
      timeZone,
      googleConnected: googleStatus.connected,
    });

    let reply = brain.reply;
    let actionCard: ChatActionCard | undefined;

    if (brain.intent === "create_calendar_event" && brain.calendarDraft) {
      if (!session || !googleStatus.connected) {
        actionCard = {
          type: "calendar_draft",
          title: "Connect Google to schedule",
          draft: brain.calendarDraft,
          needsCalendarWriteScope: true,
        };
        reply = `${brain.reply} Connect Google in the Google Hub first so I can lock it onto your calendar, Boss.`;
      } else if (!googleStatus.hasCalendarWrite) {
        actionCard = {
          type: "calendar_draft",
          title: "Calendar Write Permission Required",
          draft: brain.calendarDraft,
          needsCalendarWriteScope: true,
        };
        reply = `I drafted "${brain.calendarDraft.summary}", Boss. Grant Calendar write access below so I can book it.`;
      } else {
        try {
          const created = await createCalendarEvent(session.accessToken, brain.calendarDraft, timeZone);
          actionCard = {
            type: "calendar_created",
            title: "Meeting Scheduled",
            event: created,
          };
        } catch (err) {
          actionCard = {
            type: "calendar_draft",
            title: "Calendar Draft Ready",
            draft: brain.calendarDraft,
          };
          reply = `I prepared the event "${brain.calendarDraft.summary}", Boss, though Google Calendar returned: ${
            err instanceof Error ? err.message : "unknown error"
          }.`;
        }
      }
    } else if (brain.intent === "list_calendar") {
      if (session && googleStatus.hasCalendarRead) {
        try {
          const events = await fetchTodayCalendarEvents(session.accessToken, timeZone);
          actionCard = {
            type: "calendar_list",
            title: "Today's Calendar",
            events,
          };
          if (events.length === 0) {
            reply = "Your calendar is completely clear today, Boss. Zero scheduled collisions.";
          } else {
            const firstTwo = events
              .slice(0, 3)
              .map((e) => e.summary)
              .join(", ");
            reply = `You have ${events.length} item${events.length > 1 ? "s" : ""} today, Boss: ${firstTwo}.`;
          }
        } catch {
          // Keep brain reply
        }
      } else {
        reply = "Connect your Google account in Google Hub first, Boss, and I will pull today's meetings instantly.";
      }
    } else if (brain.intent === "youtube_summary") {
      if (session && googleStatus.hasYouTubeRead) {
        try {
          const yt = await fetchYouTubeChannelOverview(session.accessToken);
          if (yt.channel) {
            actionCard = {
              type: "youtube_summary",
              title: yt.channel.title,
              youtube: {
                channel: yt.channel,
                latestVideo: yt.videos[0],
              },
            };
            reply = `${yt.channel.title} stands at ${Number(yt.channel.subscriberCount).toLocaleString()} subscribers and ${Number(
              yt.channel.viewCount
            ).toLocaleString()} total views, Boss.${
              yt.videos[0] ? ` Latest upload "${yt.videos[0].title}" has ${Number(yt.videos[0].viewCount).toLocaleString()} views.` : ""
            }`;
          }
        } catch {
          // Keep brain reply
        }
      } else {
        reply = "Connect Google in the Google Hub, Boss, and I will pull your YouTube analytics.";
      }
    }

    const res = NextResponse.json({
      reply,
      newMemories: brain.newMemories,
      intent: brain.intent,
      actionCard,
    });

    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }

    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to process chat request.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

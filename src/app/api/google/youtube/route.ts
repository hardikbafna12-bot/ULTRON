import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/env";
import { generateYouTubeCreatorInsights } from "@/lib/gemini";
import { fetchYouTubeChannelOverview, postYouTubeCommentReply } from "@/lib/google-apis";
import {
  buildConnectionStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";

export async function GET() {
  const { session, refreshedCookieValue } = await getGoogleSession();
  const status = buildConnectionStatus(session);

  if (!session || !status.hasYouTubeRead) {
    return NextResponse.json(
      { error: "Google YouTube read-only access is not connected." },
      { status: 401 }
    );
  }

  try {
    const overview = await fetchYouTubeChannelOverview(session.accessToken);

    let ideas: Array<{ title: string; hook: string; angle: string }> = [];
    let draftReplies: Record<string, string> = {};

    if (isGeminiConfigured() && overview.channel) {
      try {
        const insights = await generateYouTubeCreatorInsights(overview);
        ideas = insights.ideas;
        draftReplies = insights.draftReplies;
      } catch {
        // Return YouTube metrics even if AI suggestions fail
      }
    }

    const enrichedComments = overview.comments.map((c) => ({
      ...c,
      draftReply: draftReplies[c.id] || "",
    }));

    const res = NextResponse.json({
      channel: overview.channel,
      videos: overview.videos,
      comments: enrichedComments,
      ideas,
    });

    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch YouTube data." },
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

  if (!status.hasYouTubeWrite) {
    return NextResponse.json(
      {
        error: "YouTube write permission is required to post an approved reply.",
        needsYouTubeWriteScope: true,
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parentId = typeof body?.parentId === "string" ? body.parentId.trim() : "";
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const approved = body?.approved === true;

    if (!approved) {
      return NextResponse.json(
        { error: "Explicit user approval (approved: true) is required before posting." },
        { status: 400 }
      );
    }

    if (!parentId || !text) {
      return NextResponse.json(
        { error: "parentId and reply text are required." },
        { status: 400 }
      );
    }

    const posted = await postYouTubeCommentReply(session.accessToken, parentId, text);
    const res = NextResponse.json({ posted });
    if (refreshedCookieValue) {
      res.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to post YouTube reply." },
      { status: 500 }
    );
  }
}

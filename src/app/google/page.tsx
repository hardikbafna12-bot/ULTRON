"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Video,
} from "lucide-react";
import { redirectToUrl } from "@/lib/voice-client";
import type {
  CalendarEventItem,
  GoogleConnectionStatus,
  YouTubeDashboardData,
} from "@/types/ultron";

function GoogleHubContent() {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("oauth_error");
  const oauthConnected = searchParams.get("oauth") === "connected";

  const [status, setStatus] = useState<GoogleConnectionStatus | null>(null);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [youtube, setYoutube] = useState<YouTubeDashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    oauthError ? `Google OAuth error: ${oauthError}` : null
  );
  const [notice, setNotice] = useState<string | null>(() =>
    oauthConnected ? "Google account linked with read-only permissions, Boss." : null
  );

  // Quick calendar form
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingStart, setMeetingStart] = useState("");
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Editable draft replies keyed by comment id
  const [replyEdits, setReplyEdits] = useState<Record<string, string>>({});
  const [postingId, setPostingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    setError(null);
    try {
      const stRes = await fetch("/api/auth/google/status");
      const st: GoogleConnectionStatus = await stRes.json();
      setStatus(st);

      if (!st.connected) {
        setEvents([]);
        setYoutube(null);
        return;
      }

      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const [calRes, ytRes] = await Promise.all([
        st.hasCalendarRead
          ? fetch(`/api/google/calendar?timeZone=${encodeURIComponent(timeZone)}`)
          : Promise.resolve(null),
        st.hasYouTubeRead ? fetch("/api/google/youtube") : Promise.resolve(null),
      ]);

      if (calRes && calRes.ok) {
        const calData = await calRes.json();
        setEvents(calData.events || []);
      }

      if (ytRes && ytRes.ok) {
        const ytData: YouTubeDashboardData = await ytRes.json();
        setYoutube(ytData);
        const drafts: Record<string, string> = {};
        for (const c of ytData.comments || []) {
          drafts[c.id] = c.draftReply || "";
        }
        setReplyEdits(drafts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Google data.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      loadData();
    });
    return () => cancelAnimationFrame(raf);
  }, [loadData]);

  async function handleLogout() {
    await fetch("/api/auth/google/logout", { method: "POST" });
    setStatus((s) => (s ? { ...s, connected: false, scopes: [] } : null));
    setEvents([]);
    setYoutube(null);
    setNotice("Disconnected Google account.");
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!meetingTitle.trim() || !meetingStart) return;

    setCreatingEvent(true);
    setError(null);
    try {
      const start = new Date(meetingStart);
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

      const res = await fetch("/api/google/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: meetingTitle.trim(),
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          timeZone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsCalendarWriteScope) {
          redirectToUrl("/api/auth/google?upgrade=calendar_write&returnTo=/google");
          return;
        }
        throw new Error(data.error || "Failed to create event.");
      }

      setMeetingTitle("");
      setMeetingStart("");
      setNotice(`Scheduled "${data.event.summary}" on Google Calendar.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create meeting.");
    } finally {
      setCreatingEvent(false);
    }
  }

  async function handleApproveAndPostReply(commentId: string) {
    const text = (replyEdits[commentId] || "").trim();
    if (!text) return;
    setPostingId(commentId);
    setError(null);

    try {
      const res = await fetch("/api/google/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId: commentId,
          text,
          approved: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsYouTubeWriteScope) {
          redirectToUrl("/api/auth/google?upgrade=youtube_write&returnTo=/google");
          return;
        }
        throw new Error(data.error || "Failed to post reply.");
      }

      setYoutube((prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === commentId ? { ...c, postedReply: text } : c
              ),
            }
          : prev
      );
      setNotice("Approved reply posted to YouTube.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post reply.");
    } finally {
      setPostingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Google Command Hub
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Read-only scopes requested first. Write scopes are only requested when you approve scheduling or posting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status?.connected ? (
            <>
              <button
                type="button"
                onClick={loadData}
                disabled={loadingData}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-zinc-200 hover:border-cyan-400/50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`} />
                Sync
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-zinc-300 hover:text-[#ff3046] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <a
              href="/api/auth/google?returnTo=/google"
              className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(255,48,70,0.45)] hover:bg-[#ff475b] transition"
            >
              <ShieldCheck className="h-4 w-4" />
              Sign in with Google (Read-Only)
            </a>
          )}
        </div>
      </div>

      {status && !status.configured && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set in .env.local yet. Add them to enable Google OAuth.
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 text-xs text-cyan-200">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}

      {status?.connected && (
        <>
          {/* Scope Status Card */}
          <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                Connected as {status.name || status.email}
              </p>
              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-cyan-200">
                  Calendar Read: {status.hasCalendarRead ? "ON" : "OFF"}
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-cyan-200">
                  YouTube Read: {status.hasYouTubeRead ? "ON" : "OFF"}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 ${
                    status.hasCalendarWrite
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : "border-white/15 bg-white/5 text-zinc-400"
                  }`}
                >
                  Calendar Write: {status.hasCalendarWrite ? "ON" : "READ-ONLY"}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 ${
                    status.hasYouTubeWrite
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : "border-white/15 bg-white/5 text-zinc-400"
                  }`}
                >
                  YouTube Post: {status.hasYouTubeWrite ? "ON" : "DRAFT-ONLY"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!status.hasCalendarWrite && (
                <a
                  href="/api/auth/google?upgrade=calendar_write&returnTo=/google"
                  className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-400/20"
                >
                  Enable Calendar Write
                </a>
              )}
              {!status.hasYouTubeWrite && (
                <a
                  href="/api/auth/google?upgrade=youtube_write&returnTo=/google"
                  className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-1.5 text-xs text-red-200 hover:bg-[#ff3046]/20"
                >
                  Enable YouTube Reply Posting
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Calendar Column */}
            <section className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-5 space-y-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <Calendar className="h-4 w-4 text-cyan-400" />
                Today&apos;s Meetings
              </h2>

              <div className="space-y-2">
                {events.length === 0 ? (
                  <p className="text-xs text-zinc-500">No meetings scheduled for today.</p>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-1"
                    >
                      <p className="text-sm font-medium text-white">{ev.summary}</p>
                      <p className="font-mono text-[11px] text-cyan-300">
                        {new Date(ev.start).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        –{" "}
                        {new Date(ev.end).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-cyan-300"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open event
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleCreateEvent} className="border-t border-white/10 pt-4 space-y-2.5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Quick Schedule
                </p>
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="Meeting title"
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
                <input
                  type="datetime-local"
                  value={meetingStart}
                  onChange={(e) => setMeetingStart(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingEvent}
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
                >
                  {creatingEvent ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Create Calendar Event
                </button>
              </form>
            </section>

            {/* YouTube Column */}
            <section className="lg:col-span-2 space-y-5">
              {youtube?.channel ? (
                <>
                  {/* Channel Stats */}
                  <div className="rounded-2xl border border-[#ff3046]/30 bg-gradient-to-br from-[#16070c] to-[#080b11] p-5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {youtube.channel.thumbnail && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={youtube.channel.thumbnail}
                            alt={youtube.channel.title}
                            className="h-12 w-12 rounded-full border border-[#ff3046]/50 object-cover"
                          />
                        )}
                        <div>
                          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                            <Video className="h-5 w-5 text-[#ff3046]" />
                            {youtube.channel.title}
                          </h2>
                          <p className="font-mono text-xs text-zinc-400">
                            {youtube.channel.customUrl || "YouTube Channel"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3">
                      <div className="rounded-xl border border-white/10 bg-black/50 p-3">
                        <p className="font-mono text-[10px] text-zinc-400">SUBSCRIBERS</p>
                        <p className="mt-1 text-xl font-bold text-white">
                          {Number(youtube.channel.subscriberCount).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/50 p-3">
                        <p className="font-mono text-[10px] text-zinc-400">TOTAL VIEWS</p>
                        <p className="mt-1 text-xl font-bold text-cyan-300">
                          {Number(youtube.channel.viewCount).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/50 p-3">
                        <p className="font-mono text-[10px] text-zinc-400">VIDEOS</p>
                        <p className="mt-1 text-xl font-bold text-white">
                          {Number(youtube.channel.videoCount).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Latest Videos */}
                  <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-5 space-y-3">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-zinc-300">
                      Latest Uploads
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {youtube.videos.slice(0, 4).map((vid) => (
                        <a
                          key={vid.id}
                          href={`https://youtube.com/watch?v=${vid.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl border border-white/10 bg-black/50 p-3 hover:border-[#ff3046]/50 transition space-y-1.5"
                        >
                          <p className="text-sm font-medium text-white line-clamp-2">{vid.title}</p>
                          <p className="font-mono text-[11px] text-zinc-400">
                            {Number(vid.viewCount).toLocaleString()} views ·{" "}
                            {Number(vid.likeCount).toLocaleString()} likes ·{" "}
                            {Number(vid.commentCount).toLocaleString()} comments
                          </p>
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* AI Video Ideas */}
                  {youtube.ideas.length > 0 && (
                    <div className="rounded-2xl border border-cyan-400/25 bg-[#080d14] p-5 space-y-3">
                      <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-300">
                        <Lightbulb className="h-4 w-4" />
                        ULTRON Video Ideas &amp; Titles
                      </h3>
                      <div className="space-y-2.5">
                        {youtube.ideas.map((idea, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-white/10 bg-black/50 p-3.5 space-y-1"
                          >
                            <p className="text-sm font-semibold text-white">{idea.title}</p>
                            <p className="text-xs text-cyan-200/90">Hook: {idea.hook}</p>
                            <p className="text-xs text-zinc-400">{idea.angle}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Top Comments & Draft Replies */}
                  <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#ff3046]">
                        <MessageSquare className="h-4 w-4" />
                        Top Comments &amp; Draft Replies
                      </h3>
                      <span className="font-mono text-[10px] text-zinc-400">
                        APPROVAL REQUIRED BEFORE POSTING
                      </span>
                    </div>

                    {youtube.comments.length === 0 ? (
                      <p className="text-xs text-zinc-500">No recent comments found.</p>
                    ) : (
                      <div className="space-y-3">
                        {youtube.comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-xl border border-white/10 bg-black/60 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-white">
                                {comment.authorDisplayName}
                              </span>
                              <span className="font-mono text-[10px] text-zinc-500 truncate max-w-[220px]">
                                on {comment.videoTitle}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-300">{comment.textDisplay}</p>

                            {comment.postedReply ? (
                              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                                <CheckCircle2 className="h-4 w-4" />
                                Posted: “{comment.postedReply}”
                              </div>
                            ) : (
                              <div className="space-y-2 pt-1">
                                <textarea
                                  rows={2}
                                  value={replyEdits[comment.id] ?? ""}
                                  onChange={(e) =>
                                    setReplyEdits((prev) => ({
                                      ...prev,
                                      [comment.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Draft reply..."
                                  className="w-full rounded-lg border border-white/15 bg-[#0a0d13] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={postingId === comment.id || !(replyEdits[comment.id] || "").trim()}
                                  onClick={() => handleApproveAndPostReply(comment.id)}
                                  className="flex items-center gap-1.5 rounded-lg bg-[#ff3046] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ff475b] disabled:opacity-40 cursor-pointer"
                                >
                                  {postingId === comment.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" />
                                  )}
                                  Approve &amp; Post Reply
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#090c12]/85 p-6 text-sm text-zinc-400">
                  {loadingData
                    ? "Loading YouTube channel telemetry..."
                    : "No YouTube channel data available on this Google account."}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default function GoogleHubPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-zinc-400">
          Loading Google Command Hub...
        </div>
      }
    >
      <GoogleHubContent />
    </Suspense>
  );
}

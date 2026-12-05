import type {
  CalendarEventDraft,
  CalendarEventItem,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = dtf.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(hour),
    Number(map.minute),
    Number(map.second)
  );
  return asUtc - date.getTime();
}

function getDayBoundsInTimeZone(timeZone: string): { timeMin: string; timeMax: string } {
  const now = new Date();
  let tz = timeZone || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(now);
  } catch {
    tz = "UTC";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const y = Number(parts.find((p) => p.type === "year")?.value || now.getUTCFullYear());
  const m = Number(parts.find((p) => p.type === "month")?.value || now.getUTCMonth() + 1);
  const d = Number(parts.find((p) => p.type === "day")?.value || now.getUTCDate());

  const utcStartGuess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const offsetMs = getTimeZoneOffsetMs(utcStartGuess, tz);
  const startUtc = new Date(utcStartGuess.getTime() - offsetMs);
  const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000 - 1);

  return {
    timeMin: startUtc.toISOString(),
    timeMax: endUtc.toISOString(),
  };
}

export async function fetchTodayCalendarEvents(
  accessToken: string,
  timeZone = "Asia/Kolkata"
): Promise<CalendarEventItem[]> {
  const { timeMin, timeMax } = getDayBoundsInTimeZone(timeZone);
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "20",
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "Failed to fetch Google Calendar events.");
  }

  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((item: Record<string, unknown>) => {
    const startObj = (item.start || {}) as Record<string, string>;
    const endObj = (item.end || {}) as Record<string, string>;
    return {
      id: String(item.id || ""),
      summary: String(item.summary || "(Untitled Meeting)"),
      start: startObj.dateTime || startObj.date || "",
      end: endObj.dateTime || endObj.date || "",
      location: item.location ? String(item.location) : undefined,
      htmlLink: item.htmlLink ? String(item.htmlLink) : undefined,
      hangoutLink: item.hangoutLink ? String(item.hangoutLink) : undefined,
      description: item.description ? String(item.description) : undefined,
    };
  });
}

export async function createCalendarEvent(
  accessToken: string,
  draft: CalendarEventDraft,
  timeZone = "Asia/Kolkata"
): Promise<CalendarEventItem> {
  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: draft.summary,
      description: draft.description || "Scheduled via ULTRON",
      location: draft.location || undefined,
      start: { dateTime: draft.startIso, timeZone },
      end: { dateTime: draft.endIso, timeZone },
    }),
  });

  const item = await res.json();
  if (!res.ok) {
    throw new Error(item?.error?.message || "Failed to create Google Calendar event.");
  }

  return {
    id: String(item.id || ""),
    summary: String(item.summary || draft.summary),
    start: item.start?.dateTime || item.start?.date || draft.startIso,
    end: item.end?.dateTime || item.end?.date || draft.endIso,
    location: item.location,
    htmlLink: item.htmlLink,
    hangoutLink: item.hangoutLink,
    description: item.description,
  };
}

export async function fetchYouTubeChannelOverview(accessToken: string): Promise<{
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}> {
  const channelRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  const channelJson = await channelRes.json();
  if (!channelRes.ok) {
    throw new Error(channelJson?.error?.message || "Failed to fetch YouTube channel.");
  }

  const rawChannel = channelJson.items?.[0];
  if (!rawChannel) {
    return { channel: null, videos: [], comments: [] };
  }

  const channel: YouTubeChannelStats = {
    id: rawChannel.id,
    title: rawChannel.snippet?.title || "My Channel",
    customUrl: rawChannel.snippet?.customUrl,
    thumbnail: rawChannel.snippet?.thumbnails?.medium?.url || rawChannel.snippet?.thumbnails?.default?.url,
    subscriberCount: rawChannel.statistics?.subscriberCount || "0",
    viewCount: rawChannel.statistics?.viewCount || "0",
    videoCount: rawChannel.statistics?.videoCount || "0",
  };

  const uploadsPlaylistId = rawChannel.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) {
    return { channel, videos: [], comments: [] };
  }

  const playlistRes = await fetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
      uploadsPlaylistId
    )}&maxResults=6`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  const playlistJson = await playlistRes.json();
  const videoIds: string[] = (playlistJson.items || [])
    .map((item: { snippet?: { resourceId?: { videoId?: string } } }) => item.snippet?.resourceId?.videoId)
    .filter(Boolean);

  if (videoIds.length === 0) {
    return { channel, videos: [], comments: [] };
  }

  const videosRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(
      videoIds.join(",")
    )}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  const videosJson = await videosRes.json();

  const videos: YouTubeVideoItem[] = (videosJson.items || []).map(
    (v: {
      id: string;
      snippet?: { title?: string; publishedAt?: string; thumbnails?: { medium?: { url?: string } } };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    }) => ({
      id: v.id,
      title: v.snippet?.title || "Untitled Video",
      publishedAt: v.snippet?.publishedAt || "",
      thumbnail: v.snippet?.thumbnails?.medium?.url,
      viewCount: v.statistics?.viewCount || "0",
      likeCount: v.statistics?.likeCount || "0",
      commentCount: v.statistics?.commentCount || "0",
    })
  );

  // Fetch top comments across the latest 3 videos
  const comments: YouTubeCommentItem[] = [];
  for (const video of videos.slice(0, 3)) {
    try {
      const cRes = await fetch(
        `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(
          video.id
        )}&order=relevance&maxResults=4&textFormat=plainText`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        }
      );
      if (!cRes.ok) continue;
      const cJson = await cRes.json();
      for (const thread of cJson.items || []) {
        const top = thread.snippet?.topLevelComment;
        if (!top?.id || !top?.snippet) continue;
        comments.push({
          id: top.id,
          videoId: video.id,
          videoTitle: video.title,
          authorDisplayName: top.snippet.authorDisplayName || "Viewer",
          authorProfileImageUrl: top.snippet.authorProfileImageUrl,
          textDisplay: top.snippet.textDisplay || "",
          likeCount: Number(top.snippet.likeCount || 0),
          publishedAt: top.snippet.publishedAt || "",
        });
      }
    } catch {
      // Comments may be disabled on a specific video
    }
  }

  return { channel, videos, comments };
}

export async function postYouTubeCommentReply(
  accessToken: string,
  parentId: string,
  textOriginal: string
): Promise<{ id: string; textDisplay: string }> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/comments?part=snippet", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      snippet: {
        parentId,
        textOriginal,
      },
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "Failed to post YouTube comment reply.");
  }

  return {
    id: data.id,
    textDisplay: data.snippet?.textDisplay || textOriginal,
  };
}

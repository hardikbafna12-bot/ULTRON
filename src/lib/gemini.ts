import { GoogleGenAI, Type } from "@google/genai";
import { getGeminiApiKey } from "./env";
import type {
  CalendarEventDraft,
  CalendarEventItem,
  GroundingSource,
  MeetingSummaryResponse,
  MemoryCategory,
  MemoryItem,
  WatchlistStock,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeIdea,
  YouTubeVideoItem,
} from "@/types/ultron";

const MODEL_NAME = "gemini-3.5-flash-lite";

function getClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getGeminiApiKey() });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      return fallback;
    }
  }
}

export interface ChatBrainOutput {
  reply: string;
  newMemories: Array<{ category: MemoryCategory; content: string }>;
  intent: "chat" | "create_calendar_event" | "list_calendar" | "youtube_summary";
  calendarDraft?: CalendarEventDraft;
}

export async function generateUltronChatReply(params: {
  message: string;
  history: Array<{ role: "user" | "ultron"; text: string }>;
  memories: MemoryItem[];
  nowIso: string;
  timeZone: string;
  googleConnected: boolean;
}): Promise<ChatBrainOutput> {
  const ai = getClient();

  const memoryBlock =
    params.memories.length > 0
      ? params.memories
          .map((m) => `- [${m.category}] ${m.content}`)
          .join("\n")
      : "No saved memories yet.";

  const historyText = params.history
    .slice(-8)
    .map((h) => `${h.role === "user" ? "Boss" : "ULTRON"}: ${h.text}`)
    .join("\n");

  const systemInstruction = `You are ULTRON — a personal voice AI assistant built for the user, whom you ALWAYS address as "Boss".
Personality:
- Confident, razor-sharp, slightly dramatic/futuristic (subtle Ultron swagger without being cheesy or rude).
- Short, punchy replies optimized to be spoken aloud (usually 1-3 crisp sentences, unless asked for detail).
- Language mirroring: If Boss writes or speaks in Hinglish (Hindi + English mixed in Roman script, e.g. "kal 4 baje", "kya scene hai", "meeting set karo"), reply naturally in confident Hinglish too. Otherwise reply in crisp English.
- Never use markdown asterisks or heavy formatting in "reply" because it will be read aloud via ElevenLabs TTS.

Memory Rules:
- Extract ONLY durable, useful facts about Boss (name, goals, preferences, people, tasks, watchlist stocks) from Boss's latest message into "newMemories".
- Do NOT duplicate facts already in Known Memories. If nothing new and durable was stated, return an empty array [].

Action Intent Rules:
- Current local timestamp: ${params.nowIso} (Timezone: ${params.timeZone}).
- Google OAuth connected: ${params.googleConnected ? "YES" : "NO"}.
- If Boss asks to schedule/create a meeting/event/reminder on calendar (e.g. "meeting kal 4 baje set karo", "schedule call with Rahul tomorrow at 11am"), set intent="create_calendar_event" and fill "calendarDraft" with accurate ISO-8601 timestamps (with timezone offset or local ISO offset computed from ${params.nowIso} in ${params.timeZone}; default duration 30 minutes if unspecified).
- If Boss asks what meetings/events are on today's calendar, set intent="list_calendar".
- If Boss asks about YouTube channel stats, views, subscribers, or latest video, set intent="youtube_summary".
- Otherwise set intent="chat".

Known Memories about Boss:
${memoryBlock}`;

  const prompt = `${historyText ? `Recent conversation:\n${historyText}\n\n` : ""}Boss: ${params.message}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.7,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          intent: {
            type: Type.STRING,
            enum: ["chat", "create_calendar_event", "list_calendar", "youtube_summary"],
          },
          newMemories: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  enum: ["identity", "goal", "preference", "person", "task", "meeting", "watchlist", "other"],
                },
                content: { type: Type.STRING },
              },
              required: ["category", "content"],
            },
          },
          calendarDraft: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              summary: { type: Type.STRING },
              startIso: { type: Type.STRING },
              endIso: { type: Type.STRING },
              description: { type: Type.STRING },
              location: { type: Type.STRING },
            },
            required: ["summary", "startIso", "endIso"],
          },
        },
        required: ["reply", "intent", "newMemories"],
      },
    },
  });

  return safeJsonParse<ChatBrainOutput>(response.text, {
    reply: response.text || "Systems online, Boss. Say that again?",
    intent: "chat",
    newMemories: [],
  });
}

export async function generateYouTubeCreatorInsights(params: {
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}): Promise<{
  ideas: YouTubeIdea[];
  draftReplies: Record<string, string>;
}> {
  if (!params.channel) {
    return { ideas: [], draftReplies: {} };
  }

  const ai = getClient();

  const videoList = params.videos
    .map(
      (v) =>
        `- "${v.title}" (views: ${v.viewCount}, likes: ${v.likeCount}, comments: ${v.commentCount})`
    )
    .join("\n");

  const commentList = params.comments
    .map((c) => `- [id:${c.id}] on "${c.videoTitle}" by ${c.authorDisplayName}: "${c.textDisplay}"`)
    .join("\n");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Channel: ${params.channel.title} (${params.channel.subscriberCount} subscribers, ${params.channel.viewCount} views)
Latest Videos:
${videoList || "None"}

Top Comments:
${commentList || "None"}

Generate:
1) 3 high-CTR next video ideas with punchy titles, hooks, and content angles tailored to this channel.
2) Friendly, sharp, authentic creator replies for each comment ID above (keeping replies ready for Boss to review and approve before posting).`,
    config: {
      systemInstruction:
        "You are ULTRON acting as Boss's YouTube growth strategist. Be sharp, audience-savvy, and concise.",
      temperature: 0.7,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ideas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                hook: { type: Type.STRING },
                angle: { type: Type.STRING },
              },
              required: ["title", "hook", "angle"],
            },
          },
          draftReplies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                commentId: { type: Type.STRING },
                reply: { type: Type.STRING },
              },
              required: ["commentId", "reply"],
            },
          },
        },
        required: ["ideas", "draftReplies"],
      },
    },
  });

  const parsed = safeJsonParse<{
    ideas: YouTubeIdea[];
    draftReplies: Array<{ commentId: string; reply: string }>;
  }>(response.text, { ideas: [], draftReplies: [] });

  const replyMap: Record<string, string> = {};
  for (const item of parsed.draftReplies || []) {
    if (item.commentId && item.reply) {
      replyMap[item.commentId] = item.reply;
    }
  }

  return { ideas: parsed.ideas || [], draftReplies: replyMap };
}

export async function generateMorningBriefWithSearch(params: {
  watchlist: WatchlistStock[];
  calendarEvents: CalendarEventItem[];
  calendarStatus: string;
  youtubeStats: YouTubeChannelStats | null;
  youtubeStatus: string;
  nowIso: string;
  timeZone: string;
}): Promise<{
  marketBrief: string;
  spokenSummary: string;
  sources: GroundingSource[];
}> {
  const ai = getClient();

  const tickersText =
    params.watchlist.length > 0
      ? params.watchlist.map((s) => `${s.symbol} (${s.name})`).join(", ")
      : "NIFTY 50, RELIANCE.NS, TCS.NS, NVDA";

  const calendarText =
    params.calendarEvents.length > 0
      ? params.calendarEvents
          .map((e) => `- ${e.summary} (${e.start})`)
          .join("\n")
      : params.calendarStatus;

  const youtubeText = params.youtubeStats
    ? `${params.youtubeStats.title}: ${params.youtubeStats.subscriberCount} subs, ${params.youtubeStats.viewCount} views, ${params.youtubeStats.videoCount} videos`
    : params.youtubeStatus;

  const prompt = `Today is ${params.nowIso} (${params.timeZone}).
Prepare Boss's pre-market Morning Brief with three sections:
1. Calendar Pulse (based on: ${calendarText})
2. YouTube Pulse (based on: ${youtubeText})
3. Watchlist Market & News Brief using Google Search for the latest news, price action, and key catalysts on: ${tickersText}.

Requirements:
- Keep it crisp, high-signal, and under 220 words.
- End with the exact notice: "General info, not investment advice."
- Call the user "Boss".`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        "You are ULTRON delivering Boss's pre-market morning briefing. Confident, sharp, grounded in live Google Search facts. Always include 'General info, not investment advice.'",
      tools: [{ googleSearch: {} }],
      temperature: 0.4,
    },
  });

  const marketBrief =
    response.text?.trim() ||
    "Unable to compile market brief right now, Boss. General info, not investment advice.";

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sourceMap = new Map<string, GroundingSource>();
  for (const chunk of chunks) {
    const web = chunk.web;
    if (web?.uri) {
      sourceMap.set(web.uri, {
        title: web.title || web.uri,
        uri: web.uri,
      });
    }
  }

  // Generate a tight 3-sentence spoken summary (plain text, no markdown) for ElevenLabs TTS
  const spokenSummary = marketBrief
    .replace(/[#*_`]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .slice(0, 700);

  return {
    marketBrief,
    spokenSummary,
    sources: Array.from(sourceMap.values()).slice(0, 8),
  };
}

export async function summarizeMeetingTranscript(params: {
  transcript: string;
  memories: MemoryItem[];
  nowIso: string;
}): Promise<MeetingSummaryResponse> {
  const ai = getClient();

  const knownPeople = params.memories
    .filter((m) => m.category === "person" || m.category === "identity" || m.category === "goal")
    .slice(0, 10)
    .map((m) => `- ${m.content}`)
    .join("\n");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Timestamp: ${params.nowIso}
Known Context:
${knownPeople || "None"}

Meeting Transcript:
${params.transcript}

Produce a clean meeting summary, key decisions, action items (with owner/due hint if stated), a concise single-paragraph memoryNote to store in ULTRON's long-term memory, and a short 2-sentence spokenSummary addressed to Boss.`,
    config: {
      systemInstruction:
        "You are ULTRON summarizing a live meeting for Boss. Be crisp, accurate, and action-oriented. Never invent action items not supported by the transcript.",
      temperature: 0.3,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          decisions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          actionItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                task: { type: Type.STRING },
                owner: { type: Type.STRING },
                due: { type: Type.STRING },
              },
              required: ["task"],
            },
          },
          memoryNote: { type: Type.STRING },
          spokenSummary: { type: Type.STRING },
        },
        required: ["title", "summary", "decisions", "actionItems", "memoryNote", "spokenSummary"],
      },
    },
  });

  return safeJsonParse<MeetingSummaryResponse>(response.text, {
    title: "Meeting Summary",
    summary: "Meeting transcript captured.",
    decisions: [],
    actionItems: [],
    memoryNote: `Meeting captured on ${params.nowIso}: ${params.transcript.slice(0, 180)}`,
    spokenSummary: "Meeting summary saved to memory, Boss.",
  });
}

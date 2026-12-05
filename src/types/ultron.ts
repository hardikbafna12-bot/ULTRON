export type MemoryCategory =
  | "identity"
  | "goal"
  | "preference"
  | "person"
  | "task"
  | "meeting"
  | "watchlist"
  | "other";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
  source?: "auto" | "manual" | "meeting";
}

export interface WatchlistStock {
  symbol: string;
  name: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  description?: string;
}

export interface CalendarEventDraft {
  summary: string;
  startIso: string;
  endIso: string;
  description?: string;
  location?: string;
}

export interface YouTubeChannelStats {
  id: string;
  title: string;
  customUrl?: string;
  thumbnail?: string;
  subscriberCount: string;
  viewCount: string;
  videoCount: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail?: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  authorDisplayName: string;
  authorProfileImageUrl?: string;
  textDisplay: string;
  likeCount: number;
  publishedAt: string;
  draftReply?: string;
  postedReply?: string;
}

export interface YouTubeIdea {
  title: string;
  hook: string;
  angle: string;
}

export interface YouTubeDashboardData {
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
  ideas: YouTubeIdea[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MorningBriefResponse {
  dateLabel: string;
  calendarEvents: CalendarEventItem[];
  calendarStatus: string;
  youtubeStats: YouTubeChannelStats | null;
  youtubeStatus: string;
  marketBrief: string;
  spokenSummary: string;
  sources: GroundingSource[];
  disclaimer: string;
}

export interface MeetingActionItem {
  task: string;
  owner?: string;
  due?: string;
}

export interface MeetingSummaryResponse {
  title: string;
  summary: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  memoryNote: string;
  spokenSummary: string;
}

export interface ChatActionCard {
  type: "calendar_created" | "calendar_draft" | "calendar_list" | "youtube_summary";
  title: string;
  event?: CalendarEventItem;
  draft?: CalendarEventDraft;
  events?: CalendarEventItem[];
  needsCalendarWriteScope?: boolean;
  youtube?: {
    channel: YouTubeChannelStats | null;
    latestVideo?: YouTubeVideoItem;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "ultron";
  text: string;
  timestamp: string;
  memoriesSaved?: Array<{ category: MemoryCategory; content: string }>;
  actionCard?: ChatActionCard;
}

export interface GoogleConnectionStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  name?: string;
  picture?: string;
  scopes: string[];
  hasCalendarRead: boolean;
  hasCalendarWrite: boolean;
  hasYouTubeRead: boolean;
  hasYouTubeWrite: boolean;
}

export interface HealthStatus {
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  googleOAuthConfigured: boolean;
}

export type UserRole = 'user' | 'creator' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type VideoStatus = 'published' | 'removed' | 'under_review';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface User {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  role: UserRole;
  status: UserStatus;
  isVerified: boolean;
  createdAt: string;
}

export interface CreatorSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified: boolean;
  bio?: string;
  videoCount?: number;
}

export interface CreatorProfile extends CreatorSummary {
  bio: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  videoCount: number;
  totalViews: number;
  totalLikes: number;
}

export interface VideoItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  fileSizeBytes: number;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  status: VideoStatus;
  createdAt: string;
  likedByMe: boolean;
  openReports?: number;
  creator: CreatorSummary;
}

export interface CommentItem {
  id: string;
  videoId: string;
  body: string;
  createdAt: string;
  author: CreatorSummary;
}

export type LiveStreamStatus = 'live' | 'ended' | 'removed';

export interface LiveStreamItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  thumbnailUrl: string;
  mimeType: string;
  status: LiveStreamStatus;
  viewerCount: number;
  peakViewers: number;
  saveRecording: boolean;
  recordedVideoSlug: string | null;
  startedAt: string;
  endedAt: string | null;
  creator: CreatorSummary;
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  body: string;
  createdAt: string;
  author: CreatorSummary;
}

export interface AdminSetupStatus {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
  hasAnyAdmin: boolean;
}

export interface AdminOverview {
  users: { total: number; suspended: number };
  videos: { total: number; published: number; removed: number; totalViews: number };
  reports: { total: number; open: number };
  comments: { total: number };
}

export interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  isVerified: boolean;
  videoCount: number;
  createdAt: string;
}

export interface AdminReportRow {
  id: string;
  videoId: string;
  videoTitle: string;
  videoSlug: string;
  videoStatus: VideoStatus;
  videoThumbnail: string;
  creatorUsername: string;
  creatorDisplayName: string;
  reporterUsername: string | null;
  reporterDisplayName: string | null;
  reason: string;
  details: string;
  status: ReportStatus;
  resolutionNote: string;
  createdAt: string;
}

export const VIDEO_CATEGORIES = [
  'All',
  'Film & Travel',
  'Outdoors',
  'Music',
  'Food & Craft',
  'Technology',
  'Education',
  'Sports',
  'Gaming',
  'General',
] as const;

export const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or hate speech',
  'Inappropriate content',
  'Copyright concern',
  'Dangerous acts',
  'Other',
] as const;

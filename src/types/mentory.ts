import type { UserRole } from '@/types';

export type MentoryRequestStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export type MentorshipStatus = 'active' | 'paused' | 'completed' | 'terminated';
export type MentoryFormat = 'online' | 'in_person' | 'either';
export type MentoryGoalStatus = 'not_started' | 'in_progress' | 'completed';
export type MentoryTaskStatus = 'open' | 'in_progress' | 'completed';
export type MentoryPriority = 'low' | 'normal' | 'high';
export type MentorySessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'missed';
export type MentorySocialPlatform = 'tiktok' | 'snapchat' | 'instagram' | 'facebook' | 'linkedin' | 'reddit' | 'youtube' | 'x' | 'whatsapp' | 'website';
export type MentorySocialLinks = Partial<Record<MentorySocialPlatform, string>>;

export interface MentorProfile {
  ownerId: string;
  displayName: string;
  username?: string;
  usernameLower?: string;
  role: UserRole;
  headline: string;
  biography: string;
  expertise: string[];
  industries: string[];
  languages: string[];
  experienceYears: number;
  formats: MentoryFormat[];
  mentoringMethods?: string[];
  lessonsMade?: number;
  videosPosted?: number;
  followerCount?: number;
  location?: string;
  /** Optional public-facing profile information. Older Firestore documents remain valid. */
  profileImageUrl?: string;
  wallpaperUrl?: string;
  phoneNumber?: string;
  whatsappUsername?: string;
  socialLinks?: MentorySocialLinks;
  additionalLinks?: Array<{ label: string; url: string }>;
  targetAudience?: string[];
  region?: string;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentorFollow {
  id: string;
  followerId: string;
  mentorId: string;
  notificationsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentorRequest {
  id: string;
  menteeId: string;
  menteeName: string;
  menteeRole: UserRole;
  mentorId: string;
  mentorName: string;
  mentorshipType: 'individual';
  objectives: string;
  expectations: string;
  preferredFormat: MentoryFormat;
  relevantBackground: string;
  message: string;
  status: MentoryRequestStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Mentorship {
  id: string;
  requestId: string;
  mentorId: string;
  mentorName: string;
  menteeId: string;
  menteeName: string;
  participants: string[];
  status: MentorshipStatus;
  objectives: string;
  preferredFormat: MentoryFormat;
  chatId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentoryGoal {
  id: string;
  mentorshipId: string;
  createdBy: string;
  title: string;
  outcome: string;
  dueDate: string;
  status: MentoryGoalStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentoryTask {
  id: string;
  mentorshipId: string;
  createdBy: string;
  assigneeId: string;
  title: string;
  description: string;
  dueDate: string;
  priority: MentoryPriority;
  status: MentoryTaskStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentorySession {
  id: string;
  mentorshipId: string;
  createdBy: string;
  title: string;
  objectives: string;
  startAt: string;
  durationMinutes: number;
  timezone: string;
  format: Exclude<MentoryFormat, 'either'>;
  meetingLink?: string;
  location?: string;
  status: MentorySessionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MentoryActivity {
  id: string;
  mentorshipId: string;
  actorId: string;
  kind: string;
  summary: string;
  createdAt?: unknown;
}

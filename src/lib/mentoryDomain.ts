import type { MentoryGoal, MentoryGoalStatus, MentoryPriority, MentorySessionStatus, MentorshipStatus } from '@/types/mentory';

export function validateMentorProfile(input: { displayName: string; headline: string; biography: string; expertise: string[]; experienceYears: number; username?: string; mentoringMethods?: string[]; lessonsMade?: number; videosPosted?: number }): string | null {
  if (!input.displayName.trim() || input.displayName.length > 100) return 'Enter a display name (100 characters maximum).';
  if (!input.headline.trim() || input.headline.length > 140) return 'Enter a headline (140 characters maximum).';
  if (!input.biography.trim() || input.biography.length > 2000) return 'Enter a biography (2,000 characters maximum).';
  if (!Number.isInteger(input.experienceYears) || input.experienceYears < 0 || input.experienceYears > 60) return 'Experience must be between 0 and 60 years.';
  if (input.expertise.length > 12 || input.expertise.some(item => !item.trim() || item.length > 50)) return 'Add up to 12 expertise areas, each no longer than 50 characters.';
  if (input.username && !/^[a-z0-9][a-z0-9._-]{4,29}$/i.test(input.username.replace(/^@+/, '').trim())) return 'Mentor usernames must be 5–30 characters and use letters, numbers, dots, underscores, or hyphens.';
  if ((input.mentoringMethods?.length || 0) > 8 || input.mentoringMethods?.some(item => !item.trim() || item.length > 80)) return 'Choose up to 8 mentoring methods.';
  if ([input.lessonsMade, input.videosPosted].some(value => value !== undefined && (!Number.isInteger(value) || value < 0 || value > 100000))) return 'Lesson and video totals must be between 0 and 100,000.';
  return null;
}

export function normalizeMentorUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidMentorUsername(raw: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{4,29}$/.test(normalizeMentorUsername(raw));
}

export function isMentorUsernameAvailableForUser(currentUserId: string, claimOwnerId: string | null, profileOwnerIds: string[], allowOwnExisting = false): boolean {
  const claimAvailable = claimOwnerId === null || (allowOwnExisting && claimOwnerId === currentUserId);
  const profilesAvailable = profileOwnerIds.every(ownerId => allowOwnExisting && ownerId === currentUserId);
  return claimAvailable && profilesAvailable;
}

export function validateRequest(input: { objectives: string; expectations: string; relevantBackground: string; message: string }): string | null {
  if (input.objectives.trim().length < 10 || input.objectives.length > 1200) return 'Objectives must be 10–1,200 characters.';
  if (input.expectations.length > 1200 || input.relevantBackground.length > 1200 || input.message.length > 1000) return 'One of the request fields is too long.';
  return null;
}

export function canTransitionRequest(from: string, to: string, actor: 'requester' | 'mentor'): boolean {
  if (from === 'pending' && actor === 'requester') return to === 'withdrawn';
  if (from === 'pending' && actor === 'mentor') return to === 'accepted' || to === 'declined';
  if (['declined', 'withdrawn'].includes(from) && actor === 'requester') return to === 'pending';
  return false;
}

const relationshipTransitions: Record<MentorshipStatus, MentorshipStatus[]> = {
  active: ['paused', 'completed', 'terminated'],
  paused: ['active', 'completed', 'terminated'],
  completed: [],
  terminated: [],
};

export function canTransitionMentorship(from: MentorshipStatus, to: MentorshipStatus): boolean {
  return relationshipTransitions[from].includes(to);
}

export function calculateGoalProgress(goals: Array<Pick<MentoryGoal, 'status'>>): number {
  if (goals.length === 0) return 0;
  return Math.round((goals.filter(goal => goal.status === 'completed').length / goals.length) * 100);
}

export function isGoalStatus(value: string): value is MentoryGoalStatus {
  return value === 'not_started' || value === 'in_progress' || value === 'completed';
}

export function isPriority(value: string): value is MentoryPriority {
  return value === 'low' || value === 'normal' || value === 'high';
}

export function isSessionStatus(value: string): value is MentorySessionStatus {
  return value === 'scheduled' || value === 'completed' || value === 'cancelled' || value === 'missed';
}

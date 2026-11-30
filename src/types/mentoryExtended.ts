import type { MentoryFormat } from './mentory';

export type GroupStatus = 'open' | 'closed' | 'completed' | 'cancelled';
export type GroupMembershipStatus = 'pending' | 'active' | 'declined' | 'withdrawn' | 'removed';
export type ProgrammeStatus = 'draft' | 'open' | 'closed' | 'active' | 'completed' | 'cancelled';
export type ProgrammeApplicationStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export type ProgrammeFormat = 'individual' | 'group';

export interface MentoryGroup {
 id: string; ownerId: string; ownerName: string; title: string; description: string; objectives: string;
 capacity: number; format: MentoryFormat; status: GroupStatus; createdAt?: unknown; updatedAt?: unknown;
}
export interface MentoryMembership {
 id: string; groupId: string; userId: string; userName: string; role: 'mentor'|'mentee';
 status: GroupMembershipStatus; createdAt?: unknown; updatedAt?: unknown;
}
export interface MentoryProgramme {
 id: string; organizerId: string; organizerName: string; title: string; description: string; objectives: string;
 eligibility: string; format: ProgrammeFormat; capacity: number; applicationDeadline: string; startDate: string;
 endDate: string; status: ProgrammeStatus; createdAt?: unknown; updatedAt?: unknown;
}
export interface ProgrammeApplication {
 id: string; programmeId: string; applicantId: string; applicantName: string; statement: string;
 status: ProgrammeApplicationStatus; createdAt?: unknown; updatedAt?: unknown;
}
export interface ProgrammeEnrollment {
 id: string; programmeId: string; participantId: string; participantName: string;
 status: 'active'|'completed'|'withdrawn'; createdAt?: unknown;
}
export interface MentoryMilestone {
 id: string; mentorshipId: string; createdBy: string; goalId?: string; title: string; outcome: string;
 dueDate: string; status: 'not_started'|'in_progress'|'completed'; createdAt?: unknown; updatedAt?: unknown;
}

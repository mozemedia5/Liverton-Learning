import { describe, expect, it } from 'vitest';
import type { ZoomLesson } from '@/lib/zoomService';
import {
  buildLessonAnalyses,
  formatMoney,
  lessonKindOf,
  summariseMentorEarnings,
  type MentorEarningPayment,
} from './mentorEarningsDomain';

const live: ZoomLesson = {
  id: 'live-1', title: 'Live Algebra', teacherId: 'mentor-1', teacherName: 'Mentor One',
  scheduledDate: '2999-01-01T10:00:00.000Z', duration: 60, enrollmentFee: 25000, price: 25000,
  currency: 'UGX', kind: 'live', status: 'scheduled', maxStudents: 10,
};
const video: ZoomLesson = {
  id: 'video-1', title: 'Recorded Biology', teacherId: 'mentor-1', teacherName: 'Mentor One',
  scheduledDate: '2026-01-01T10:00:00.000Z', duration: 0, enrollmentFee: 10000, price: 10000,
  currency: 'UGX', kind: 'video', status: 'completed',
};

const enrollments = [
  { id: 'e1', lessonId: 'live-1', studentId: 's1', studentName: 'Amina N', enrolledAt: '2026-12-01T09:00:00.000Z', status: 'enrolled', paymentId: 'pay-1' },
  { id: 'e2', lessonId: 'live-1', studentId: 's2', studentName: 'Brian K', enrolledAt: '2026-12-02T09:00:00.000Z', status: 'enrolled', teamId: 'team-1', teamName: 'Team Alpha' },
  { id: 'e3', lessonId: 'video-1', studentId: 's3', studentName: 'Carol M', enrolledAt: '2026-12-03T09:00:00.000Z', status: 'attended', paymentId: 'pay-2' },
];

const payments: MentorEarningPayment[] = [
  { id: 'pay-1', lessonId: 'live-1', kind: 'live', itemTitle: 'Live Algebra', buyerName: 'Amina N', amount: 25000, currency: 'UGX', status: 'completed', date: new Date('2026-12-01T09:00:00.000Z') },
  { id: 'pay-2', lessonId: 'video-1', kind: 'video', itemTitle: 'Recorded Biology', buyerName: 'Carol M', amount: 10000, currency: 'UGX', status: 'completed', date: new Date('2026-12-03T09:00:00.000Z') },
  { id: 'pay-3', lessonId: 'live-1', kind: 'live', itemTitle: 'Live Algebra', buyerName: 'Pending Pete', amount: 25000, currency: 'UGX', status: 'pending', date: new Date('2026-12-04T09:00:00.000Z') },
  { id: 'pay-4', courseId: 'course-1', kind: 'course', itemTitle: 'Physics Module', buyerName: 'David O', amount: 30000, currency: 'UGX', status: 'completed', date: new Date('2026-12-05T09:00:00.000Z') },
];

describe('mentor earnings domain', () => {
  it('classifies live vs video lessons, defaulting older docs to live', () => {
    expect(lessonKindOf(live)).toBe('live');
    expect(lessonKindOf(video)).toBe('video');
    expect(lessonKindOf({} as ZoomLesson)).toBe('live');
  });

  it('counts registrations per lesson with names and how each seat was obtained', () => {
    const analyses = buildLessonAnalyses([live, video], enrollments, payments);
    const liveAnalysis = analyses.find((a) => a.lesson.id === 'live-1')!;
    expect(liveAnalysis.registeredCount).toBe(2);
    expect(liveAnalysis.paidCount).toBe(1);
    expect(liveAnalysis.teamCount).toBe(1);
    expect(liveAnalysis.registrations.map((r) => r.studentName)).toEqual(['Brian K', 'Amina N']);
    expect(liveAnalysis.capacityUsedPct).toBe(20);
  });

  it('only counts completed payments as earned, split by live, video and course', () => {
    const summary = summariseMentorEarnings([live, video], enrollments, payments, new Date('2026-12-28T00:00:00.000Z'));
    expect(summary.earnedFromLive).toBe(25000);
    expect(summary.earnedFromVideos).toBe(10000);
    expect(summary.earnedFromCourses).toBe(30000);
    expect(summary.totalEarned).toBe(65000);
    expect(summary.totalPayments).toBe(3);
    expect(summary.paidRegistrations).toBe(3);
    expect(summary.totalRegistrations).toBe(3);
    expect(summary.nextLiveLesson?.lesson.id).toBe('live-1');
    expect(summary.upcomingLiveCount).toBe(1);
  });

  it('returns honest zeros with no data instead of fabricated figures', () => {
    const summary = summariseMentorEarnings([], [], []);
    expect(summary.totalEarned).toBe(0);
    expect(summary.totalRegistrations).toBe(0);
    expect(summary.nextLiveLesson).toBeNull();
    expect(summary.lessons).toEqual([]);
  });

  it('formats money with its currency', () => {
    expect(formatMoney(25000, 'UGX')).toBe('UGX 25,000');
    expect(formatMoney(Number.NaN, 'UGX')).toBe('UGX 0');
  });
});

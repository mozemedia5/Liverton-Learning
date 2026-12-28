import type { ZoomLesson } from '@/lib/zoomService';
import { lessonCurrency, lessonPrice } from '@/components/lessons/lessonUi';

/**
 * Pure domain logic for the mentor (teacher) earnings dashboard.
 *
 * Everything here is derived from real Firestore documents — the mentor's
 * `zoomLessons`, their `studentEnrollments` (registrations) and completed
 * `payments`. Nothing is fabricated: when there is no data the numbers are 0
 * and the UI shows an honest empty state.
 */

export type LessonKind = 'live' | 'video';

export interface MentorEarningPayment {
  id: string;
  lessonId?: string;
  courseId?: string;
  /** 'live' | 'video' | 'course' when known from the payment/lesson. */
  kind?: LessonKind | 'course';
  itemTitle: string;
  buyerName: string;
  amount: number;
  currency: string;
  status: string;
  date?: Date | null;
}

export interface LessonRegistration {
  id: string;
  lessonId: string;
  studentId: string;
  studentName: string;
  enrolledAt?: Date | null;
  status: string;
  /** How the seat was obtained: direct payment, team purchase, or free enrolment. */
  via: 'paid' | 'team' | 'free' | 'unknown';
  teamName?: string;
}

export interface LessonAnalysis {
  lesson: ZoomLesson;
  kind: LessonKind;
  price: number;
  currency: string;
  registrations: LessonRegistration[];
  registeredCount: number;
  paidCount: number;
  teamCount: number;
  freeCount: number;
  capacity: number | null;
  capacityUsedPct: number | null;
  /** Gross collected for this lesson from completed payments (payments currency). */
  grossCollected: number;
  payments: MentorEarningPayment[];
}

export interface MentorEarningsSummary {
  lessons: LessonAnalysis[];
  liveLessons: LessonAnalysis[];
  videoLessons: LessonAnalysis[];
  coursePayments: MentorEarningPayment[];
  totalRegistrations: number;
  upcomingLiveCount: number;
  nextLiveLesson: LessonAnalysis | null;
  currency: string;
  totalEarned: number;
  earnedFromLive: number;
  earnedFromVideos: number;
  earnedFromCourses: number;
  paidRegistrations: number;
  totalPayments: number;
}

export function lessonKindOf(lesson: Pick<ZoomLesson, 'kind'>): LessonKind {
  return lesson.kind === 'video' ? 'video' : 'live';
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    const d = (value as { toDate: () => Date }).toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return new Date((value as { toMillis: () => number }).toMillis());
  }
  if (typeof value === 'number') return new Date(value < 100000000000 ? value * 1000 : value);
  const parsed = new Date(value as string);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function registrationVia(enrollment: Record<string, unknown>, lesson: ZoomLesson): LessonRegistration['via'] {
  if (typeof enrollment.teamId === 'string' && enrollment.teamId) return 'team';
  if (typeof enrollment.paymentId === 'string' && enrollment.paymentId) return 'paid';
  if (lessonPrice(lesson) > 0) return 'paid';
  return 'free';
}

/**
 * Build the per-lesson analysis for every lesson the mentor owns, joining
 * registrations (studentEnrollments) and completed payments by lessonId.
 */
export function buildLessonAnalyses(
  lessons: ZoomLesson[],
  enrollments: Array<Record<string, unknown> & { id: string }>,
  payments: MentorEarningPayment[],
): LessonAnalysis[] {
  const byLesson = new Map<string, LessonRegistration[]>();
  for (const e of enrollments) {
    const lessonId = String(e.lessonId || '');
    if (!lessonId) continue;
    const lesson = lessons.find((l) => l.id === lessonId);
    const registration: LessonRegistration = {
      id: e.id,
      lessonId,
      studentId: String(e.studentId || ''),
      studentName: String(e.studentName || '') || 'Liverton learner',
      enrolledAt: toDate(e.enrolledAt),
      status: String(e.status || 'enrolled'),
      via: lesson ? registrationVia(e, lesson) : 'unknown',
      teamName: typeof e.teamName === 'string' && e.teamName ? e.teamName : undefined,
    };
    const list = byLesson.get(lessonId) || [];
    list.push(registration);
    byLesson.set(lessonId, list);
  }

  const paymentsByLesson = new Map<string, MentorEarningPayment[]>();
  for (const p of payments) {
    if (!p.lessonId) continue;
    const list = paymentsByLesson.get(p.lessonId) || [];
    list.push(p);
    paymentsByLesson.set(p.lessonId, list);
  }

  return lessons.map((lesson) => {
    const registrations = (byLesson.get(lesson.id) || []).sort(
      (a, b) => (b.enrolledAt?.getTime() || 0) - (a.enrolledAt?.getTime() || 0),
    );
    const lessonPayments = (paymentsByLesson.get(lesson.id) || []).filter((p) => p.status === 'completed');
    const price = lessonPrice(lesson);
    const capacity = lesson.maxStudents && lesson.maxStudents > 0 ? lesson.maxStudents : null;
    return {
      lesson,
      kind: lessonKindOf(lesson),
      price,
      currency: lessonCurrency(lesson),
      registrations,
      registeredCount: registrations.length,
      paidCount: registrations.filter((r) => r.via === 'paid').length,
      teamCount: registrations.filter((r) => r.via === 'team').length,
      freeCount: registrations.filter((r) => r.via === 'free').length,
      capacity,
      capacityUsedPct: capacity ? Math.min(100, Math.round((registrations.length / capacity) * 100)) : null,
      grossCollected: lessonPayments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0),
      payments: lessonPayments,
    };
  });
}

export function summariseMentorEarnings(
  lessons: ZoomLesson[],
  enrollments: Array<Record<string, unknown> & { id: string }>,
  payments: MentorEarningPayment[],
  now: Date = new Date(),
): MentorEarningsSummary {
  const analyses = buildLessonAnalyses(lessons, enrollments, payments);
  const liveLessons = analyses.filter((a) => a.kind === 'live');
  const videoLessons = analyses.filter((a) => a.kind === 'video');
  const coursePayments = payments.filter((p) => p.courseId && !p.lessonId && p.status === 'completed');

  const completed = payments.filter((p) => p.status === 'completed');
  const currency =
    lessons[0]?.currency?.toUpperCase() ||
    completed.find((p) => p.currency)?.currency?.toUpperCase() ||
    'UGX';

  const earnedFromLive = liveLessons.reduce((s, a) => s + a.grossCollected, 0);
  const earnedFromVideos = videoLessons.reduce((s, a) => s + a.grossCollected, 0);
  const earnedFromCourses = coursePayments.reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0);

  const upcomingLive = liveLessons
    .filter((a) => {
      if (a.lesson.status === 'cancelled' || a.lesson.status === 'completed') return false;
      const start = a.lesson.scheduledDate ? new Date(a.lesson.scheduledDate) : null;
      return !start || Number.isNaN(start.getTime()) || start.getTime() >= now.getTime();
    })
    .sort((a, b) => {
      const at = a.lesson.scheduledDate ? new Date(a.lesson.scheduledDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bt = b.lesson.scheduledDate ? new Date(b.lesson.scheduledDate).getTime() : Number.MAX_SAFE_INTEGER;
      return at - bt;
    });

  return {
    lessons: analyses,
    liveLessons,
    videoLessons,
    coursePayments,
    totalRegistrations: analyses.reduce((s, a) => s + a.registeredCount, 0),
    upcomingLiveCount: upcomingLive.length,
    nextLiveLesson: upcomingLive[0] || null,
    currency,
    totalEarned: earnedFromLive + earnedFromVideos + earnedFromCourses,
    earnedFromLive,
    earnedFromVideos,
    earnedFromCourses,
    paidRegistrations: analyses.reduce((s, a) => s + a.paidCount + a.teamCount, 0),
    totalPayments: completed.length,
  };
}

/** Format an amount in its currency, e.g. "UGX 25,000". */
export function formatMoney(amount: number, currency: string): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return `${(currency || 'UGX').toUpperCase()} ${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function formatDateTime(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return 'Date not recorded';
  return `${dateFmt.format(date)} · ${timeFmt.format(date)}`;
}

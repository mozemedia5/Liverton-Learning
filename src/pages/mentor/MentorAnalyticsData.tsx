import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToTeacherCourses } from '@/services/courseService';
import {
  subscribeToMentorLessons,
  subscribeToMentorPayments,
  subscribeToPayoutAccount,
  subscribeToPayoutRequests,
  subscribeToRegistrations,
  type MentorPayoutAccount,
  type PayoutRequest,
} from '@/services/mentorEarningsService';
import {
  summariseMentorEarnings,
  type MentorEarningPayment,
  type MentorEarningsSummary,
} from '@/lib/mentorEarningsDomain';
import type { ZoomLesson } from '@/lib/zoomService';

export interface MentorAnalyticsData {
  lessons: ZoomLesson[];
  enrollments: Array<Record<string, unknown> & { id: string }>;
  payments: MentorEarningPayment[];
  courseIds: string[];
  account: MentorPayoutAccount | null;
  payoutRequests: PayoutRequest[];
  summary: MentorEarningsSummary;
  loading: boolean;
  loadFailed: boolean;
  currency: string;
  totalEarned: number;
  paidOut: number;
  pending: number;
  available: number;
}

export function useMentorAnalyticsData(): MentorAnalyticsData {
  const { currentUser } = useAuth();
  const mentorId = currentUser?.uid || '';
  const [lessons, setLessons] = useState<ZoomLesson[]>([]);
  const [enrollments, setEnrollments] = useState<Array<Record<string, unknown> & { id: string }>>([]);
  const [payments, setPayments] = useState<MentorEarningPayment[]>([]);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [account, setAccount] = useState<MentorPayoutAccount | null>(null);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const lessonIdsKey = useMemo(() => lessons.map((l) => l.id).sort().join(','), [lessons]);
  const courseIdsKey = courseIds.join(',');

  useEffect(() => {
    if (!mentorId) return;
    let received = false;
    const unsubs = [
      subscribeToMentorLessons(
        mentorId,
        (next) => {
          received = true;
          setLoadFailed(false);
          setLoading(false);
          setLessons(next);
        },
        () => {
          if (!received) {
            setLoadFailed(true);
            setLoading(false);
          }
        },
      ),
      subscribeToTeacherCourses(mentorId, (courses) => setCourseIds(courses.map((c) => c.id))),
      subscribeToPayoutAccount(mentorId, setAccount),
      subscribeToPayoutRequests(mentorId, setPayoutRequests),
    ];
    return () => unsubs.forEach((u) => u());
  }, [mentorId]);

  useEffect(() => {
    if (!mentorId || !lessonIdsKey) {
      setEnrollments([]);
      setPayments([]);
      return;
    }
    const ids = lessonIdsKey.split(',');
    const courses = courseIdsKey ? courseIdsKey.split(',') : [];
    const unsubEnrollments = subscribeToRegistrations(ids, setEnrollments);
    const unsubPayments = subscribeToMentorPayments(mentorId, ids, courses, setPayments);
    return () => {
      unsubEnrollments();
      unsubPayments();
    };
  }, [mentorId, lessonIdsKey, courseIdsKey]);

  const summary = useMemo(
    () => summariseMentorEarnings(lessons, enrollments, payments),
    [lessons, enrollments, payments],
  );

  const currency = account?.currency || summary.currency;
  const totalEarned = account ? account.totalEarned : summary.totalEarned;
  const paidOut = account?.totalPaidOut || 0;
  const pending =
    account?.pendingWithdrawals ||
    payoutRequests.filter((r) => r.status === 'pending').reduce((s, r) => s + r.amount, 0);
  const available = account
    ? account.availableBalance
    : Math.max(0, totalEarned - paidOut - pending);

  return {
    lessons,
    enrollments,
    payments,
    courseIds,
    account,
    payoutRequests,
    summary,
    loading,
    loadFailed,
    currency,
    totalEarned,
    paidOut,
    pending,
    available,
  };
}

export function MentorAnalyticsShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300"
      >
        <ArrowLeft size={16} /> Back to dashboard
      </button>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">{subtitle}</p> : null}
      </header>
      {children}
    </main>
  );
}

export function AnalyticsLoading({ label = 'Loading your analysis…' }: { label?: string }) {
  return <p className="py-8 text-sm text-slate-500 dark:text-slate-400">{label}</p>;
}

export function AnalyticsEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-slate-700">
      <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{body}</p>
    </div>
  );
}

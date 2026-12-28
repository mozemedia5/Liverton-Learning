import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CircleDollarSign,
  Coins,
  History,
  LayoutGrid,
  Play,
  Plus,
  Radio,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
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
  formatDateTime,
  formatMoney,
  summariseMentorEarnings,
  type MentorEarningPayment,
} from '@/lib/mentorEarningsDomain';
import { formatLessonTime } from '@/components/lessons/lessonUi';
import type { ZoomLesson } from '@/lib/zoomService';

/**
 * Compact mentor panel for the dashboard, styled after a wallet home screen:
 * a dark top band with the mentor's name, a payout wallet card, then a light
 * sheet overlapping it with pill tabs and a grid of tappable icon tiles.
 * Colours and type are Liverton's own (ink surfaces, green accent, app fonts).
 *
 * Every figure is real: lessons from `zoomLessons`, registrations from
 * `studentEnrollments`, earnings from completed `payments`, and the payout
 * balance from the server-maintained `mentorPayouts` account. Each tile,
 * card half and row navigates to the matching deep-analysis page.
 */

type TabId = 'overview' | 'lessons' | 'money';

interface Tile {
  label: string;
  value?: string;
  icon: ComponentType<{ className?: string }>;
  path: string;
  emphasis?: boolean;
}

function compactMoney(amount: number, currency: string): string {
  const value = Number.isFinite(amount) ? amount : 0;
  const cur = (currency || 'UGX').toUpperCase();
  if (value >= 1_000_000) return `${cur} ${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${cur} ${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return `${cur} ${value.toLocaleString()}`;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'lessons', label: 'Lessons' },
  { id: 'money', label: 'Money' },
];

export default function MentorEarningsSection() {
  const navigate = useNavigate();
  const { currentUser, userData, userRole } = useAuth();
  const mentorId = currentUser?.uid || '';
  const isMentor = userRole === 'teacher';
  const mentorName = userData?.fullName?.trim() || 'Mentor';

  const [lessons, setLessons] = useState<ZoomLesson[]>([]);
  const [enrollments, setEnrollments] = useState<Array<Record<string, unknown> & { id: string }>>([]);
  const [payments, setPayments] = useState<MentorEarningPayment[]>([]);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [account, setAccount] = useState<MentorPayoutAccount | null>(null);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<TabId>('overview');
  const [walletView, setWalletView] = useState<'available' | 'earned'>('available');

  const lessonIds = useMemo(() => lessons.map((l) => l.id).sort(), [lessons]);
  const lessonIdsKey = lessonIds.join(',');
  const courseIdsKey = courseIds.join(',');

  useEffect(() => {
    if (!mentorId || !isMentor) return;
    let receivedLessons = false;
    const unsubLessons = subscribeToMentorLessons(
      mentorId,
      (next) => {
        receivedLessons = true;
        setLoadFailed(false);
        setLoading(false);
        setLessons(next);
      },
      () => {
        if (!receivedLessons) {
          setLoadFailed(true);
          setLoading(false);
        }
      },
    );
    const unsubCourses = subscribeToTeacherCourses(mentorId, (courses) => {
      setCourseIds(courses.map((c) => c.id));
    });
    const unsubAccount = subscribeToPayoutAccount(mentorId, setAccount);
    const unsubRequests = subscribeToPayoutRequests(mentorId, setPayoutRequests);
    return () => {
      unsubLessons();
      unsubCourses();
      unsubAccount();
      unsubRequests();
    };
  }, [mentorId, isMentor]);

  useEffect(() => {
    if (!mentorId || !isMentor || !lessonIdsKey) {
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
  }, [mentorId, isMentor, lessonIdsKey, courseIdsKey]);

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
  const available = account ? account.availableBalance : Math.max(0, totalEarned - paidOut - pending);

  const nextLesson = summary.nextLiveLesson;

  const tiles: Tile[] = useMemo(() => {
    const registrations: Tile = {
      label: 'Registrations',
      value: String(summary.totalRegistrations),
      icon: Users,
      path: '/mentor/analytics/registrations',
    };
    const nextLive: Tile = {
      label: 'Next live',
      value: nextLesson
        ? `${nextLesson.registeredCount} joined`
        : `${summary.upcomingLiveCount} upcoming`,
      icon: CalendarClock,
      path: nextLesson ? `/mentor/analytics/lessons/${nextLesson.lesson.id}` : '/mentor/analytics/registrations',
    };
    const earned: Tile = {
      label: 'Earned',
      value: compactMoney(totalEarned, currency),
      icon: CircleDollarSign,
      path: '/mentor/analytics/earnings',
    };
    const paidToYou: Tile = {
      label: 'Paid to you',
      value: compactMoney(paidOut, currency),
      icon: Wallet,
      path: '/mentor/analytics/payouts',
    };
    const availableTile: Tile = {
      label: 'Available',
      value: compactMoney(available, currency),
      icon: Banknote,
      path: '/mentor/analytics/payouts',
    };
    const withdraw: Tile = {
      label: 'Withdraw',
      value: 'Cash out',
      icon: Coins,
      path: '/mentor/analytics/payouts',
      emphasis: true,
    };
    const deepAnalysis: Tile = {
      label: 'Deep analysis',
      icon: BarChart3,
      path: '/mentor/analytics',
    };
    const allLessons: Tile = {
      label: 'All lessons',
      value: `${summary.liveLessons.length + summary.videoLessons.length} lessons`,
      icon: LayoutGrid,
      path: '/mentor/analytics',
    };

    if (tab === 'lessons') {
      return [
        {
          label: 'Live lessons',
          value: `${summary.liveLessons.length} scheduled`,
          icon: Radio,
          path: '/mentor/analytics/registrations',
        },
        {
          label: 'Video lessons',
          value: `${summary.videoLessons.length} posted`,
          icon: Play,
          path: '/mentor/analytics/registrations',
        },
        registrations,
        nextLive,
        {
          label: 'Upcoming',
          value: `${summary.upcomingLiveCount} to teach`,
          icon: CalendarDays,
          path: '/mentor/analytics/registrations',
        },
        allLessons,
        {
          label: 'Post a lesson',
          value: 'Add new',
          icon: Plus,
          path: '/mentory',
        },
        deepAnalysis,
      ];
    }

    if (tab === 'money') {
      return [
        earned,
        {
          label: 'From live',
          value: compactMoney(summary.earnedFromLive, currency),
          icon: Radio,
          path: '/mentor/analytics/earnings',
        },
        {
          label: 'From videos',
          value: compactMoney(summary.earnedFromVideos, currency),
          icon: Play,
          path: '/mentor/analytics/earnings',
        },
        paidToYou,
        availableTile,
        withdraw,
        {
          label: 'Payout history',
          value: pending > 0 ? 'Processing' : 'View all',
          icon: History,
          path: '/mentor/analytics/payouts',
        },
        {
          label: 'Earnings',
          value: `${summary.totalPayments} payments`,
          icon: BarChart3,
          path: '/mentor/analytics/earnings',
        },
      ];
    }

    return [registrations, nextLive, earned, paidToYou, availableTile, withdraw, deepAnalysis, allLessons];
  }, [tab, summary, nextLesson, totalEarned, paidOut, available, pending, currency]);

  const topLessons = useMemo(
    () =>
      [...summary.liveLessons, ...summary.videoLessons]
        .sort((a, b) => b.registeredCount - a.registeredCount)
        .slice(0, 3),
    [summary],
  );

  if (!isMentor) return null;

  if (loading) {
    return (
      <section aria-label="Mentor earnings and registrations" className="mt-8">
        <div className="rounded-[26px] border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading your lessons and earnings…</p>
        </div>
      </section>
    );
  }

  if (loadFailed) {
    return (
      <section aria-label="Mentor earnings and registrations" className="mt-8">
        <div className="rounded-[26px] border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            We couldn’t load your earnings just now. Check your connection and reopen this page.
          </p>
        </div>
      </section>
    );
  }

  if (lessons.length === 0) {
    return (
      <section aria-label="Mentor earnings and registrations" className="mt-8">
        <div className="rounded-[26px] border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No lessons yet. Schedule a live lesson or post a video lesson in Mentory, and registrations and earnings will appear here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/mentory')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Video className="h-4 w-4" /> Open Mentory
          </button>
        </div>
      </section>
    );
  }

  const walletAmount = walletView === 'available' ? available : totalEarned;

  return (
    <section aria-label="Mentor earnings and registrations" className="mt-8">
      <h2 className="sr-only">Your lessons and earnings</h2>

      {/* Dark top band: mentor identity + payout wallet card */}
      <div className="rounded-t-[26px] bg-[#121518] px-5 pb-16 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-[#b7f36b]/80 text-sm font-bold text-white"
            >
              {mentorName.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold text-white">{mentorName}</span>
              <span className="block text-xs text-[#98a2ab]">Mentor account</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Open deep analysis"
              onClick={() => navigate('/mentor/analytics')}
              className="grid h-10 w-10 place-items-center rounded-full text-[#b7f36b] transition hover:bg-white/10"
            >
              <BarChart3 className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Open payouts and withdrawals"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="grid h-10 w-10 place-items-center rounded-full text-[#b7f36b] transition hover:bg-white/10"
            >
              <Wallet className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Wallet card */}
        <div className="relative mt-7 rounded-[24px] bg-[#1d2126] px-5 pb-5 pt-7 shadow-lg shadow-black/20">
          <span className="absolute -top-3 left-5 rounded-full bg-[#b7f36b] px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-[#131517]">
            Payouts
          </span>

          <div className="text-center">
            <p className="text-xs font-medium uppercase tracking-wide text-[#98a2ab]">
              {walletView === 'available' ? 'Available balance' : 'Total earned'}
            </p>
            <p className="mt-1.5 text-[28px] font-semibold leading-tight tracking-tight text-white">
              {formatMoney(walletAmount, currency)}
            </p>
            <p className="mt-1 text-xs text-[#98a2ab]">
              Earned {formatMoney(totalEarned, currency)} · Paid out {formatMoney(paidOut, currency)}
              {pending > 0 ? ` · ${formatMoney(pending, currency)} processing` : ''}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 divide-x divide-white/10 border-t border-white/10">
            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="flex items-center justify-center gap-2 pt-4 text-sm font-semibold text-white transition hover:text-[#b7f36b]"
            >
              <Wallet className="h-5 w-5" /> Withdraw
            </button>
            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="flex items-center justify-center gap-2 pt-4 text-sm font-semibold text-white transition hover:text-[#b7f36b]"
            >
              <History className="h-5 w-5" /> History
            </button>
          </div>
        </div>

        {/* Wallet view dots: tap to switch the figure between available and earned */}
        <div className="mt-4 flex items-center justify-center gap-2" role="tablist" aria-label="Wallet amount">
          <button
            type="button"
            role="tab"
            aria-selected={walletView === 'available'}
            aria-label="Show available balance"
            onClick={() => setWalletView('available')}
            className={`h-1.5 rounded-full transition-all duration-300 ${walletView === 'available' ? 'w-6 bg-[#b7f36b]' : 'w-1.5 bg-white/40 hover:bg-white/70'}`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={walletView === 'earned'}
            aria-label="Show total earned"
            onClick={() => setWalletView('earned')}
            className={`h-1.5 rounded-full transition-all duration-300 ${walletView === 'earned' ? 'w-6 bg-[#b7f36b]' : 'w-1.5 bg-white/40 hover:bg-white/70'}`}
          />
        </div>
      </div>

      {/* Light sheet overlapping the dark band: pill tabs + icon tile grid */}
      <div className="relative z-10 -mt-9 rounded-[26px] border border-slate-200/80 bg-white px-4 py-5 shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Mentor shortcuts">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === id
                  ? 'bg-[#b7f36b] text-[#131517]'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => navigate('/mentor/analytics')}
            className="ml-auto inline-flex shrink-0 items-center gap-1 px-2 py-2 text-sm font-semibold text-emerald-700 transition hover:text-emerald-800 dark:text-emerald-300"
          >
            Deep analysis <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-4 gap-x-2 gap-y-6">
          {tiles.map(({ label, value, icon: Icon, path, emphasis }) => (
            <button
              key={`${tab}-${label}`}
              type="button"
              onClick={() => navigate(path)}
              className="group flex flex-col items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none"
              aria-label={`${label}${value ? `, ${value}` : ''}`}
            >
              <span
                className={`grid h-12 w-12 place-items-center rounded-2xl shadow-sm transition sm:h-16 sm:w-16 ${
                  emphasis
                    ? 'bg-[#121518] text-[#b7f36b] group-hover:bg-[#1d2126]'
                    : 'border border-slate-200/80 bg-white text-slate-700 group-hover:border-emerald-300 group-hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:group-hover:border-emerald-700 dark:group-hover:text-emerald-300'
                }`}
              >
                <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
              <span className="text-center leading-tight">
                <span className="block text-[11px] font-semibold text-slate-800 dark:text-slate-100 sm:text-xs">{label}</span>
                {value ? (
                  <span className="mt-0.5 block text-[10px] font-medium text-slate-400 dark:text-slate-500 sm:text-[11px]">{value}</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>

        {nextLesson && (
          <button
            type="button"
            onClick={() => navigate(`/mentor/analytics/lessons/${nextLesson.lesson.id}`)}
            className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-left transition hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-emerald-700"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <CalendarClock className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                Next live lesson: {nextLesson.lesson.title}
              </span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                {formatLessonTime(nextLesson.lesson)} · {nextLesson.registeredCount} registered
                {nextLesson.capacity ? ` of ${nextLesson.capacity}` : ''}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        )}

        {topLessons.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-2 dark:border-slate-800">
            {topLessons.map((a) => (
              <button
                key={a.lesson.id}
                type="button"
                onClick={() => navigate(`/mentor/analytics/lessons/${a.lesson.id}`)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  {a.kind === 'video' ? <Play className="h-3.5 w-3.5" /> : <Radio className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{a.lesson.title}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {a.registeredCount} registered · {formatMoney(a.grossCollected, a.currency)} earned
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
            <p className="px-2 pb-1 pt-1.5 text-xs text-slate-400 dark:text-slate-500">
              Figures update live from your lesson, registration and payment records
              {nextLesson?.registrations[0]?.enrolledAt
                ? ` · most recent registration ${formatDateTime(nextLesson.registrations[0].enrolledAt)}`
                : ''}
              .
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

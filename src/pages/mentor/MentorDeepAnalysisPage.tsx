import { useNavigate } from 'react-router-dom';
import { ArrowRight, CircleDollarSign, Play, Radio, Users, Wallet } from 'lucide-react';
import { formatLessonTime } from '@/components/lessons/lessonUi';
import { formatMoney } from '@/lib/mentorEarningsDomain';
import {
  AnalyticsEmpty,
  AnalyticsLoading,
  MentorAnalyticsShell,
  useMentorAnalyticsData,
} from './MentorAnalyticsData';

export default function MentorDeepAnalysisPage() {
  const navigate = useNavigate();
  const data = useMentorAnalyticsData();
  const { summary, currency } = data;

  const tiles = [
    {
      label: 'Registrations',
      value: String(summary.totalRegistrations),
      note: `${summary.liveLessons.reduce((s, a) => s + a.registeredCount, 0)} live · ${summary.videoLessons.reduce((s, a) => s + a.registeredCount, 0)} video`,
      path: '/mentor/analytics/registrations',
      icon: Users,
    },
    {
      label: 'Earned from live lessons',
      value: formatMoney(summary.earnedFromLive, currency),
      note: `${summary.liveLessons.length} live lesson${summary.liveLessons.length === 1 ? '' : 's'}`,
      path: '/mentor/analytics/earnings',
      icon: Radio,
    },
    {
      label: 'Earned from video lessons',
      value: formatMoney(summary.earnedFromVideos, currency),
      note: `${summary.videoLessons.length} posted video${summary.videoLessons.length === 1 ? '' : 's'}`,
      path: '/mentor/analytics/earnings',
      icon: Play,
    },
    {
      label: 'Paid to your account',
      value: formatMoney(data.paidOut, currency),
      note: data.pending > 0 ? `${formatMoney(data.pending, currency)} withdrawal pending` : 'Nothing pending right now',
      path: '/mentor/analytics/payouts',
      icon: Wallet,
    },
  ];

  return (
    <MentorAnalyticsShell
      title="Deep analysis"
      subtitle="Who registered for each of your live lessons and posted videos, what each one earned, and how your payouts are moving. Everything here is taken from your actual lesson, registration and payment records."
    >
      {data.loading ? (
        <AnalyticsLoading />
      ) : data.loadFailed ? (
        <AnalyticsEmpty
          title="We couldn’t load your analysis"
          body="Check your connection and reopen this page. Your lessons and payments are safe — this is only a loading problem."
        />
      ) : data.lessons.length === 0 ? (
        <AnalyticsEmpty
          title="No lessons yet"
          body="Schedule a live lesson or post a video lesson in Mentory. Registrations, names and earnings will show up here as learners join."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {tiles.map(({ label, value, note, path, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => navigate(path)}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {label} <Icon className="h-4 w-4" />
                </span>
                <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">{value}</strong>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{note}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Total earned <strong className="text-slate-900 dark:text-white">{formatMoney(data.totalEarned, currency)}</strong>
                {' · '}available to withdraw <strong className="text-slate-900 dark:text-white">{formatMoney(data.available, currency)}</strong>
              </p>
              <button
                type="button"
                onClick={() => navigate('/mentor/analytics/payouts')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <CircleDollarSign className="h-4 w-4" /> Withdraw
              </button>
            </div>
          </div>

          <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">Lessons by registration</h2>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {[...summary.liveLessons, ...summary.videoLessons]
              .sort((a, b) => b.registeredCount - a.registeredCount)
              .map((a) => (
                <button
                  key={a.lesson.id}
                  type="button"
                  onClick={() => navigate(`/mentor/analytics/lessons/${a.lesson.id}`)}
                  className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left transition last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {a.kind === 'video' ? <Play className="h-4 w-4" /> : <Radio className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{a.lesson.title}</span>
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                      {a.kind === 'video' ? 'Video lesson' : 'Live lesson'} · {formatLessonTime(a.lesson)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{a.registeredCount} registered</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{formatMoney(a.grossCollected, a.currency)} earned</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
          </div>
        </>
      )}
    </MentorAnalyticsShell>
  );
}

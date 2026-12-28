import { useNavigate } from 'react-router-dom';
import { ArrowRight, Play, Radio } from 'lucide-react';
import { formatDateTime, formatMoney } from '@/lib/mentorEarningsDomain';
import {
  AnalyticsEmpty,
  AnalyticsLoading,
  MentorAnalyticsShell,
  useMentorAnalyticsData,
} from './MentorAnalyticsData';

export default function MentorEarningsPage() {
  const navigate = useNavigate();
  const data = useMentorAnalyticsData();
  const { summary, currency } = data;

  const lessonPayments = data.payments.filter((p) => p.lessonId && p.status === 'completed');
  const coursePayments = data.payments.filter((p) => p.courseId && !p.lessonId && p.status === 'completed');

  return (
    <MentorAnalyticsShell
      title="Earnings analysis"
      subtitle="How much has been earned from your posted video lessons, your scheduled live lessons and your modules — taken from completed learner payments. Tap a lesson to see its payments in detail."
    >
      {data.loading ? (
        <AnalyticsLoading label="Loading earnings…" />
      ) : data.loadFailed ? (
        <AnalyticsEmpty title="We couldn’t load earnings" body="Check your connection and reopen this page." />
      ) : data.lessons.length === 0 && data.payments.length === 0 ? (
        <AnalyticsEmpty
          title="No earnings yet"
          body="When a learner pays for one of your live lessons, posted videos or modules, the amount earned will appear here."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                From live lessons <Radio className="h-4 w-4" />
              </span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(summary.earnedFromLive, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {summary.liveLessons.length} live lesson{summary.liveLessons.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                From video lessons <Play className="h-4 w-4" />
              </span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(summary.earnedFromVideos, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {summary.videoLessons.length} posted video{summary.videoLessons.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">From modules</span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(summary.earnedFromCourses, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {coursePayments.length} module payment{coursePayments.length === 1 ? '' : 's'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Available to withdraw</span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(data.available, currency)}
              </strong>
              <span className="mt-1 block text-xs font-semibold text-emerald-700 dark:text-emerald-300">Open payouts →</span>
            </button>
          </div>

          <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">Earnings by lesson</h2>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {[...summary.liveLessons, ...summary.videoLessons]
              .sort((a, b) => b.grossCollected - a.grossCollected)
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
                      {a.kind === 'video' ? 'Video lesson' : 'Live lesson'} · {a.registeredCount} registered · {a.payments.length} payment{a.payments.length === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-slate-900 dark:text-white">
                    {formatMoney(a.grossCollected, a.currency)}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
            {data.lessons.length === 0 && (
              <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">No lessons yet.</p>
            )}
          </div>

          <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">Recent completed payments</h2>
          {lessonPayments.length === 0 && coursePayments.length === 0 ? (
            <AnalyticsEmpty
              title="No completed payments yet"
              body="Completed learner payments for your lessons and modules will be listed here."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <ul>
                {[...lessonPayments, ...coursePayments]
                  .sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0))
                  .slice(0, 20)
                  .map((p) => {
                    const lesson = p.lessonId ? data.lessons.find((l) => l.id === p.lessonId) : undefined;
                    const isVideo = lesson?.kind === 'video';
                    return (
                      <li key={p.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0 dark:border-slate-800">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          {p.courseId && !p.lessonId ? <Radio className="h-4 w-4" /> : isVideo ? <Play className="h-4 w-4" /> : <Radio className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{p.itemTitle}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                            {p.buyerName} · {p.courseId && !p.lessonId ? 'Module' : isVideo ? 'Video lesson' : 'Live lesson'}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white">{formatMoney(p.amount, p.currency)}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{formatDateTime(p.date)}</span>
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          )}
        </>
      )}
    </MentorAnalyticsShell>
  );
}

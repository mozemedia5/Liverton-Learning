import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CalendarClock, CircleDollarSign, Play, Radio, Users } from 'lucide-react';
import { formatLessonTime, lessonCurrency, lessonPrice } from '@/components/lessons/lessonUi';
import { formatDateTime, formatMoney } from '@/lib/mentorEarningsDomain';
import {
  AnalyticsEmpty,
  AnalyticsLoading,
  MentorAnalyticsShell,
  useMentorAnalyticsData,
} from './MentorAnalyticsData';

function viaLabel(via: string, teamName?: string): string {
  if (via === 'team') return teamName ? `Team · ${teamName}` : 'Team purchase';
  if (via === 'paid') return 'Paid registration';
  if (via === 'free') return 'Free registration';
  return 'Registered';
}

export default function MentorLessonAnalysisPage() {
  const navigate = useNavigate();
  const { lessonId } = useParams<{ lessonId: string }>();
  const data = useMentorAnalyticsData();

  if (data.loading) {
    return (
      <MentorAnalyticsShell title="Lesson analysis">
        <AnalyticsLoading label="Loading this lesson’s analysis…" />
      </MentorAnalyticsShell>
    );
  }

  const analysis = data.summary.lessons.find((a) => a.lesson.id === lessonId);

  if (!analysis) {
    return (
      <MentorAnalyticsShell title="Lesson analysis">
        <AnalyticsEmpty
          title="This lesson isn’t in your list"
          body="It may have been removed, or you may be looking at a lesson that belongs to another mentor."
        />
      </MentorAnalyticsShell>
    );
  }

  const { lesson } = analysis;
  const isVideo = analysis.kind === 'video';
  const price = lessonPrice(lesson);
  const currency = lessonCurrency(lesson);

  const tiles = [
    { label: 'Registered', value: String(analysis.registeredCount), icon: Users },
    {
      label: 'Places filled',
      value: analysis.capacity ? `${analysis.registeredCount} of ${analysis.capacity}` : `${analysis.registeredCount} registered`,
      icon: CalendarClock,
    },
    { label: 'Earned from this lesson', value: formatMoney(analysis.grossCollected, currency), icon: CircleDollarSign },
    {
      label: 'Lesson price',
      value: price > 0 ? formatMoney(price, currency) : 'Free',
      icon: isVideo ? Play : Radio,
    },
  ];

  return (
    <MentorAnalyticsShell
      title={lesson.title}
      subtitle={`${isVideo ? 'Posted video lesson' : 'Scheduled live lesson'} · ${formatLessonTime(lesson)} · ${analysis.paidCount} paid · ${analysis.teamCount} team · ${analysis.freeCount} free registrations`}
    >
      <div className="grid grid-cols-2 gap-3">
        {tiles.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {label} <Icon className="h-4 w-4" />
            </span>
            <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">{value}</strong>
          </div>
        ))}
      </div>

      {analysis.capacityUsedPct !== null && (
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Places filled</span>
            <span>{analysis.capacityUsedPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${analysis.capacityUsedPct}%` }} />
          </div>
        </div>
      )}

      <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">
        Who registered ({analysis.registeredCount})
      </h2>
      {analysis.registrations.length === 0 ? (
        <AnalyticsEmpty
          title="No registrations yet"
          body="No learner has registered for this lesson yet. Names will appear here as soon as someone does."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <ul>
            {analysis.registrations.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0 dark:border-slate-800">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                  {r.studentName.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{r.studentName}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{viaLabel(r.via, r.teamName)}</span>
                </span>
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatDateTime(r.enrolledAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">
        Payments for this lesson ({analysis.payments.length})
      </h2>
      {analysis.payments.length === 0 ? (
        <AnalyticsEmpty
          title="No completed payments yet"
          body={price > 0 ? 'Completed learner payments for this lesson will be listed here.' : 'This is a free lesson, so there are no payments to list.'}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <ul>
            {analysis.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0 dark:border-slate-800">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <CircleDollarSign className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{p.buyerName}</span>
                  <span className="block text-xs capitalize text-slate-500 dark:text-slate-400">{p.status}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">{formatMoney(p.amount, p.currency)}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{formatDateTime(p.date)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        onClick={() => navigate('/mentor/analytics/earnings')}
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
      >
        See earnings across all lessons <ArrowRight className="h-4 w-4" />
      </button>
    </MentorAnalyticsShell>
  );
}

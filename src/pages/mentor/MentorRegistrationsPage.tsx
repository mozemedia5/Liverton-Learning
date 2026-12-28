import { useNavigate } from 'react-router-dom';
import { ArrowRight, Play, Radio } from 'lucide-react';
import { formatLessonTime } from '@/components/lessons/lessonUi';
import { formatDateTime } from '@/lib/mentorEarningsDomain';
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

export default function MentorRegistrationsPage() {
  const navigate = useNavigate();
  const data = useMentorAnalyticsData();
  const analyses = [...data.summary.liveLessons, ...data.summary.videoLessons].sort(
    (a, b) => b.registeredCount - a.registeredCount,
  );

  return (
    <MentorAnalyticsShell
      title="Lesson registrations"
      subtitle="Every learner who registered for your scheduled live lessons and posted video lessons, with the names on each registration. Tap a lesson to open its full breakdown."
    >
      {data.loading ? (
        <AnalyticsLoading label="Loading registrations…" />
      ) : data.loadFailed ? (
        <AnalyticsEmpty title="We couldn’t load registrations" body="Check your connection and reopen this page." />
      ) : data.lessons.length === 0 ? (
        <AnalyticsEmpty
          title="No lessons yet"
          body="When you schedule a live lesson or post a video lesson in Mentory, everyone who registers will be listed here by name."
        />
      ) : (
        <div className="space-y-4">
          {analyses.map((a) => (
            <section
              key={a.lesson.id}
              className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => navigate(`/mentor/analytics/lessons/${a.lesson.id}`)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  {a.kind === 'video' ? <Play className="h-4 w-4" /> : <Radio className="h-4 w-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{a.lesson.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    {a.kind === 'video' ? 'Video lesson' : `Live · ${formatLessonTime(a.lesson)}`} · {a.registeredCount} registered
                    {a.capacity ? ` of ${a.capacity} places` : ''}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              {a.registrations.length === 0 ? (
                <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  No one has registered for this lesson yet.
                </p>
              ) : (
                <ul className="border-t border-slate-100 dark:border-slate-800">
                  {a.registrations.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        {r.studentName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{r.studentName}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{viaLabel(r.via, r.teamName)}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(r.enrolledAt)}
                        {r.status && r.status !== 'enrolled' ? <span className="block capitalize">{r.status}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </MentorAnalyticsShell>
  );
}

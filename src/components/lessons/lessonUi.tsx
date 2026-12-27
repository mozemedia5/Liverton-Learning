import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Clock, Play, Radio, Users, Video } from 'lucide-react';
import type { ZoomLesson } from '@/lib/zoomService';
import { cn } from '@/lib/utils';

export function lessonStart(lesson: ZoomLesson): Date | null {
  if (!lesson.scheduledDate) return null;
  const d = new Date(lesson.scheduledDate);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function lessonEnd(lesson: ZoomLesson): Date | null {
  if (lesson.endDate) {
    const d = new Date(lesson.endDate);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const start = lessonStart(lesson);
  if (!start) return null;
  return new Date(start.getTime() + (lesson.duration || 60) * 60000);
}

export function lessonPrice(lesson: ZoomLesson): number {
  const p = lesson.price ?? lesson.enrollmentFee ?? 0;
  return Number.isFinite(Number(p)) ? Number(p) : 0;
}

export function lessonCurrency(lesson: ZoomLesson): string {
  return (lesson.currency || 'UGX').toUpperCase();
}

export interface TeamPriceBand {
  minMembers: number;
  maxMembers: number | null;
  price: number;
}

export function teamPriceBands(lesson: ZoomLesson): TeamPriceBand[] {
  const raw = lesson.teamPricing;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b) => Number.isFinite(Number(b.price)) && Number(b.price) >= 0)
    .map((b) => ({
      minMembers: Math.max(1, Math.floor(Number(b.minMembers) || 1)),
      maxMembers: b.maxMembers == null ? null : Math.max(1, Math.floor(Number(b.maxMembers))),
      price: Number(b.price),
    }))
    .sort((a, b) => a.minMembers - b.minMembers);
}

export function teamPriceForSize(lesson: ZoomLesson, memberCount: number): TeamPriceBand | null {
  const bands = teamPriceBands(lesson);
  if (!bands.length || !Number.isFinite(memberCount) || memberCount < 1) return null;
  return bands.find((b) => memberCount >= b.minMembers && (b.maxMembers == null || memberCount <= b.maxMembers)) || null;
}

export function formatTeamRange(lesson: ZoomLesson): string | null {
  const bands = teamPriceBands(lesson);
  if (!bands.length) return null;
  const cur = lessonCurrency(lesson);
  const fmt = (n: number) => `${cur} ${n.toLocaleString()}`;
  const parts = bands.map((b) => {
    const size = b.maxMembers == null ? `${b.minMembers}+ members` : b.maxMembers === b.minMembers ? `${b.minMembers} members` : `${b.minMembers}–${b.maxMembers} members`;
    return `${size}: ${fmt(b.price)}`;
  });
  return parts.join(' · ');
}

export function isLiveLesson(lesson: ZoomLesson, now = new Date()): boolean {
  if (lesson.kind === 'video') return false;
  const start = lessonStart(lesson);
  const end = lessonEnd(lesson);
  if (!start) return false;
  if (lesson.status === 'ongoing') return true;
  if (lesson.status === 'completed' || lesson.status === 'cancelled') return false;
  return !!end && start.getTime() <= now.getTime() && end.getTime() >= now.getTime();
}

export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function formatCountdown(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  if (diff <= 0) return 'Starting now';
  const s = Math.floor(diff / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  return `${m}m ${sec}s`;
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function formatLessonTime(lesson: ZoomLesson): string {
  const start = lessonStart(lesson);
  if (!start) return 'Time to be announced';
  const end = lessonEnd(lesson);
  const zone = lesson.timeZone ? ` (${lesson.timeZone})` : '';
  return end
    ? `${dateFmt.format(start)} · ${timeFmt.format(start)} – ${timeFmt.format(end)}${zone}`
    : `${dateFmt.format(start)} · ${timeFmt.format(start)}${zone}`;
}

export function linkifyDescription(text: string): Array<{ text: string; href?: string }> {
  const parts: Array<{ text: string; href?: string }> = [];
  const re = /(https?:\/\/[^\s<]+)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[1], href: match[1] });
    last = match.index + match[1].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function LessonDescription({ text, className }: { text: string; className?: string }) {
  const parts = linkifyDescription(text);
  return (
    <p className={cn('whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300', className)}>
      {parts.map((part, i) =>
        part.href ? (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-300">
            {part.text}
          </a>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}

interface LessonCardProps {
  lesson: ZoomLesson;
  enrolled?: boolean;
  now?: Date;
}

export function LessonCard({ lesson, enrolled = false, now }: LessonCardProps) {
  const navigate = useNavigate();
  const live = isLiveLesson(lesson, now);
  const start = lessonStart(lesson);
  const isVideo = lesson.kind === 'video';
  const price = lessonPrice(lesson);
  const open = () => navigate(`/lessons/${lesson.id}`);

  return (
    <article
      className="group flex h-full cursor-pointer flex-col rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
      onClick={open}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
      aria-label={`Open lesson ${lesson.title}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        {live ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
            <Radio className="h-3.5 w-3.5" /> Live now
          </span>
        ) : isVideo ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white dark:bg-white dark:text-slate-900">
            <Play className="h-3.5 w-3.5" /> Video lesson
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Calendar className="h-3.5 w-3.5" /> Upcoming
          </span>
        )}
        <span className={cn('text-xs font-bold', price > 0 ? 'text-slate-900 dark:text-white' : 'text-emerald-700 dark:text-emerald-300')}>
          {price > 0 ? `${lessonCurrency(lesson)} ${price.toLocaleString()} / person` : 'Free'}
        </span>
      </div>

      <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 dark:text-white">{lesson.title}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">with {lesson.teacherName || 'Mentor'}</p>
      {teamPriceBands(lesson).length > 0 && (
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Team: {formatTeamRange(lesson)}</p>
      )}

      {!isVideo && start && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          {live ? 'Happening now' : `Starts in ${formatCountdown(start, now || new Date())}`}
        </p>
      )}
      {!isVideo && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatLessonTime(lesson)}</p>}

      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
          <Users className="h-3.5 w-3.5" /> {lesson.enrolledCount || 0}{lesson.maxStudents ? ` / ${lesson.maxStudents}` : ''} enrolled
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {isVideo ? <Video className="h-3.5 w-3.5" /> : null}
          {enrolled ? (live ? 'Join now' : 'Enrolled') : isVideo ? 'Watch' : 'View lesson'}
        </span>
      </div>
    </article>
  );
}

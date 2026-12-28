import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, GraduationCap, Play, Radio, Search, Users, Video } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { SEO } from '@/components/SEO';
import { getAllLessons, getStudentEnrolledLessons, type ZoomLesson } from '@/lib/zoomService';
import { listMentorProfiles, listMyMentorFollows } from '@/services/mentoryService';
import type { MentorProfile } from '@/types/mentory';
import { LessonCard, isLiveLesson, lessonStart, useNow } from '@/components/lessons/lessonUi';
import MentorEarningsSection from '@/components/mentor/MentorEarningsSection';

const tiles = [
  { title: 'Mentory', description: 'Mentors you follow and their upcoming live lessons.', path: '/mentory', icon: GraduationCap },
  { title: 'Live lessons', description: 'Join mentor lessons as soon as they start.', path: '#featured-lessons', icon: Radio },
  { title: 'Video lessons', description: 'Watch posted lessons from your mentors.', path: '#featured-lessons', icon: Play },
  { title: 'Post a lesson', description: 'Mentors: upload a video lesson in Mentory.', path: '/mentory', icon: Video },
];

export default function UnifiedDashboard() {
  const navigate = useNavigate();
  const { currentUser, userData } = useAuth();
  const firstName = userData?.fullName?.trim().split(/\s+/)[0] || 'there';
  const now = useNow(1000);

  const [lessons, setLessons] = useState<ZoomLesson[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<Set<string>>(new Set());
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(8);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [allLessons, profiles] = await Promise.all([
          getAllLessons().catch(() => [] as ZoomLesson[]),
          listMentorProfiles().catch(() => [] as MentorProfile[]),
        ]);
        if (!active) return;
        setLessons(Array.isArray(allLessons) ? allLessons : []);
        setMentors(Array.isArray(profiles) ? profiles.filter((p) => p.isPublished) : []);
        if (currentUser?.uid) {
          const [enrolled, follows] = await Promise.all([
            getStudentEnrolledLessons(currentUser.uid).catch(() => [] as ZoomLesson[]),
            listMyMentorFollows(currentUser.uid).catch(() => []),
          ]);
          if (!active) return;
          setEnrolledIds(new Set((enrolled || []).map((l) => l.id)));
          setFollowingIds(new Set((follows || []).map((f) => f.mentorId)));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [currentUser?.uid]);

  const featured = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = lessons.filter((l) => l.status !== 'cancelled');
    const upcomingLive = pool
      .filter((l) => l.kind !== 'video')
      .sort((a, b) => {
        const aLive = isLiveLesson(a, now) ? 0 : 1;
        const bLive = isLiveLesson(b, now) ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        return (lessonStart(a)?.getTime() ?? Number.MAX_SAFE_INTEGER) - (lessonStart(b)?.getTime() ?? Number.MAX_SAFE_INTEGER);
      });
    const videos = pool.filter((l) => l.kind === 'video');
    const combined = [...upcomingLive, ...videos];
    if (!q) return combined;
    return combined.filter((l) =>
      l.title.toLowerCase().includes(q) ||
      (l.teacherName || '').toLowerCase().includes(q) ||
      (l.category || '').toLowerCase().includes(q) ||
      (l.description || '').toLowerCase().includes(q),
    );
  }, [lessons, search, now]);

  const followingMentors = useMemo(
    () => mentors.filter((m) => followingIds.has(m.ownerId)),
    [mentors, followingIds],
  );

  const mentorUpcoming = (mentorId: string) =>
    lessons
      .filter((l) => l.teacherId === mentorId && l.kind !== 'video' && l.status !== 'cancelled')
      .sort((a, b) => (lessonStart(a)?.getTime() ?? 0) - (lessonStart(b)?.getTime() ?? 0))[0];

  const visible = featured.slice(0, visibleCount);

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <SEO title="GoLearn | Your account" description="Your GoLearn dashboard: featured live lessons, mentors you follow, and quick access." noIndex />
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Welcome, {firstName}</h1>
        <p className="mt-1.5 max-w-2xl text-slate-600 dark:text-slate-300">Live lessons from your mentors, upcoming sessions, and everything you need in two-tap reach.</p>
      </header>

      {/* Mentors: registrations, earnings and payouts for your own lessons */}
      <MentorEarningsSection />

      {/* Square shortcut tiles — 2 columns, no duplicates of the navbar */}
      <section aria-label="Quick access" className="grid grid-cols-2 gap-3 sm:gap-4">
        {tiles.map(({ title, description, path, icon: Icon }) => (
          <button
            key={title}
            onClick={() => {
              if (path.startsWith('#')) document.querySelector(path)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              else navigate(path);
            }}
            className="group flex aspect-square flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 sm:p-5"
          >
            <span className="inline-flex w-fit rounded-xl bg-emerald-50 p-3 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon className="h-5 w-5" /></span>
            <span>
              <span className="block font-semibold text-slate-900 dark:text-white">{title}</span>
              <span className="mt-1 line-clamp-2 block text-sm leading-5 text-slate-600 dark:text-slate-300">{description}</span>
            </span>
          </button>
        ))}
      </section>

      {/* Mentors the user follows + their next live lesson */}
      {followingMentors.length > 0 && (
        <section aria-label="Mentors you follow" className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Mentors you follow</h2>
            <button onClick={() => navigate('/mentory')} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-300">All mentors <ArrowRight className="h-4 w-4" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {followingMentors.slice(0, 4).map((mentor) => {
              const next = mentorUpcoming(mentor.ownerId);
              return (
                <button
                  key={mentor.ownerId}
                  onClick={() => navigate(`/mentory/profile/${mentor.ownerId}`)}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-50 text-base font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                    {mentor.profileImageUrl ? <img src={mentor.profileImageUrl} alt="" className="h-full w-full object-cover" /> : mentor.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900 dark:text-white">{mentor.displayName}</span>
                    <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{mentor.headline}</span>
                    {next ? (
                      <span className="mt-1 block text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        {isLiveLesson(next, now) ? 'Live now' : 'Next live lesson'} · {next.title}
                      </span>
                    ) : (
                      <span className="mt-1 block text-xs text-slate-400">No upcoming live lesson yet</span>
                    )}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Featured live lessons + posted video lessons */}
      <section id="featured-lessons" aria-label="Featured live lessons" className="mt-10 scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Featured live lessons</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Upcoming and live sessions from mentors — tap a lesson for details, agenda and joining.</p>
          </div>
          <label className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setVisibleCount(8); }}
              placeholder="Search lessons or mentors"
              className="w-full rounded-xl border border-slate-300 bg-transparent py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:text-slate-100"
            />
          </label>
        </div>

        {loading ? (
          <p className="py-8 text-sm text-slate-500 dark:text-slate-400">Loading lessons…</p>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-slate-700">
            <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 font-semibold text-slate-900 dark:text-white">{search ? 'No lessons match your search' : 'No lessons yet'}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              {search ? 'Try a different mentor name, subject or keyword.' : 'When mentors schedule live lessons or post video lessons, they will appear here.'}
            </p>
            {!search && (
              <button onClick={() => navigate('/mentory')} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                <Users className="h-4 w-4" /> Find a mentor
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {visible.map((lesson) => (
                <LessonCard key={lesson.id} lesson={lesson} enrolled={enrolledIds.has(lesson.id)} now={now} />
              ))}
            </div>
            {featured.length > visibleCount && (
              <div className="mt-6 text-center">
                <button
                  onClick={() => setVisibleCount((c) => c + 8)}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Show more lessons
                </button>
                <p className="mt-2 text-xs text-slate-400">{visible.length} of {featured.length} lessons</p>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

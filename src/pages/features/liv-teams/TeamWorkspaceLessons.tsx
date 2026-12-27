import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { BookOpen, CalendarDays, GraduationCap, Loader2, Play, Radio, Users } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { getAllLessons, type ZoomLesson } from '@/lib/zoomService';
import { formatLessonTime, isLiveLesson, lessonCurrency, lessonPrice, useNow } from '@/components/lessons/lessonUi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface TeamWorkspaceLessonsProps {
  teamId: string;
  teamName: string;
  isOwnerOrAdmin: boolean;
}

export default function TeamWorkspaceLessons({ teamId, teamName, isOwnerOrAdmin }: TeamWorkspaceLessonsProps) {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const now = useNow(30000);
  const [loading, setLoading] = useState(true);
  const [purchased, setPurchased] = useState<ZoomLesson[]>([]);
  const [openLessons, setOpenLessons] = useState<ZoomLesson[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const enrollmentsRef = collection(db, 'studentEnrollments');
        const uid = currentUser?.uid || '';
        const [enrollmentSnap, allLessons] = await Promise.all([
          // Rules allow a member to read their own enrollment (studentId == uid).
          // Querying every member's enrollment by teamId alone would be denied,
          // so scope to this member's team enrollments, plus the buyer's records.
          uid
            ? Promise.all([
                getDocs(query(enrollmentsRef, where('studentId', '==', uid), where('teamId', '==', teamId))).catch(() => null),
                getDocs(query(enrollmentsRef, where('buyerId', '==', uid), where('teamId', '==', teamId))).catch(() => null),
              ]).then(([mine, bought]) => {
                const merged = new Map<string, (typeof mine extends null ? never : NonNullable<typeof mine>['docs'][number])>();
                mine?.docs.forEach((d) => merged.set(d.id, d));
                bought?.docs.forEach((d) => merged.set(d.id, d));
                return { docs: [...merged.values()] } as typeof mine;
              })
            : Promise.resolve(null),
          getAllLessons().catch(() => [] as ZoomLesson[]),
        ]);
        if (!active) return;
        const byId = new Map((allLessons || []).map((l) => [l.id, l]));
        const purchasedIds = new Set<string>();
        enrollmentSnap?.docs.forEach((docSnap) => {
          const data = docSnap.data();
          if (typeof data.lessonId === 'string') purchasedIds.add(data.lessonId);
        });
        setPurchased([...purchasedIds].map((id) => byId.get(id)).filter((l): l is ZoomLesson => Boolean(l)));
        setOpenLessons((allLessons || []).filter((l) => l.status !== 'cancelled' && (l.price ?? l.enrollmentFee ?? 0) <= 0).slice(0, 6));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [teamId, currentUser?.uid]);

  const sortedPurchased = useMemo(() => [...purchased].sort((a, b) => {
    const aLive = isLiveLesson(a, now) ? 0 : 1;
    const bLive = isLiveLesson(b, now) ? 0 : 1;
    return aLive - bLive;
  }), [purchased, now]);

  if (loading) {
    return <Card><CardContent className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading team lessons…</CardContent></Card>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-emerald-600" /> Lessons for {teamName}</CardTitle>
          <CardDescription>
            Mentory lessons bought for this team stream here for every member. {isOwnerOrAdmin ? 'As an owner or admin, you can buy a lesson for the team from its lesson page.' : 'Ask a team owner or admin to buy a lesson for the team.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sortedPurchased.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center dark:border-slate-700">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 font-semibold text-slate-900 dark:text-white">No team lessons yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {isOwnerOrAdmin
                  ? 'Browse featured lessons on the dashboard, open a lesson, and choose “Buy for your team”. The price follows the mentor’s team size ranges.'
                  : 'When an owner or admin buys a Mentory lesson for this team, it will appear here for all members.'}
              </p>
              <Button className="mt-4 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => navigate('/dashboard')}>
                Browse lessons
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {sortedPurchased.map((lesson) => {
                const live = isLiveLesson(lesson, now);
                const isVideo = lesson.kind === 'video';
                return (
                  <button key={lesson.id} onClick={() => navigate(`/lessons/${lesson.id}`)} className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      {live ? <Badge className="bg-red-600 text-white"><Radio className="mr-1 h-3 w-3" /> Live now</Badge>
                        : isVideo ? <Badge className="bg-slate-900 text-white dark:bg-white dark:text-slate-900"><Play className="mr-1 h-3 w-3" /> Video lesson</Badge>
                        : <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><CalendarDays className="mr-1 h-3 w-3" /> Upcoming</Badge>}
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><Users className="h-3.5 w-3.5" /> Team access</span>
                    </div>
                    <p className="line-clamp-2 font-semibold text-slate-900 dark:text-white">{lesson.title}</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">with {lesson.teacherName || 'Mentor'}</p>
                    {!isVideo && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{formatLessonTime(lesson)}</p>}
                    <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{live ? 'Join now' : isVideo ? 'Watch lesson' : 'View lesson'}</p>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {openLessons.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-emerald-600" /> Free lessons open to everyone</CardTitle>
            <CardDescription>Free Mentory lessons any learner can access — no team purchase needed.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              {openLessons.map((lesson) => (
                <button key={lesson.id} onClick={() => navigate(`/lessons/${lesson.id}`)} className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                  <p className="line-clamp-2 font-semibold text-slate-900 dark:text-white">{lesson.title}</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">with {lesson.teacherName || 'Mentor'} · {lesson.kind === 'video' ? 'Video lesson' : formatLessonTime(lesson)}</p>
                  <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">Free · {lessonCurrency(lesson)} {lessonPrice(lesson).toLocaleString()}</p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

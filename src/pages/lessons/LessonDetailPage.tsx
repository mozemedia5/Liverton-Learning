import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, CreditCard, Loader2, Play, Radio, Users, Video } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { getLesson, enrollInLesson, getStudentEnrolledLessons, type ZoomLesson } from '@/lib/zoomService';
import { initializeLessonPayment, initializeTeamLessonPayment } from '@/services/paymentService';
import { getTeamsForUser } from '@/services/livTeamsCoreService';
import { getTeamMeetings, joinTeamMeeting } from '@/services/livTeamsChatService';
import type { Team } from '@/types/livTeams';
import { LessonDescription, formatCountdown, formatLessonTime, formatTeamRange, isLiveLesson, lessonCurrency, lessonEnd, lessonPrice, lessonStart, teamPriceForSize, useNow } from '@/components/lessons/lessonUi';

export default function LessonDetailPage() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [lesson, setLesson] = useState<ZoomLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enrolled, setEnrolled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [buyableTeams, setBuyableTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [joinBusy, setJoinBusy] = useState(false);
  const now = useNow(1000);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!lessonId) return;
      try {
        const found = await getLesson(lessonId);
        if (!active) return;
        if (!found) { setError('This lesson could not be found.'); return; }
        setLesson(found);
        if (currentUser?.uid) {
          try {
            const mine = await getStudentEnrolledLessons(currentUser.uid);
            if (active) setEnrolled(mine.some((l) => l.id === found.id));
          } catch { /* enrollment state is best-effort */ }
        }
      } catch {
        if (active) setError('This lesson could not be loaded right now.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [lessonId, currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid || !lesson) return;
    let active = true;
    (async () => {
      try {
        const teams = await getTeamsForUser(currentUser.uid);
        if (active) setMyTeams(teams);
      } catch { /* team join is best-effort */ }
    })();
    return () => { active = false; };
  }, [currentUser?.uid, lesson]);

  const isOwn = !!currentUser?.uid && lesson?.teacherId === currentUser.uid;

  useEffect(() => {
    if (!currentUser?.uid || !lesson || isOwn) return;
    let active = true;
    (async () => {
      try {
        const teams = await getTeamsForUser(currentUser.uid);
        if (!active) return;
        const buyable = teams.filter((team) => {
          const member = team.members?.find((m) => m.userId === currentUser.uid);
          return team.ownerId === currentUser.uid || member?.role === 'admin' || (team.adminIds || []).includes(currentUser.uid);
        });
        setBuyableTeams(buyable);
        setSelectedTeamId((prev) => prev || buyable[0]?.id || '');
      } catch { /* team buying is optional on this page */ }
    })();
    return () => { active = false; };
  }, [currentUser?.uid, lesson, isOwn]);

  const live = useMemo(() => (lesson ? isLiveLesson(lesson, now) : false), [lesson, now]);
  const start = lesson ? lessonStart(lesson) : null;
  const end = lesson ? lessonEnd(lesson) : null;
  const price = lesson ? lessonPrice(lesson) : 0;
  const isVideo = lesson?.kind === 'video';
  const selectedTeam = buyableTeams.find((t) => t.id === selectedTeamId) || null;
  const selectedTeamMembers = selectedTeam ? new Set<string>([
    ...(selectedTeam.members || []).map((m) => m.userId).filter(Boolean),
    ...(selectedTeam.memberIds || []),
    ...(selectedTeam.ownerId ? [selectedTeam.ownerId] : []),
  ]).size : 0;
  const selectedBand = lesson && selectedTeam ? teamPriceForSize(lesson, selectedTeamMembers) : null;
  const teamRangeText = lesson ? formatTeamRange(lesson) : null;

  const handleTeamBuy = async () => {
    if (!lesson || !selectedTeam) return;
    setTeamBusy(true);
    try {
      const result = await initializeTeamLessonPayment(lesson.id, selectedTeam.id);
      if (result.alreadyEnrolled) {
        toast.success('Your team already has access to this lesson.');
        if (selectedTeamMembers > 0) setEnrolled(true);
        return;
      }
      if (!result.checkoutUrl) throw new Error('Payment checkout link was not returned.');
      window.location.assign(result.checkoutUrl);
    } catch (buyError) {
      toast.error(buyError instanceof Error ? buyError.message : 'We could not start team payment.');
    } finally { setTeamBusy(false); }
  };

  const handleEnroll = async () => {
    if (!currentUser?.uid || !lesson) return;
    setBusy(true);
    try {
      if (price > 0) {
        const result = await initializeLessonPayment(lesson.id);
        if (result.alreadyEnrolled) {
          setEnrolled(true);
          toast.success('Your lesson access is already active.');
          return;
        }
        if (!result.checkoutUrl) throw new Error('Payment checkout link was not returned.');
        window.location.assign(result.checkoutUrl);
        return;
      }
      await enrollInLesson(currentUser.uid, lesson.id);
      setEnrolled(true);
      toast.success('You are enrolled in this lesson.');
    } catch {
      toast.error(price > 0 ? 'We could not start payment for this lesson.' : 'We could not enroll you in this lesson.');
    } finally { setBusy(false); }
  };

  const handleJoin = () => {
    if (!lesson) return;
    if (lesson.meetingUrl) { window.open(lesson.meetingUrl, '_blank', 'noopener,noreferrer'); return; }
    setJoinBusy(true);
    void (async () => {
      try {
        for (const team of myTeams) {
          const meetings = await getTeamMeetings(team.id).catch(() => []);
          const match = meetings.find((m) => m.title === lesson.title || (m.agenda || '').includes(lesson.title));
          if (match) {
            if (currentUser?.uid) await joinTeamMeeting(team.id, match.id, currentUser.uid, currentUser.displayName || currentUser.email || 'Liverton learner').catch(() => undefined);
            if (match.joinUrl && /^https?:\/\//i.test(match.joinUrl)) window.open(match.joinUrl, '_blank', 'noopener,noreferrer');
            else navigate(`/features/liv-teams/meeting/${team.id}/${match.id}`);
            return;
          }
        }
        toast.info(live ? 'Your team live room will open here shortly. The mentor opens the room at the start time.' : 'You are enrolled. The live room opens at the scheduled start time.');
      } finally { setJoinBusy(false); }
    })();
  };

  if (loading) {
    return <main className="mx-auto w-full max-w-3xl px-5 py-10"><SEO title="Lesson | Liverton Learning" noIndex /><p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading lesson…</p></main>;
  }
  if (error || !lesson) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-10">
        <SEO title="Lesson | Liverton Learning" noIndex />
        <button onClick={() => navigate('/dashboard')} className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300"><ArrowLeft className="h-4 w-4" /> Back to dashboard</button>
        <p className="text-slate-600 dark:text-slate-300">{error || 'This lesson could not be found.'}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 pb-28">
      <SEO title={`${lesson.title} | Liverton Learning`} description={lesson.description || 'Lesson details on Liverton Learning.'} noIndex />
      <button onClick={() => navigate('/dashboard')} aria-label="Back to dashboard" className="mb-6 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md ring-1 ring-slate-200/70 transition active:scale-95 dark:bg-slate-900 dark:ring-white/10">
        <ArrowLeft className="h-6 w-6 text-slate-800 dark:text-slate-100" />
      </button>

      <div className="flex flex-wrap items-center gap-2">
        {live ? <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white"><Radio className="h-3.5 w-3.5" /> Live now</span>
          : isVideo ? <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white dark:bg-white dark:text-slate-900"><Play className="h-3.5 w-3.5" /> Video lesson</span>
          : <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Calendar className="h-3.5 w-3.5" /> Upcoming live lesson</span>}
        {lesson.category && <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{lesson.category}</span>}
        <span className="ml-auto text-sm font-bold text-slate-900 dark:text-white">{price > 0 ? `${lessonCurrency(lesson)} ${price.toLocaleString()}` : 'Free'}</span>
      </div>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{lesson.title}</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">with {lesson.teacherName || 'Mentor'}</p>

      {isVideo && lesson.videoUrl ? (
        <video src={lesson.videoUrl} controls playsInline poster={lesson.thumbnailUrl || undefined} className="mt-6 w-full rounded-2xl bg-black" />
      ) : lesson.thumbnailUrl ? (
        <img src={lesson.thumbnailUrl} alt="" className="mt-6 w-full rounded-2xl object-cover" />
      ) : null}

      {!isVideo && (
        <div className="mt-6 grid gap-3 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-2">
          <span className="inline-flex items-center gap-2"><Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />{formatLessonTime(lesson)}</span>
          <span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />{lesson.duration || 60} minutes{start && !live ? ` · starts in ${formatCountdown(start, now)}` : ''}</span>
          <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />{lesson.enrolledCount || 0}{lesson.maxStudents ? ` / ${lesson.maxStudents}` : ''} enrolled</span>
          {lesson.timeZone && <span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />Time zone: {lesson.timeZone}</span>}
        </div>
      )}

      <div className="mt-6">
        {enrolled || isOwn ? (
          isVideo ? (
            <Button className="w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" onClick={() => lesson.videoUrl && window.open(lesson.videoUrl, '_blank', 'noopener,noreferrer')} disabled={!lesson.videoUrl}>
              <Play className="mr-2 h-4 w-4" /> {isOwn ? 'Preview lesson' : 'Watch lesson'}
            </Button>
          ) : (
            <Button className="w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" onClick={handleJoin} disabled={joinBusy}>
              {joinBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Video className="mr-2 h-4 w-4" />} {live ? 'Join live lesson' : 'Join lesson room'}
            </Button>
          )
        ) : price > 0 ? (
          <Button className="w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" onClick={handleEnroll} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
            Pay {lessonCurrency(lesson)} {price.toLocaleString()} & enroll
          </Button>
        ) : (
          <Button className="w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" onClick={handleEnroll} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            Enroll free
          </Button>
        )}
        {enrolled && !isVideo && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">You are enrolled. The Join button opens the live room when the lesson starts.</p>}
      </div>

      {!isOwn && teamRangeText && (
        <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-label="Buy for a team">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white"><Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Buy for your team</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">This Mentory lesson is sold per person first. Teams are optional: if the mentor set team ranges ({teamRangeText}), only a team owner or admin can buy once — then every team member gets access and it streams in the team’s Lessons tab.</p>
          {buyableTeams.length ? (
            <div className="mt-4 space-y-3">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100" htmlFor="lesson-team">Choose a team you own or admin</label>
              <select id="lesson-team" value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:text-slate-100">
                {buyableTeams.map((team) => {
                  const count = new Set<string>([
                    ...(team.members || []).map((m) => m.userId).filter(Boolean),
                    ...(team.memberIds || []),
                    ...(team.ownerId ? [team.ownerId] : []),
                  ]).size;
                  const band = teamPriceForSize(lesson, count);
                  return <option key={team.id} value={team.id}>{team.name} · {count} members{band ? ` · ${lessonCurrency(lesson)} ${band.price.toLocaleString()}` : ' · no team price for this size'}</option>;
                })}
              </select>
              <Button className="w-full rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 sm:w-auto" onClick={handleTeamBuy} disabled={teamBusy || !selectedBand}>
                {teamBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
                {selectedBand ? `Pay ${lessonCurrency(lesson)} ${selectedBand.price.toLocaleString()} for ${selectedTeam?.name}` : 'No team price for this team size'}
              </Button>
              <p className="text-xs text-slate-500 dark:text-slate-400">Payment is made by the team owner or admin. On verified payment, access streams to all current team members.</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">You do not own or admin a team yet. Create or join a team in Liv Teams, or buy this lesson individually above.</p>
          )}
        </section>
      )}

      {lesson.description && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">About this lesson</h2>
          <LessonDescription text={lesson.description} className="mt-3" />
        </section>
      )}

      {(lesson.agenda?.length || 0) > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">What you will learn</h2>
          <ul className="mt-3 space-y-2">
            {lesson.agenda!.map((item, i) => (
              <li key={i} className="flex gap-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{i + 1}</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(lesson.outcomes?.length || 0) > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Learning outcomes</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {lesson.outcomes!.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </section>
      )}

      {lesson.prerequisites && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Prerequisites</h2>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{lesson.prerequisites}</p>
        </section>
      )}

      {(lesson.materials?.length || 0) > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Materials</h2>
          <ul className="mt-3 space-y-2">
            {lesson.materials!.map((m, i) => (
              <li key={i} className="text-sm">
                {m.url ? <a href={m.url} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-300">{m.name}</a> : <span className="text-slate-600 dark:text-slate-300">{m.name}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isVideo && end && start && end.getTime() < now.getTime() && (
        <p className="mt-10 text-sm text-slate-500 dark:text-slate-400">This lesson has ended. Browse the dashboard for upcoming lessons from this mentor.</p>
      )}
    </main>
  );
}

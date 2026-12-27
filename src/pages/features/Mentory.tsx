import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CalendarDays, CalendarPlus, Check, ChevronDown, CircleAlert, Loader2, MessageCircle, Plus, Search, Users, X, Upload, Video } from 'lucide-react';
import { addWorkspaceItem, changeMentorshipStatus, decideRequest, getMyMentorProfile, listMentorProfiles, listMentorships, listRequests, listWorkspaceItems, saveMentorProfile, updateWorkspaceItem, withdrawRequest } from '@/services/mentoryService';
import { calculateGoalProgress } from '@/lib/mentoryDomain';
import { filterMentorProfiles } from '@/lib/mentoryDiscovery';
import type { MentorProfile, MentorySocialPlatform, MentoryGoal, MentorySession, MentoryTask, MentorRequest, Mentorship } from '@/types/mentory';
import MentoryCommunity from '@/pages/features/MentoryCommunity';
import { addMilestone, listMilestones, setMilestoneStatus } from '@/services/mentoryExtendedService';
import type { MentoryMilestone } from '@/types/mentoryExtended';
import { MENTORY_AUDIENCES, MENTORY_TOPIC_GROUPS } from '@/lib/mentoryTaxonomy';
import { uploadToCloudinary, mapFileToCloudinaryType } from '@/services/cloudinaryService';
import { createLesson } from '@/lib/zoomService';
import './mentory.css';

const input = 'w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-600 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:text-slate-100 dark:focus:border-slate-400';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50';
const panel = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';
const wizardInput = 'w-full rounded-lg border border-slate-300 bg-transparent px-4 py-3.5 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-700 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:text-slate-100 dark:focus:border-slate-400';
const wizardButton = 'inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-slate-950 px-8 py-3 text-base font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200';

export default function Mentory() {
  const { currentUser, userRole } = useAuth();
  const { mentorshipId } = useParams();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<MentorProfile[]>([]);
  const [mine, setMine] = useState<MentorProfile | null>(null);
  const [requests, setRequests] = useState<MentorRequest[]>([]);
  const [relationships, setRelationships] = useState<Mentorship[]>([]);
  const [goals, setGoals] = useState<MentoryGoal[]>([]);
  const [tasks, setTasks] = useState<MentoryTask[]>([]);
  const [sessions, setSessions] = useState<MentorySession[]>([]);
  const [milestones, setMilestones] = useState<MentoryMilestone[]>([]);
  const [queryText, setQueryText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [tab, setTab] = useState<'discover' | 'requests' | 'mentorships'>('discover');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [lessonDialog, setLessonDialog] = useState<null | 'post' | 'schedule'>(null);
  const uid = currentUser?.uid || '';
  const selected = relationships.find(relationship => relationship.id === mentorshipId);
  const activeMentorshipId = selected?.id;

  const refresh = useCallback(async () => {
    if (!uid) return;
    setLoading(true); setError('');
    try {
      const [allProfiles, ownProfile, ownRequests, ownMentorships] = await Promise.all([listMentorProfiles(), getMyMentorProfile(uid), listRequests(uid), listMentorships(uid)]);
      setProfiles(allProfiles); setMine(ownProfile); setRequests(ownRequests); setRelationships(ownMentorships);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Mentory could not load.'); }
    finally { setLoading(false); }
  }, [uid]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!uid || !activeMentorshipId) return;
    Promise.all([listWorkspaceItems<MentoryGoal>(uid, activeMentorshipId, 'mentoryGoals'), listWorkspaceItems<MentoryTask>(uid, activeMentorshipId, 'mentoryTasks'), listWorkspaceItems<MentorySession>(uid, activeMentorshipId, 'mentorySessions'), listMilestones(uid, activeMentorshipId)])
      .then(([loadedGoals, loadedTasks, loadedSessions, loadedMilestones]) => { setGoals(loadedGoals); setTasks(loadedTasks); setSessions(loadedSessions); setMilestones(loadedMilestones); })
      .catch(loadError => toast.error(loadError instanceof Error ? loadError.message : 'Workspace could not load.'));
  }, [uid, activeMentorshipId]);

  const act = async (fn: () => Promise<unknown>, successMessage: string) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); toast.success(successMessage); await refresh(); }
    catch (actionError) { toast.error(actionError instanceof Error ? actionError.message : 'Action failed.'); }
    finally { setBusy(false); }
  };

  const createProfile = async (draft: MentorProfile) => {
    const mentorDetails: MentorProfile = { ...draft };
    delete mentorDetails.username;
    delete mentorDetails.usernameLower;
    const data: MentorProfile = {
      ...mentorDetails,
      ownerId: uid,
      role: mine?.role || userRole || 'student',
      isPublished: true,
      wallpaperUrl: '',
    };
    await saveMentorProfile(uid, data);
    try { window.localStorage.removeItem(`mentory-profile-draft:${uid}`); } catch { /* local storage may be disabled */ }
    setMine(data);
    setProfiles(current => [data, ...current.filter(profile => profile.ownerId !== uid)]);
  };

  const openProfilePrompt = () => {
    let savedDraft = false;
    try {
      const stored = window.localStorage.getItem(`mentory-profile-draft:${uid}`);
      savedDraft = Boolean(stored && (JSON.parse(stored) as SavedDraft).profile);
    } catch { /* the setup can still start without a stored draft */ }
    setHasSavedDraft(savedDraft);
    setShowPrompt(true);
  };

  const addItem = async (collectionName: 'mentoryGoals' | 'mentoryTasks' | 'mentorySessions') => {
    if (!selected) return;
    const title = window.prompt(collectionName === 'mentoryGoals' ? 'Goal title' : 'Title');
    if (!title) return;
    const record = collectionName === 'mentoryGoals'
      ? { title, outcome: '', dueDate: '', status: 'not_started' }
      : collectionName === 'mentoryTasks'
        ? { title, description: '', dueDate: '', priority: 'normal', status: 'open', assigneeId: uid }
        : { title, objectives: '', startAt: new Date(Date.now() + 86400000).toISOString(), durationMinutes: 45, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, format: 'online', status: 'scheduled' };
    try {
      await addWorkspaceItem(uid, selected.id, collectionName, record); toast.success('Saved');
      const [loadedGoals, loadedTasks, loadedSessions] = await Promise.all([listWorkspaceItems<MentoryGoal>(uid, selected.id, 'mentoryGoals'), listWorkspaceItems<MentoryTask>(uid, selected.id, 'mentoryTasks'), listWorkspaceItems<MentorySession>(uid, selected.id, 'mentorySessions')]);
      setGoals(loadedGoals); setTasks(loadedTasks); setSessions(loadedSessions);
    } catch (addError) { toast.error(addError instanceof Error ? addError.message : 'Could not save.'); }
  };

  const filteredProfiles = useMemo(() => filterMentorProfiles(profiles, queryText, categoryFilter, uid), [profiles, queryText, categoryFilter, uid]);

  if (loading) return <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8" aria-label="Loading Mentory" aria-busy="true"><div className="h-8 w-40 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"/><div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/><div className="grid gap-4 md:grid-cols-2"><div className="h-52 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/><div className="h-52 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/></div></div>;
  if (error) return <div className="mx-auto max-w-3xl p-6"><div className={panel}><CircleAlert className="mb-2 text-rose-500"/><h2 className="font-semibold">Mentory could not load</h2><p className="my-2 text-sm text-slate-600 dark:text-slate-300">{error}</p><button className={button} onClick={() => void refresh()}>Retry</button></div></div>;
  if (mentorshipId === 'community') return <MentoryCommunity/>;

  if (selected) return <main className="mx-auto max-w-6xl space-y-5 p-4 pb-28 md:p-8">
    <button onClick={() => navigate('/mentory')} className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"><ArrowLeft size={16}/> All mentorships</button>
    <header className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{selected.status.replace(/^./, letter => letter.toUpperCase())} mentorship</p><h1 className="text-2xl font-semibold">{selected.mentorId === uid ? selected.menteeName : selected.mentorName}</h1><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{selected.objectives}</p></div><div className="flex gap-2">{selected.chatId && <button className={button} onClick={() => navigate(`/chat/${selected.chatId}`)}><MessageCircle size={16}/> Chat</button>}<select aria-label="Mentorship status" className={`${input} w-auto`} value={selected.status} onChange={event => void act(() => changeMentorshipStatus(uid, selected, event.target.value as Mentorship['status']), 'Status updated')}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></select></div></div><div className="mt-5"><div className="mb-1 flex justify-between text-xs text-slate-600 dark:text-slate-300"><span>Goal progress</span><span>{calculateGoalProgress(goals)}%</span></div><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded-full bg-emerald-600" style={{ width: `${calculateGoalProgress(goals)}%` }}/></div></div></header>
    <div className="grid gap-4 md:grid-cols-2">
      <Workspace title="Goals" icon={<Check/>} onAdd={() => void addItem('mentoryGoals')}>{goals.map(goal => <div key={goal.id} className="border-b py-3 text-sm dark:border-slate-800"><div className="flex justify-between gap-2"><strong>{goal.title}</strong><select aria-label={`Status for ${goal.title}`} value={goal.status} onChange={event => void updateWorkspaceItem(uid, 'mentoryGoals', goal.id, { status: event.target.value }, selected.id).then(() => listWorkspaceItems<MentoryGoal>(uid, selected.id, 'mentoryGoals').then(setGoals)).catch(loadError => toast.error(loadError.message))}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></div></div>)}</Workspace>
      <Workspace title="Tasks" icon={<Check/>} onAdd={() => void addItem('mentoryTasks')}>{tasks.map(task => <div key={task.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{task.title}</strong><p className="text-slate-600 dark:text-slate-300">{task.status.replace('_', ' ')} · {task.priority}</p></div>)}</Workspace>
      <Workspace title="Sessions" icon={<CalendarDays/>} onAdd={() => void addItem('mentorySessions')}>{sessions.map(session => <div key={session.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{session.title}</strong><p className="text-slate-600 dark:text-slate-300">{new Date(session.startAt).toLocaleString()} · {session.durationMinutes} min</p><p className="text-xs text-slate-500">Meeting links are not created by Mentory.</p></div>)}</Workspace>
      <Workspace title="Milestones" icon={<Check/>} onAdd={() => { const title = window.prompt('Milestone title'); if (title) void addMilestone(uid, selected.id, { title, outcome: '', dueDate: '', status: 'not_started' }).then(() => listMilestones(uid, selected.id).then(setMilestones)).catch(addError => toast.error(addError.message)); }}>{milestones.map(milestone => <div key={milestone.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{milestone.title}</strong><select className="ml-2 rounded-lg border bg-transparent p-1 text-xs" value={milestone.status} aria-label={`Status for ${milestone.title}`} onChange={event => void setMilestoneStatus(uid, milestone, event.target.value as MentoryMilestone['status']).then(() => listMilestones(uid, selected.id).then(setMilestones)).catch(loadError => toast.error(loadError.message))}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></div>)}</Workspace>
    </div>
  </main>;

  const pendingRequests = requests.filter(request => request.mentorId === uid && request.status === 'pending').length;
  return <main className="mentory-page mx-auto max-w-6xl space-y-6 p-4 pb-28 md:p-8">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">Mentory</p><h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950 dark:text-white md:text-4xl">Make progress with someone in your corner.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">Find a mentor, share what you know, and work toward a goal together.</p></div><div className="flex flex-wrap items-center gap-2"><button className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" onClick={() => navigate('/mentory/community')}>Groups & programmes</button>{mine ? <><button className={button} onClick={() => setLessonDialog('post')}><Video size={15}/> Post a lesson</button><button className={button} onClick={() => setLessonDialog('schedule')}><CalendarPlus size={15}/> Schedule live lesson</button><button className={button} onClick={() => setShowForm(true)}>Edit mentor profile <ArrowRight size={15}/></button></> : <button className={button} onClick={openProfilePrompt}>{hasSavedDraft ? 'Continue profile setup' : 'Create mentor profile'}</button>}</div></header>
    {mine && <button onClick={() => navigate(`/mentory/profile/${uid}`)} className="group flex w-full items-center gap-4 rounded-3xl border border-[#e6eee8] bg-gradient-to-r from-[#f1f6f0] via-white to-[#f6f0fb] p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-[#201a28] sm:p-5"><div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-[#e5efe8] text-xl font-bold text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-700 dark:text-white">{mine.profileImageUrl ? <img src={mine.profileImageUrl} alt={`${mine.displayName} profile`} className="h-full w-full object-cover"/> : mine.displayName.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="text-[10px] font-medium text-emerald-800 dark:text-emerald-300">Your mentor profile</p><h2 className="mt-1 truncate font-bold text-slate-950 dark:text-white">{mine.displayName}</h2><p className="truncate text-sm text-slate-600 dark:text-slate-300">{mine.headline}</p></div><span className="hidden rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm dark:bg-slate-800 dark:text-emerald-200 sm:inline-flex">View profile <ArrowRight size={14} className="ml-1"/></span></button>}
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Mentory sections">{(['discover', 'requests', 'mentorships'] as const).map(item => <button key={item} role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`rounded-xl px-4 py-2.5 text-sm font-semibold capitalize transition ${tab === item ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{item}{item === 'requests' && pendingRequests > 0 ? ` (${pendingRequests})` : ''}</button>)}</div>
    {tab === 'discover' ? <><div className={`${panel} !p-0`}><label className="flex items-center gap-3 px-4"><Search size={19} className="shrink-0 text-slate-500"/><input className="w-full bg-transparent py-4 text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white" placeholder="Search by name, subject, or skill" value={queryText} onChange={event => setQueryText(event.target.value)}/><span className="sr-only">Search mentor profiles</span></label></div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor="mentor-topic-filter">
          <span>Explore by learning area</span>
          <select id="mentor-topic-filter" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
            <option value="">All learning areas</option>
            {MENTORY_TOPIC_GROUPS.map(group => <option key={group.name} value={group.name}>{group.name}</option>)}
          </select>
        </label>
        <p className="pb-2 text-xs text-slate-500" aria-live="polite">{filteredProfiles.length} {filteredProfiles.length === 1 ? 'mentor' : 'mentors'} found</p>
      </div>
      {filteredProfiles.length ? <div className="grid gap-3 sm:gap-5 md:grid-cols-2">{filteredProfiles.map(profile => <article key={profile.ownerId} className="mentory-profile-card group min-w-0 overflow-hidden rounded-xl sm:rounded-2xl border border-slate-200 bg-white transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800"><div className="h-1 bg-emerald-700 dark:bg-emerald-500"/><div className="p-4 sm:p-6"><button onClick={() => navigate(`/mentory/profile/${profile.ownerId}`)} className="flex w-full min-w-0 items-center gap-3 text-left sm:gap-4"><div className="grid h-14 w-14 shrink-0 sm:h-[68px] sm:w-[68px] place-items-center overflow-hidden rounded-full bg-emerald-50 text-xl font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">{profile.profileImageUrl ? <img src={profile.profileImageUrl} alt={`${profile.displayName} portrait`} className="h-full w-full object-cover"/> : profile.displayName.slice(0, 1).toUpperCase()}</div><span className="min-w-0 flex-1"><strong className="block truncate text-base font-bold text-slate-950 dark:text-white sm:text-lg">{profile.displayName}</strong><span className="mt-1 line-clamp-2 block text-sm leading-5 text-slate-600 dark:text-slate-300">{profile.headline}</span><span className="mt-1 block truncate text-xs text-slate-500">{profile.location || ''}</span></span><ArrowRight className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-700 dark:group-hover:text-emerald-300" size={18}/></button><div className="mt-4 flex flex-wrap gap-1.5 sm:mt-5 sm:gap-2">{profile.expertise.slice(0, 3).map(topic => <span key={topic} className="rounded-full bg-[#f4f6f2] px-2.5 py-1 text-[11px] sm:px-3 sm:py-1.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{topic}</span>)}{profile.expertise.length > 3 && <span className="rounded-full bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800">+{profile.expertise.length - 3}</span>}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 border-t border-slate-100 pt-3 dark:border-slate-800 sm:mt-5 sm:pt-4"><div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 sm:text-xs"><span className="inline-flex items-center gap-1"><Users size={14}/>{Number(profile.followerCount || 0)}</span><span className="inline-flex items-center gap-1"><Video size={14}/>{Number(profile.videosPosted || 0)}</span><span>{profile.experienceYears} yrs</span></div><button className="shrink-0 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold sm:px-3.5 text-white transition hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600" onClick={() => navigate(`/mentory/profile/${profile.ownerId}`)}>View profile</button></div></div></article>)}</div> : <Empty title="No mentors found" message="Try another subject or skill. Mentor listings appear here when people publish their profiles."/>}</>
      : tab === 'requests' ? <div className="space-y-3">{requests.length ? requests.map(request => <article key={request.id} className={`${panel} flex flex-wrap items-center justify-between gap-4`}><div><strong>{request.mentorId === uid ? `Request from ${request.menteeName}` : `Request to ${request.mentorName}`}</strong><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{request.objectives}</p><span className="text-xs font-semibold capitalize text-emerald-800 dark:text-emerald-400">{request.status}</span></div><div className="flex gap-2">{request.status === 'pending' && request.mentorId === uid && <><button className={button} onClick={() => void act(() => decideRequest(uid, request, 'accepted'), 'Request accepted')}>Accept</button><button className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700" onClick={() => void act(() => decideRequest(uid, request, 'declined'), 'Request declined')}>Decline</button></>}{request.status === 'pending' && request.menteeId === uid && <button className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700" onClick={() => void act(() => withdrawRequest(uid, request), 'Request withdrawn')}>Withdraw</button>}</div></article>) : <Empty title="No requests yet" message="Mentorship requests and their status will appear here."/>}</div>
      : <div className="grid gap-4 md:grid-cols-2">{relationships.length ? relationships.map(relationship => <article key={relationship.id} className={panel}><p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{relationship.status.replace(/^./, letter => letter.toUpperCase())}</p><h2 className="mt-1 font-semibold">{relationship.mentorId === uid ? relationship.menteeName : relationship.mentorName}</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{relationship.objectives}</p><button className={`${button} mt-4`} onClick={() => navigate(`/mentory/${relationship.id}`)}>Open workspace</button></article>) : <Empty title="No mentorships yet" message="Accepted requests become private, persistent workspaces."/>}</div>}

    {lessonDialog && mine && (
      <MentorLessonDialog
        mode={lessonDialog}
        mentorName={mine.displayName}
        userId={uid}
        onClose={() => setLessonDialog(null)}
        onDone={() => { setLessonDialog(null); void refresh(); }}
      />
    )}
    {showForm && <ProfileDialog profile={mine} userId={uid} initialView="form" onClose={() => { setShowForm(false); navigate('/mentory'); }} onSubmit={createProfile}/>}
    {showPrompt && <ProfilePrompt hasSavedDraft={hasSavedDraft} onClose={() => setShowPrompt(false)} onProceed={() => { setShowPrompt(false); setShowForm(true); }}/>}
  </main>;
}

const MENTOR_METHODS = ['Live video chats', 'One-to-one mentor bookings', 'In-person sessions', 'Recorded video lessons', 'Books and documents', 'Group mentoring sessions', 'Messaging and async Q&A'] as const;
const PROFILE_SETUP_STEPS = ['About You', 'Mentorship Areas', 'Learners', 'Social Links'] as const;
const EDITABLE_SOCIALS: Array<{ key: MentorySocialPlatform; label: string }> = [
  { key: 'whatsapp', label: 'WhatsApp username or number' }, { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' }, { key: 'tiktok', label: 'TikTok' }, { key: 'youtube', label: 'YouTube' },
  { key: 'snapchat', label: 'Snapchat' }, { key: 'linkedin', label: 'LinkedIn' }, { key: 'x', label: 'X' },
  { key: 'reddit', label: 'Reddit' }, { key: 'website', label: 'Website' },
];
type SavedDraft = { profile: MentorProfile; step: number; version?: number };

export function ProfileDialog({ profile, userId, initialView = 'form', onClose, onSubmit }: { profile: MentorProfile | null; userId: string; initialView?: 'intro' | 'form'; onClose: () => void; onSubmit: (profile: MentorProfile) => Promise<void> }) {
  const [topicSearch, setTopicSearch] = useState('');
  const [savedDraft] = useState<SavedDraft | null>(() => { try { const stored = localStorage.getItem(`mentory-profile-draft:${userId}`); return stored ? JSON.parse(stored) as SavedDraft : null; } catch { return null; } });
  const [view, setView] = useState<'intro' | 'form' | 'congratulations' | 'overview'>(() => profile || initialView === 'form' ? 'form' : 'intro');
  const [step, setStep] = useState(() => {
    if (savedDraft?.version === 2) return Math.min(3, Math.max(0, savedDraft.step));
    if (savedDraft?.step === 1) return 2;
    if (savedDraft?.step === 2) return 3;
    return 0;
  });
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'back'>('forward');
  const [attemptedStep, setAttemptedStep] = useState<number | null>(null);
  const pageContentRef = useRef<HTMLElement | null>(null);
  const pageTitleRef = useRef<HTMLButtonElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [additionalLabel, setAdditionalLabel] = useState('');
  const [additionalUrl, setAdditionalUrl] = useState('');
  const [draft, setDraft] = useState<MentorProfile>(() => {
    const base: MentorProfile = { ownerId: userId, displayName: '', role: profile?.role || 'student', headline: '', biography: '', expertise: [], industries: [], languages: [], experienceYears: 0, formats: ['online'], mentoringMethods: [], lessonsMade: profile?.lessonsMade || 0, videosPosted: profile?.videosPosted || 0, followerCount: profile?.followerCount || 0, location: '', profileImageUrl: '', phoneNumber: '', whatsappUsername: '', socialLinks: {}, additionalLinks: [], targetAudience: [], isPublished: false };
    const existingProfile: Partial<MentorProfile> = profile ? { ...profile } : {};
    delete existingProfile.username;
    delete existingProfile.usernameLower;
    const savedProfile: Partial<MentorProfile> = savedDraft?.profile ? { ...savedDraft.profile } : {};
    delete savedProfile.username;
    delete savedProfile.usernameLower;
    return { ...base, ...existingProfile, ...savedProfile };
  });

  useEffect(() => { try { localStorage.setItem(`mentory-profile-draft:${userId}`, JSON.stringify({ profile: draft, step, version: 2 } satisfies SavedDraft)); } catch { /* storage may be unavailable */ } }, [draft, step, userId]);
  useEffect(() => {
    if (view !== 'form') return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    pageContentRef.current?.scrollTo?.({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    window.requestAnimationFrame(() => pageTitleRef.current?.focus({ preventScroll: true }));
  }, [step, view]);

  const update = <K extends keyof MentorProfile>(key: K, value: MentorProfile[K]) => setDraft(current => ({ ...current, [key]: value }));
  const toggleList = (key: 'expertise' | 'targetAudience' | 'mentoringMethods', value: string, limitCount: number) => {
    const values = draft[key] || [];
    update(key, (values.includes(value) ? values.filter(item => item !== value) : values.length < limitCount ? [...values, value] : values) as MentorProfile[typeof key]);
  };
  const toggleFormat = (format: 'online' | 'in_person') => update('formats', draft.formats.includes(format) ? draft.formats.filter(item => item !== format) : [...draft.formats, format]);
  const topicQuery = topicSearch.trim().toLowerCase();
  const matchingGroups = MENTORY_TOPIC_GROUPS.map(group => ({ ...group, topics: group.topics.filter(topic => topic.toLowerCase().includes(topicQuery)) })).filter(group => group.topics.length > 0);
  const toggleSocial = (key: MentorySocialPlatform) => {
    const links = { ...(draft.socialLinks || {}) };
    if (Object.prototype.hasOwnProperty.call(links, key)) delete links[key]; else links[key] = '';
    update('socialLinks', links);
  };
  const isSecureUrl = (value: string) => /^https:\/\//i.test(value.trim());
  const validationErrorsForStep = (page: number): string[] => {
    const errors: string[] = [];
    if (page === 0) {
      if (!draft.displayName.trim()) errors.push('Add your name.');
      if (!draft.location?.trim()) errors.push('Add your location.');
      if (!draft.biography.trim()) errors.push('Add a short introduction.');
    }
    if (page === 1) {
      if (!draft.headline.trim()) errors.push('Add your focus.');
      if (!draft.formats.length) errors.push('Choose a format.');
      if (!draft.expertise.length) errors.push('Choose a focus area.');
      if (!draft.mentoringMethods?.length) errors.push('Choose a mentoring style.');
    }
    if (page === 2 && !draft.targetAudience?.length) errors.push('Choose a learner group.');
    if (page === 3) {
      const website = draft.socialLinks?.website?.trim() || '';
      if (website && !isSecureUrl(website)) errors.push('Use a secure website link.');
      if (draft.additionalLinks?.some(link => !isSecureUrl(link.url))) errors.push('Check your website links.');
      const pendingLink = additionalLabel.trim() || additionalUrl.trim();
      if (pendingLink && (!additionalLabel.trim() || !isSecureUrl(additionalUrl))) errors.push('Complete or clear the extra link.');
    }
    return errors;
  };
  const currentStepErrors = validationErrorsForStep(step);
  const showStepErrors = attemptedStep === step;
  const focusFirstInvalidField = () => {
    window.requestAnimationFrame(() => {
      const field = pageContentRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (!field) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      field.focus({ preventScroll: true });
      field.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    });
  };
  const nextStep = () => {
    if (currentStepErrors.length) {
      setAttemptedStep(step);
      focusFirstInvalidField();
      return;
    }
    setAttemptedStep(null);
    setTransitionDirection('forward');
    setStep(current => Math.min(3, current + 1));
  };
  const publish = async () => {
    const errors = validationErrorsForStep(3);
    if (errors.length) {
      setAttemptedStep(3);
      focusFirstInvalidField();
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const mentorProfile: MentorProfile = { ...draft, whatsappUsername: draft.socialLinks?.whatsapp || '', wallpaperUrl: '', isPublished: true };
      delete mentorProfile.username;
      delete mentorProfile.usernameLower;
      await onSubmit(mentorProfile);
      try { localStorage.removeItem(`mentory-profile-draft:${userId}`); } catch { /* local storage may be unavailable */ }
      toast.success(profile ? 'Mentor profile updated' : 'Mentor profile published');
      setView('congratulations');
    } catch (submitError) {
      toast.error(submitError instanceof Error ? submitError.message : 'Could not save profile. Try again.');
    } finally {
      setSaving(false);
    }
  };
  const addAdditionalLink = () => {
    if (!additionalLabel.trim() || !isSecureUrl(additionalUrl)) { setAttemptedStep(3); focusFirstInvalidField(); return; }
    update('additionalLinks', [...(draft.additionalLinks || []), { label: additionalLabel.trim(), url: additionalUrl.trim() }]);
    setAdditionalLabel('');
    setAdditionalUrl('');
    setAttemptedStep(null);
  };

  const pageDescriptions = ['Tell us about you, your experience and how you can help learners.', 'Choose the topics and ways you can guide learners.', 'Choose the learners you can support.', 'Add the links learners can use to reach you.'];
  return <div className="fixed inset-0 z-[70] bg-white dark:bg-slate-950">
    <section className="mentor-onboarding-dialog flex h-full w-full flex-col overflow-hidden bg-white dark:bg-slate-950" role="dialog" aria-modal="true" aria-labelledby="mentor-wizard-title">
      {view === 'intro' && <main className="mentor-intro-screen grid min-h-0 flex-1 place-items-center overflow-y-auto px-6 py-10 sm:px-10">
        <div className="mentor-intro-layout mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[.9fr_1.1fr] lg:gap-14">
          <div className="mentor-screen-copy w-full max-w-2xl">
            <p className="text-sm font-bold tracking-wide text-emerald-800 dark:text-emerald-300">Mentory</p>
            <h1 id="mentor-wizard-title" className="mt-4 text-4xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-6xl">Set up your Mentory profile</h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">Share what you know and who you can help. Your answers save as you go.</p>
            <button type="button" onClick={() => setView('form')} className={`${wizardButton} mt-9`}>Get started</button>
          </div>
          <figure className="mentor-hero-visual">
            <img src="/images/golearn-mentory.webp" alt="A diverse group of learners sharing ideas around a laptop" />
            <figcaption className="mentor-hero-caption"><span className="mentor-hero-caption-icon"><Users size={18} strokeWidth={2.5}/></span><span><strong>Knowledge grows when it’s shared</strong><small>Make space for real conversations and progress.</small></span></figcaption>
            <span className="mentor-hero-spark mentor-hero-spark-one" aria-hidden="true" />
            <span className="mentor-hero-spark mentor-hero-spark-two" aria-hidden="true" />
          </figure>
        </div>
      </main>}

      {view === 'form' && <>
      <header className="shrink-0 border-b border-slate-200 px-6 pb-7 pt-10 dark:border-slate-800 sm:px-10 sm:pb-9 sm:pt-12 lg:px-16 lg:pb-10 lg:pt-14">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 id="mentor-wizard-title" className="text-4xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-6xl">Set up your Mentory profile</h1>
            <p className="mt-5 max-w-4xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:mt-7 sm:text-xl sm:leading-8">Your answers save as you go. You can come back to them later.</p>
          </div>
          <figure className="mentor-header-visual hidden xl:block"><img src="/images/golearn-mentory.webp" alt="" aria-hidden="true"/><figcaption>Built around people</figcaption></figure>
          <button type="button" onClick={onClose} aria-label="Close setup" className="-mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X size={21}/></button>
        </div>
        <nav aria-label="Mentor profile setup steps" className="mt-7 grid grid-cols-4 gap-x-2 sm:mt-9 sm:gap-x-6">
          {PROFILE_SETUP_STEPS.map((label, index) => <button key={label} ref={index === step ? pageTitleRef : undefined} type="button" aria-label={label} aria-current={index === step ? 'step' : undefined} disabled={index > step} onClick={() => { if (index < step) { setAttemptedStep(null); setTransitionDirection('back'); setStep(index); } }} className={`min-w-0 border-b-[3px] px-0.5 py-3 text-center text-[11px] font-bold leading-4 transition-colors sm:text-base sm:leading-6 ${index === step ? 'border-emerald-700 text-emerald-800 dark:border-emerald-300 dark:text-emerald-200' : index < step ? 'border-rose-300 text-slate-700 dark:border-rose-800 dark:text-slate-200' : 'border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-500'}`}>{label}</button>)}
        </nav>
      </header>

      <main ref={pageContentRef} className="mentor-wizard-content min-h-0 w-full flex-1 overflow-y-auto px-6 py-8 sm:px-10 sm:py-10 lg:px-16 lg:py-12">
        {step === 0 && <section key={step} data-direction={transitionDirection} className="mentor-step-page mx-auto w-full max-w-4xl space-y-8">
          <section className="flex items-center gap-5"><ProfilePhotoUpload value={draft.profileImageUrl || ''} uploading={uploading} onUploading={setUploading} onChange={value => update('profileImageUrl', value)}/><div><h3 className="text-lg font-semibold text-slate-900 dark:text-white">Profile photo</h3><p className="mt-1 text-base text-slate-600 dark:text-slate-300">A clear portrait helps learners recognize you.</p></div></section>
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            <Field label="Name shown on your profile"><input className={wizardInput} aria-invalid={showStepErrors && !draft.displayName.trim()} required maxLength={100} value={draft.displayName} onChange={event => update('displayName', event.target.value)} placeholder="Your name"/><InlineIssue show={showStepErrors && !draft.displayName.trim()}>Required.</InlineIssue></Field>
            <Field label="City, town, or location"><input className={wizardInput} aria-invalid={showStepErrors && !draft.location?.trim()} required maxLength={120} value={draft.location || ''} onChange={event => update('location', event.target.value)} placeholder="e.g. Kampala"/><InlineIssue show={showStepErrors && !draft.location?.trim()}>Required.</InlineIssue></Field>
            <Field label="Country or region"><input className={wizardInput} maxLength={100} value={draft.region || ''} onChange={event => update('region', event.target.value)} placeholder="e.g. Uganda"/></Field>
            <Field label="Years of experience"><input className={wizardInput} required type="number" min="0" max="60" value={draft.experienceYears} onChange={event => update('experienceYears', Number(event.target.value))}/></Field>
          </div>
          <Field label="About me"><textarea className={`${wizardInput} min-h-40 resize-y`} aria-invalid={showStepErrors && !draft.biography.trim()} required maxLength={2000} value={draft.biography} onChange={event => update('biography', event.target.value)} placeholder="Share your background and how you help learners make progress."/><InlineIssue show={showStepErrors && !draft.biography.trim()}>Add a short introduction.</InlineIssue></Field>
        </section>}

        {step === 1 && <section key={step} data-direction={transitionDirection} className="mentor-step-page mx-auto w-full max-w-5xl space-y-8">
          <header><h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Mentorship areas</h2><p className="mt-2 text-base text-slate-600 dark:text-slate-300 sm:text-lg">{pageDescriptions[1]}</p></header>
          <Field label="Main mentoring focus"><input className={wizardInput} aria-invalid={showStepErrors && !draft.headline.trim()} required maxLength={140} value={draft.headline} onChange={event => update('headline', event.target.value)} placeholder="e.g. Chemistry, software, career growth"/><InlineIssue show={showStepErrors && !draft.headline.trim()}>Add your focus.</InlineIssue></Field>
          <div className="grid gap-10 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,.8fr)]">
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-xl font-semibold text-slate-900 dark:text-white">Focus areas</h3><p className="mt-1 text-base text-slate-600 dark:text-slate-300">Choose up to 12 topics.</p></div><span className="text-base text-slate-500">{draft.expertise.length}/12</span></div>
              <label className="mt-4 flex items-center gap-3 border-b border-slate-300 py-3 dark:border-slate-700"><Search size={20} className="text-slate-500"/><input className="w-full bg-transparent py-2 text-base outline-none dark:text-white" value={topicSearch} onChange={event => setTopicSearch(event.target.value)} placeholder="Search topics"/><span className="sr-only">Search mentoring topics</span></label>
              <div className="mt-4 flex flex-wrap gap-2">{draft.expertise.map(topic => <button key={topic} type="button" onClick={() => toggleList('expertise', topic, 12)} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-100">{topic}<X size={15}/></button>)}</div>
              <div className="mt-4 space-y-1">{matchingGroups.map((group, index) => <details key={group.name} open={Boolean(topicQuery) || (!topicQuery && index === 0)} className="border-b border-slate-200 py-2 dark:border-slate-800"><summary className="flex cursor-pointer list-none items-center justify-between py-3 text-base font-bold text-slate-800 dark:text-slate-100">{group.name}<ChevronDown size={18}/></summary><div className="flex flex-wrap gap-2 pb-4">{group.topics.map(topic => <button key={topic} type="button" aria-pressed={draft.expertise.includes(topic)} disabled={draft.expertise.length >= 12 && !draft.expertise.includes(topic)} onClick={() => toggleList('expertise', topic, 12)} className={`rounded-full border px-3 py-2 text-sm disabled:opacity-40 ${draft.expertise.includes(topic) ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'}`}>{topic}</button>)}</div></details>)}</div>
              <InlineIssue show={showStepErrors && !draft.expertise.length}>Choose a focus area.</InlineIssue>
            </section>
            <section className="space-y-8">
              <div><h3 className="text-xl font-semibold text-slate-900 dark:text-white">Meeting format</h3><p className="mt-1 text-base text-slate-600 dark:text-slate-300">Select one or both.</p><div className="mt-3 flex flex-wrap gap-5">{(['online', 'in_person'] as const).map(format => <label key={format} className="flex cursor-pointer items-center gap-3 py-2 text-base text-slate-800 dark:text-slate-200"><input type="checkbox" checked={draft.formats.includes(format)} aria-invalid={showStepErrors && !draft.formats.length} onChange={() => toggleFormat(format)} className="h-5 w-5 accent-slate-900"/>{format === 'online' ? 'Online' : 'In person'}</label>)}</div><InlineIssue show={showStepErrors && !draft.formats.length}>Choose a format.</InlineIssue></div>
              <div><h3 className="text-xl font-semibold text-slate-900 dark:text-white">Mentoring style</h3><p className="mt-1 text-base text-slate-600 dark:text-slate-300">Select all that fit.</p><div className="mt-2">{MENTOR_METHODS.map(method => <label key={method} className="flex cursor-pointer items-center gap-3 border-b border-slate-200 py-3 text-base text-slate-700 dark:border-slate-800 dark:text-slate-300"><input type="checkbox" checked={draft.mentoringMethods?.includes(method)} aria-invalid={showStepErrors && !draft.mentoringMethods?.length} onChange={() => toggleList('mentoringMethods', method, 7)} className="h-5 w-5 accent-slate-900"/>{method}</label>)}</div><InlineIssue show={showStepErrors && !draft.mentoringMethods?.length}>Choose a style.</InlineIssue></div>
            </section>
          </div>
        </section>}

        {step === 2 && <section key={step} data-direction={transitionDirection} className="mentor-step-page mx-auto w-full max-w-5xl space-y-8">
          <header><h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Learners</h2><p className="mt-2 text-base text-slate-600 dark:text-slate-300 sm:text-lg">{pageDescriptions[2]}</p></header>
          <div className="grid gap-x-10 md:grid-cols-2 xl:grid-cols-3">{MENTORY_AUDIENCES.map(audience => <label key={audience} className={`flex cursor-pointer items-center gap-4 border-b border-slate-200 py-5 text-base transition dark:border-slate-800 sm:text-lg ${draft.targetAudience?.includes(audience) ? 'font-semibold text-slate-950 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}><input type="checkbox" checked={draft.targetAudience?.includes(audience)} aria-invalid={showStepErrors && !draft.targetAudience?.length} onChange={() => toggleList('targetAudience', audience, 12)} className="h-5 w-5 accent-slate-900"/>{audience}</label>)}<InlineIssue className="col-span-full" show={showStepErrors && !draft.targetAudience?.length}>Choose a learner group.</InlineIssue></div>
        </section>}

        {step === 3 && <section key={step} data-direction={transitionDirection} className="mentor-step-page mx-auto w-full max-w-4xl space-y-8">
          <header><h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Social links</h2><p className="mt-2 text-base text-slate-600 dark:text-slate-300 sm:text-lg">{pageDescriptions[3]}</p></header>
          <Field label="Phone number for calls (optional)"><input className={wizardInput} type="tel" autoComplete="tel" maxLength={40} value={draft.phoneNumber || ''} onChange={event => update('phoneNumber', event.target.value)} placeholder="Include country code, e.g. +256"/></Field>
          <section>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">Choose social links</h3>
            <p className="mt-1 text-base text-slate-600 dark:text-slate-300">Only selected links appear on your profile.</p>
            <div className="mt-3 grid gap-x-10 md:grid-cols-2">
              {EDITABLE_SOCIALS.map(({ key, label }) => {
                const selected = Object.prototype.hasOwnProperty.call(draft.socialLinks || {}, key);
                const invalidWebsite = key === 'website' && Boolean(draft.socialLinks?.website?.trim()) && !isSecureUrl(draft.socialLinks?.website || '');
                return <div key={key} className="border-b border-slate-200 py-4 dark:border-slate-800">
                  <label className="flex cursor-pointer items-center gap-3 text-base text-slate-800 dark:text-slate-200"><input type="checkbox" checked={selected} onChange={() => toggleSocial(key)} className="h-5 w-5 accent-slate-900"/>{label}</label>
                  {selected && <input className={`${wizardInput} mt-3`} aria-invalid={showStepErrors && invalidWebsite} aria-label={`${label} link or username`} placeholder={key === 'website' ? 'https://example.com' : key === 'whatsapp' ? 'Username, number, or wa.me link' : `${label} URL or username`} value={draft.socialLinks?.[key] || ''} onChange={event => update('socialLinks', { ...draft.socialLinks, [key]: event.target.value })}/>}
                  <InlineIssue show={showStepErrors && invalidWebsite}>Use https://.</InlineIssue>
                </div>;
              })}
            </div>
          </section>
          <section>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">Another website</h3>
            <p className="mt-1 text-base text-slate-600 dark:text-slate-300">Add a name and an https:// link.</p>
            <div className="mt-3 grid gap-3 md:grid-cols-[.65fr_1fr_auto]">
              <input className={wizardInput} aria-invalid={showStepErrors && Boolean(additionalUrl.trim()) && !additionalLabel.trim()} value={additionalLabel} onChange={event => setAdditionalLabel(event.target.value)} placeholder="Link name" aria-label="Additional link name"/>
              <input className={wizardInput} aria-invalid={showStepErrors && Boolean(additionalLabel.trim() || additionalUrl.trim()) && !isSecureUrl(additionalUrl)} type="url" value={additionalUrl} onChange={event => setAdditionalUrl(event.target.value)} placeholder="https://example.com" aria-label="Additional website URL"/>
              <button type="button" onClick={addAdditionalLink} className="min-h-12 px-4 text-base font-medium text-slate-800 underline underline-offset-4 dark:text-slate-200">Add link</button>
            </div>
            <InlineIssue show={showStepErrors && (Boolean(additionalLabel.trim() || additionalUrl.trim()) && (!additionalLabel.trim() || !isSecureUrl(additionalUrl)) || Boolean(draft.additionalLinks?.some(link => !isSecureUrl(link.url))))}>Complete or fix the extra link.</InlineIssue>
            {Boolean(draft.additionalLinks?.length) && <div className="mt-3">{draft.additionalLinks?.map((link, index) => <div key={`${link.label}-${index}`} className="flex items-center justify-between gap-3 border-b border-slate-200 py-3 text-base dark:border-slate-800"><span className="truncate"><strong>{link.label}</strong> · {link.url}</span><button type="button" aria-label={`Remove ${link.label}`} onClick={() => update('additionalLinks', (draft.additionalLinks || []).filter((_, itemIndex) => itemIndex !== index))}><X size={18}/></button></div>)}</div>}
          </section>
          <p className="border-l-2 border-slate-300 pl-4 text-base leading-7 text-slate-600 dark:border-slate-700 dark:text-slate-300">Your public profile is visible to signed-in GoLearn members. Private mentorship requests and workspaces stay private.</p>
        </section>}
      </main>

      <footer className="flex w-full shrink-0 items-center justify-between gap-4 border-t border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-950 sm:px-10 lg:px-16">
        <div>{step > 0 && <button type="button" onClick={() => { setAttemptedStep(null); setTransitionDirection('back'); setStep(current => current - 1); }} className="inline-flex min-h-12 items-center px-2 text-base font-medium text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white">Back</button>}</div>
        {step < 3 ? <button type="button" onClick={nextStep} disabled={uploading} className={wizardButton}>Continue <ArrowRight size={20}/></button> : <button type="button" onClick={() => void publish()} disabled={uploading || saving} className={wizardButton}>{saving ? 'Saving profile…' : 'Finish setup'} <ArrowRight size={20}/></button>}
      </footer>
      </>}

      {view === 'congratulations' && <>
        <main className="mentor-completion-screen grid min-h-0 flex-1 place-items-center overflow-y-auto px-6 py-10 sm:px-10">
          <div className="mentor-screen-copy w-full max-w-2xl">
            <p className="text-sm font-medium tracking-wide text-emerald-800 dark:text-emerald-300">Mentory</p>
            <h1 id="mentor-wizard-title" className="mt-4 text-4xl font-normal tracking-tight text-slate-950 dark:text-white sm:text-6xl">Congratulations</h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">Your mentor profile is ready for learners. Take a moment to review how it will appear.</p>
            <button type="button" onClick={() => setView('overview')} className={`${wizardButton} mt-9`}>Continue to profile overview</button>
          </div>
        </main>
      </>}

      {view === 'overview' && <>
        <main className="mentor-overview-screen min-h-0 flex-1 overflow-y-auto px-6 py-8 sm:px-10 sm:py-10">
          <div className="mx-auto w-full max-w-3xl">
            <h1 id="mentor-wizard-title" className="text-3xl font-normal tracking-tight text-slate-950 dark:text-white sm:text-4xl">Profile overview</h1>
            <p className="mt-2 text-base text-slate-600 dark:text-slate-300">Here is the profile learners will see in Mentory.</p>
            <section className="mentor-overview-card mt-7 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-50 text-xl font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">{draft.profileImageUrl ? <img src={draft.profileImageUrl} alt={`${draft.displayName} profile`} className="h-full w-full object-cover"/> : draft.displayName.trim().slice(0, 1).toUpperCase()}</div>
                <div className="min-w-0"><h2 className="truncate text-xl font-bold text-slate-950 dark:text-white">{draft.displayName}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{draft.headline}</p></div>
              </div>
              <p className="mt-6 whitespace-pre-wrap text-base leading-7 text-slate-700 dark:text-slate-200">{draft.biography}</p>
              <div className="mt-6 grid gap-6 border-t border-slate-200 pt-6 dark:border-slate-800 sm:grid-cols-2">
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Mentorship areas</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{(draft.expertise || []).join(', ') || 'None selected'}</p></div>
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Learners</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{(draft.targetAudience || []).join(', ') || 'None selected'}</p></div>
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Location and experience</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{[draft.location, draft.region, draft.experienceYears ? `${draft.experienceYears} years` : ''].filter(Boolean).join(' · ') || 'Not provided'}</p></div>
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Ways to connect</h3><p className="mt-2 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">{Object.entries(draft.socialLinks || {}).filter(([, value]) => Boolean(value?.trim())).map(([platform, value]) => `${platform}: ${value}`).join(' · ') || 'No social links added'}</p></div>
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Formats and mentoring style</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{[...(draft.formats || []).map(format => format === 'in_person' ? 'In person' : 'Online'), ...(draft.mentoringMethods || [])].join(', ') || 'Not provided'}</p></div>
              </div>
              {Boolean(draft.additionalLinks?.length) && <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">More links</h3><ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">{draft.additionalLinks?.map(link => <li key={`${link.label}-${link.url}`}>{link.label}: {link.url}</li>)}</ul></div>}
            </section>
            <button type="button" onClick={onClose} className={`${wizardButton} mt-7`}>Go to Mentory dashboard</button>
          </div>
        </main>
      </>}
    </section>
  </div>;
}

function ProfilePrompt({ hasSavedDraft, onClose, onProceed }: { hasSavedDraft: boolean; onClose: () => void; onProceed: () => void }) {
  return <div className="mentor-prompt-backdrop fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-5" role="presentation">
    <section className="mentor-prompt-card w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:p-9" role="dialog" aria-modal="true" aria-labelledby="mentor-prompt-title">
      <p className="text-sm font-medium tracking-wide text-emerald-800 dark:text-emerald-300">Mentory</p>
      <h2 id="mentor-prompt-title" className="mt-3 text-3xl font-normal tracking-tight text-slate-950 dark:text-white">{hasSavedDraft ? 'Finish your mentor profile' : 'Create your mentor profile'}</h2>
      <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">Share your experience so learners can find you and get thoughtful guidance.</p>
      <div className="mt-7 flex flex-wrap-reverse items-center justify-end gap-3">
        <button type="button" onClick={onClose} className="min-h-12 rounded-lg px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Not now</button>
        <button type="button" onClick={onProceed} className={wizardButton}>{hasSavedDraft ? 'Continue setup' : 'Proceed'}</button>
      </div>
    </section>
  </div>;
}

function InlineIssue({ show, children, className = '' }: { show: boolean; children: React.ReactNode; className?: string }) {
  return show ? <p role="alert" className={`mt-1 text-xs font-medium text-rose-700 dark:text-rose-300 ${className}`}>{children}</p> : null;
}

function ProfilePhotoUpload({ value, uploading, onUploading, onChange }: { value: string; uploading: boolean; onUploading: (value: boolean) => void; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose an image file.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('Image must be 10 MB or less.'); return; }
    setError(''); onUploading(true);
    try { const type = mapFileToCloudinaryType(file, file.name); const url = await uploadToCloudinary(file, type, { showErrorToast: false }); onChange(url); }
    catch { setError('Upload failed. Please try again.'); }
    finally { onUploading(false); }
  };
  return <div className="relative flex w-[92px] shrink-0 flex-col items-start gap-1"><button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} aria-label={value ? 'Change profile picture' : 'Upload profile picture'} className="group relative grid h-[76px] w-[76px] place-items-center overflow-hidden rounded-[1.2rem] bg-slate-100 text-slate-500 transition hover:ring-2 hover:ring-slate-300 dark:bg-slate-900 dark:hover:ring-slate-600">{value ? <img src={value} alt="Profile picture preview" className="h-full w-full object-cover"/> : <Users size={27} />}{uploading && <span className="absolute inset-0 grid place-items-center bg-black/45"><Loader2 size={20} className="animate-spin text-white"/></span>}</button><button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className="inline-flex items-center gap-1 text-sm font-medium text-slate-700 hover:text-slate-950 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"><Upload size={15}/> {value ? 'Change photo' : 'Upload photo'}</button><input ref={inputRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a profile picture" onChange={event => { void handleFile(event.target.files?.[0]); event.target.value = ''; }}/>{error && <span className="absolute left-0 top-full mt-1 w-40 text-sm font-medium text-rose-600">{error}</span>}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="mentor-field-label block space-y-1.5 text-base font-semibold text-slate-800 dark:text-slate-200">{label}{children}</label>; }
function Workspace({ title, icon, children, onAdd }: { title: string; icon: React.ReactNode; children: React.ReactNode; onAdd: () => void }) { return <section className={panel}><header className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-semibold">{icon}{title}</h2><button aria-label={`Add ${title}`} onClick={onAdd} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><Plus size={16}/></button></header>{children || <p className="text-sm text-slate-600 dark:text-slate-300">Nothing here yet.</p>}</section>; }
function Empty({ title, message }: { title: string; message: string }) { return <div className={`${panel} text-center`}><Users className="mx-auto mb-2 text-slate-500"/><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{message}</p></div>; }


const LESSON_TIME_ZONES = [
  'Africa/Kampala', 'Africa/Nairobi', 'Africa/Dar_es_Salaam', 'Africa/Johannesburg', 'Africa/Lagos', 'Africa/Cairo', 'Africa/Accra',
  'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Toronto', 'America/Sao_Paulo',
  'Australia/Sydney', 'Pacific/Auckland', 'UTC',
] as const;

function MentorLessonDialog({ mode, mentorName, userId, onClose, onDone }: {
  mode: 'post' | 'schedule';
  mentorName: string;
  userId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const isSchedule = mode === 'schedule';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('UGX');
  const [teamPricingText, setTeamPricingText] = useState('');
  const [prerequisites, setPrerequisites] = useState('');
  const [agendaText, setAgendaText] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [duration, setDuration] = useState('60');
  const [timeZone, setTimeZone] = useState<string>('Africa/Kampala');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const zonedToUtcIso = (localDate: string, time: string, zone: string): string => {
    const [y, mo, d] = localDate.split('-').map(Number);
    const [hh, mm] = time.split(':').map(Number);
    const asUtc = Date.UTC(y, (mo || 1) - 1, d || 1, hh || 0, mm || 0);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(asUtc));
    const get = (t: string) => Number((parts.match(new RegExp(`${t}: (\\d+)`)) || [])[1] || 0);
    const zoneAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return new Date(asUtc - (zoneAsUtc - asUtc)).toISOString();
  };

  const handleVideo = async (file: File | null) => {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('video/')) { setError('Please choose a video file for this lesson.'); return; }
    setVideoFile(file);
    setUploading(true);
    setUploadPct(0);
    try {
      const url = await uploadToCloudinary(file, mapFileToCloudinaryType(file), {
        userId,
        referenceId: 'mentory-lesson',
        purpose: 'mentory_lesson_video',
        onProgress: (p: number) => setUploadPct(Math.round(p)),
      });
      setVideoUrl(url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Video upload failed. Please try again.');
      setVideoFile(null);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) { setError('Add a lesson title.'); return; }
    if (!description.trim()) { setError('Add a short description of the lesson.'); return; }
    if (!isSchedule && !videoUrl) { setError(uploading ? 'Your video is still uploading…' : 'Upload the lesson video to post it.'); return; }
    if (isSchedule && !date) { setError('Choose the date for this live lesson.'); return; }
    const priceNum = Math.max(0, Number(price || 0) || 0);
    const teamPricing = teamPricingText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s*[-–—to]+\s*(\d+|\+)?\s*[:=]\s*([\d,.\s]+)$/i) || line.match(/^(\d+)\+\s*[:=]\s*([\d,.\s]+)$/);
        if (!match) return null;
        const minMembers = Number(match[1]);
        const isPlus = match.length === 3 || (match[2] || '').includes('+') || !match[2];
        const maxMembers = isPlus ? null : Number(match[2]);
        const priceValue = Number(String(match[match.length - 1]).replace(/[^0-9.]/g, ''));
        if (!Number.isFinite(minMembers) || minMembers < 2 || !Number.isFinite(priceValue) || priceValue < 0) return null;
        if (maxMembers != null && maxMembers < minMembers) return null;
        return { minMembers, maxMembers, price: priceValue };
      })
      .filter((band): band is { minMembers: number; maxMembers: number | null; price: number } => Boolean(band));
    if (teamPricingText.trim() && teamPricing.length === 0) {
      setError('Team prices look incorrect. Use one range per line, e.g. "2-5: 50000" or "16+: 200000".');
      return;
    }
    const agenda = agendaText.split('\n').map((s) => s.trim()).filter(Boolean);
    const durationNum = Math.max(5, Number(duration || 60) || 60);
    let scheduledDate = new Date().toISOString();
    let endDate: string | undefined;
    if (isSchedule) {
      try {
        scheduledDate = zonedToUtcIso(date, startTime, timeZone);
        endDate = new Date(new Date(scheduledDate).getTime() + durationNum * 60000).toISOString();
      } catch { setError('That date and time could not be understood. Please check them.'); return; }
    }
    setSaving(true);
    try {
      await createLesson({
        title: title.trim(),
        description: description.trim(),
        teacherId: userId,
        teacherName: mentorName,
        scheduledDate,
        duration: isSchedule ? durationNum : 0,
        enrollmentFee: priceNum,
        price: priceNum,
        teamPricing: teamPricing.length ? teamPricing : undefined,
        currency: currency.toUpperCase(),
        category: category.trim() || undefined,
        agenda: agenda.length ? agenda : undefined,
        prerequisites: prerequisites.trim() || undefined,
        timeZone: isSchedule ? timeZone : undefined,
        endDate,
        kind: isSchedule ? 'live' : 'video',
        videoUrl: isSchedule ? undefined : videoUrl,
        status: isSchedule ? 'scheduled' : 'completed',
        source: 'mentory',
      });
      onDone();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not publish this lesson. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const fieldLabel = 'block text-sm font-semibold text-slate-800 dark:text-slate-100';
  const fieldHelp = 'mt-1 text-xs text-slate-500 dark:text-slate-400';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={isSchedule ? 'Schedule a live lesson' : 'Post a lesson'}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white">{isSchedule ? 'Schedule a live lesson' : 'Post a lesson'}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{isSchedule ? 'Learners will see the date, time, price and what you will teach.' : 'Upload a recorded lesson video, like a TikTok post.'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {!isSchedule && (
            <div>
              <label className={fieldLabel} htmlFor="lesson-video">Lesson video</label>
              <input id="lesson-video" type="file" accept="video/*" className="mt-2 w-full text-sm text-slate-600 dark:text-slate-300" onChange={(e) => void handleVideo(e.target.files?.[0] || null)} disabled={uploading} />
              {uploading && <p className={fieldHelp}>Uploading video… {uploadPct}%</p>}
              {videoUrl && !uploading && <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">Video ready to post.</p>}
              {videoFile && !videoUrl && !uploading && <p className={fieldHelp}>{videoFile.name}</p>}
            </div>
          )}

          <div>
            <label className={fieldLabel} htmlFor="lesson-title">Title of the lesson</label>
            <input id="lesson-title" className={`${input} mt-2`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Introduction to Photosynthesis" maxLength={120} />
          </div>

          <div>
            <label className={fieldLabel} htmlFor="lesson-description">Description</label>
            <textarea id="lesson-description" className={`${input} mt-2`} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="What is this lesson about? Links you paste here stay clickable for learners." maxLength={2000} />
            <p className={fieldHelp}>You can paste links in the description — learners can tap them.</p>
          </div>

          <div>
            <label className={fieldLabel} htmlFor="lesson-category">Category</label>
            <input id="lesson-category" className={`${input} mt-2`} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Biology, Mathematics, ICT" maxLength={60} />
          </div>

          <div>
            <label className={fieldLabel} htmlFor="lesson-agenda">{isSchedule ? 'Agenda — what you will teach (one point per line)' : 'What learners will learn (one point per line)'}</label>
            <textarea id="lesson-agenda" className={`${input} mt-2`} value={agendaText} onChange={(e) => setAgendaText(e.target.value)} rows={4} placeholder={'First point\nSecond point\nThird point'} />
          </div>

          <div>
            <label className={fieldLabel} htmlFor="lesson-prereq">Prerequisites (optional)</label>
            <textarea id="lesson-prereq" className={`${input} mt-2`} value={prerequisites} onChange={(e) => setPrerequisites(e.target.value)} rows={2} placeholder="What should learners know or bring before this lesson?" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel} htmlFor="lesson-price">Individual price (0 = free)</label>
              <input id="lesson-price" type="number" min="0" step="1" inputMode="numeric" className={`${input} mt-2`} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
            </div>
            <div>
              <label className={fieldLabel} htmlFor="lesson-currency">Currency</label>
              <select id="lesson-currency" className={`${input} mt-2`} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {['UGX', 'KES', 'TZS', 'USD', 'GBP', 'EUR', 'NGN', 'ZAR'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className={fieldLabel} htmlFor="lesson-team-price">Team price ranges (optional)</label>
            <textarea id="lesson-team-price" className={`${input} mt-2`} value={teamPricingText} onChange={(e) => setTeamPricingText(e.target.value)} rows={3} placeholder={'2-5: 50000\n6-15: 120000\n16+: 200000'} />
            <p className={fieldHelp}>One range per line. A team owner or admin buys once for the whole team — every member gets access. Leave blank if teams cannot buy this lesson.</p>
          </div>

          {isSchedule && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={fieldLabel} htmlFor="lesson-date">Date</label>
                  <input id="lesson-date" type="date" className={`${input} mt-2`} value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div>
                  <label className={fieldLabel} htmlFor="lesson-start">Start time</label>
                  <input id="lesson-start" type="time" className={`${input} mt-2`} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={fieldLabel} htmlFor="lesson-duration">Duration (minutes)</label>
                  <input id="lesson-duration" type="number" min="5" step="5" inputMode="numeric" className={`${input} mt-2`} value={duration} onChange={(e) => setDuration(e.target.value)} />
                </div>
                <div>
                  <label className={fieldLabel} htmlFor="lesson-zone">Time zone</label>
                  <select id="lesson-zone" className={`${input} mt-2`} value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
                    {LESSON_TIME_ZONES.map((zone) => <option key={zone} value={zone}>{zone.replace('_', ' ')}</option>)}
                  </select>
                  <p className={fieldHelp}>Choose your region’s time zone — learners see it on the lesson.</p>
                </div>
              </div>
            </>
          )}

          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200" disabled={saving}>Cancel</button>
            <button type="submit" className={`${button} flex-1`} disabled={saving || uploading}>
              {saving ? 'Publishing…' : isSchedule ? 'Schedule lesson' : 'Post lesson'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

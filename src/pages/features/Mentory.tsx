import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, CircleAlert, GraduationCap, Loader2, Linkedin, MessageCircle, Phone, Plus, Search, Users, X } from 'lucide-react';
import { siFacebook, siInstagram, siReddit, siSnapchat, siTiktok, siWhatsapp, siX, siYoutube } from 'simple-icons';
import { addWorkspaceItem, changeMentorshipStatus, decideRequest, getMyMentorProfile, listMentorProfiles, listMentorships, listRequests, listWorkspaceItems, saveMentorProfile, sendRequest, updateWorkspaceItem, withdrawRequest } from '@/services/mentoryService';
import { calculateGoalProgress } from '@/lib/mentoryDomain';
import type { MentorProfile, MentorySocialPlatform, MentoryGoal, MentorySession, MentoryTask, MentorRequest, Mentorship } from '@/types/mentory';
import MentoryCommunity from '@/pages/features/MentoryCommunity';
import { addMilestone, listMilestones, setMilestoneStatus } from '@/services/mentoryExtendedService';
import type { MentoryMilestone } from '@/types/mentoryExtended';
import { MediaUploadField } from '@/components/MediaUploadField';
import { MENTORY_AUDIENCES, MENTORY_TOPIC_GROUPS } from '@/lib/mentoryTaxonomy';

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50';
const panel = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';
const socialOptions = [
  { key: 'tiktok', label: 'TikTok', icon: siTiktok }, { key: 'snapchat', label: 'Snapchat', icon: siSnapchat },
  { key: 'instagram', label: 'Instagram', icon: siInstagram }, { key: 'facebook', label: 'Facebook', icon: siFacebook },
  { key: 'linkedin', label: 'LinkedIn', icon: null }, { key: 'reddit', label: 'Reddit', icon: siReddit },
  { key: 'youtube', label: 'YouTube', icon: siYoutube }, { key: 'x', label: 'X', icon: siX },
  { key: 'whatsapp', label: 'WhatsApp', icon: siWhatsapp },
] as const;

function safeSocialHref(platform: MentorySocialPlatform, rawValue: string): string | null {
  const value = rawValue.trim();
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;
  if (/^http:\/\//i.test(value)) return value.replace(/^http:/i, 'https:');
  const handle = value.replace(/^@/, '').replace(/^\//, '');
  const urls: Partial<Record<MentorySocialPlatform, string>> = {
    tiktok: `https://www.tiktok.com/@${handle}`, snapchat: `https://www.snapchat.com/add/${handle}`,
    instagram: `https://www.instagram.com/${handle}`, facebook: `https://www.facebook.com/${handle}`,
    linkedin: `https://www.linkedin.com/in/${handle}`, reddit: `https://www.reddit.com/user/${handle}`,
    youtube: `https://www.youtube.com/@${handle}`, x: `https://x.com/${handle}`,
  };
  return platform === 'whatsapp' ? null : urls[platform] || null;
}

function BrandSocialMark({ platform }: { platform: MentorySocialPlatform }) {
  const option = socialOptions.find(item => item.key === platform);
  if (!option) return null;
  if (platform === 'linkedin') return <Linkedin aria-hidden="true" size={18} className="text-[#0a66c2]"/>;
  const icon = option.icon;
  return icon ? <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill={`#${icon.hex}`}><path d={icon.path}/></svg> : null;
}

function SocialProfileLinks({ links, whatsappUsername }: { links?: MentorProfile['socialLinks']; whatsappUsername?: string }) {
  const entries = socialOptions.filter(({ key }) => links?.[key]?.trim());
  if (!entries.length && !whatsappUsername?.trim()) return null;
  return <div className="mt-4" aria-label="Mentor social profiles"><div className="flex flex-wrap gap-2">{entries.map(({ key, label }) => {
    const value = links?.[key]?.trim() || '';
    const href = safeSocialHref(key, value);
    const mark = <BrandSocialMark platform={key}/>;
    return href
      ? <a key={key} href={href} target="_blank" rel="noreferrer" aria-label={`Open ${label} profile`} title={`${label}: ${value}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800">{mark}</a>
      : <span key={key} title={`${label}: ${value}`} aria-label={`${label} username: ${value}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">{mark}</span>;
  })}</div>{whatsappUsername?.trim() && <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"><BrandSocialMark platform="whatsapp"/><span>WhatsApp username: <strong>{whatsappUsername.trim().startsWith('@') ? whatsappUsername.trim() : `@${whatsappUsername.trim()}`}</strong></span></p>}</div>;
}

export default function Mentory() {
  const { currentUser, userData, userRole } = useAuth();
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
  const [tab, setTab] = useState<'discover' | 'requests' | 'mentorships'>('discover');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const promptHandled = useRef(false);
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
    if (loading || !uid || mine || promptHandled.current || mentorshipId === 'community') return;
    promptHandled.current = true;
    try {
      const key = `mentory-profile-prompt:${uid}`;
      if (!window.sessionStorage.getItem(key)) { window.sessionStorage.setItem(key, 'shown'); setShowForm(true); }
    } catch { setShowForm(true); }
  }, [loading, uid, mine, mentorshipId]);
  useEffect(() => {
    if (!uid || !activeMentorshipId) return;
    Promise.all([listWorkspaceItems<MentoryGoal>(uid, activeMentorshipId, 'mentoryGoals'), listWorkspaceItems<MentoryTask>(uid, activeMentorshipId, 'mentoryTasks'), listWorkspaceItems<MentorySession>(uid, activeMentorshipId, 'mentorySessions'), listMilestones(uid, activeMentorshipId)])
      .then(([loadedGoals, loadedTasks, loadedSessions, loadedMilestones]) => { setGoals(loadedGoals); setTasks(loadedTasks); setSessions(loadedSessions); setMilestones(loadedMilestones); })
      .catch(loadError => toast.error(loadError instanceof Error ? loadError.message : 'Workspace could not load.'));
  }, [uid, activeMentorshipId]);

  const act = async (fn: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    try { await fn(); toast.success(successMessage); await refresh(); }
    catch (actionError) { toast.error(actionError instanceof Error ? actionError.message : 'Action failed.'); }
    finally { setBusy(false); }
  };

  const createProfile = async (form: FormData) => {
    const split = (key: string) => String(form.get(key) || '').split(',').map(item => item.trim()).filter(Boolean).slice(0, 20);
    const socialLinks = Object.fromEntries(socialOptions.map(({ key }) => [key, String(form.get(`social.${key}`) || '').trim()]).filter(([, value]) => Boolean(value))) as MentorProfile['socialLinks'];
    const data: MentorProfile = {
      ownerId: uid,
      displayName: String(form.get('displayName') || '').trim(),
      role: mine?.role || userRole || 'student',
      headline: String(form.get('headline') || '').trim(),
      biography: String(form.get('biography') || '').trim(),
      expertise: form.getAll('expertise').map(String).slice(0, 12),
      industries: split('industries'), languages: split('languages'), experienceYears: Number(form.get('experienceYears') || 0),
      formats: ['online', 'in_person'], location: String(form.get('location') || '').trim(), region: String(form.get('region') || '').trim(),
      profileImageUrl: String(form.get('profileImageUrl') || '').trim(), wallpaperUrl: String(form.get('wallpaperUrl') || '').trim(),
      phoneNumber: String(form.get('phoneNumber') || '').trim(), whatsappUsername: String(form.get('whatsappUsername') || '').trim(),
      socialLinks, targetAudience: form.getAll('targetAudience').map(String).slice(0, 12), isPublished: true, createdAt: mine?.createdAt,
    };
    await saveMentorProfile(uid, data);
    setShowForm(false);
    await refresh();
  };

  const createRequest = async (profile: MentorProfile) => {
    const objectives = window.prompt(`What are your mentorship objectives for ${profile.displayName}? (at least 10 characters)`);
    if (!objectives) return;
    await act(() => sendRequest(uid, userData?.fullName || currentUser?.displayName || 'GoLearn member', userRole || 'student', profile, { objectives, expectations: '', preferredFormat: 'online', relevantBackground: '', message: '' }), 'Request sent');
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

  const filteredProfiles = useMemo(() => {
    const query = queryText.trim().toLowerCase();
    return profiles.filter(profile => profile.ownerId !== uid && (!query || [profile.displayName, profile.headline, profile.biography, profile.location || '', profile.region || '', ...profile.expertise, ...profile.industries, ...(profile.targetAudience || [])].join(' ').toLowerCase().includes(query)));
  }, [profiles, queryText, uid]);

  if (loading) return <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8" aria-label="Loading Mentory" aria-busy="true"><div className="h-8 w-40 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"/><div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/><div className="grid gap-4 md:grid-cols-2"><div className="h-52 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/><div className="h-52 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"/></div></div>;
  if (error) return <div className="mx-auto max-w-3xl p-6"><div className={panel}><CircleAlert className="mb-2 text-rose-500"/><h2 className="font-semibold">Mentory could not load</h2><p className="my-2 text-sm text-slate-600 dark:text-slate-300">{error}</p><button className={button} onClick={() => void refresh()}>Retry</button></div></div>;
  if (mentorshipId === 'community') return <MentoryCommunity/>;

  if (selected) return <main className="mx-auto max-w-6xl space-y-5 p-4 pb-28 md:p-8">
    <button onClick={() => navigate('/mentory')} className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"><ArrowLeft size={16}/> All mentorships</button>
    <header className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{selected.status} mentorship</p><h1 className="text-2xl font-semibold">{selected.mentorId === uid ? selected.menteeName : selected.mentorName}</h1><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{selected.objectives}</p></div><div className="flex gap-2">{selected.chatId && <button className={button} onClick={() => navigate(`/chat/${selected.chatId}`)}><MessageCircle size={16}/> Chat</button>}<select aria-label="Mentorship status" className={`${input} w-auto`} value={selected.status} onChange={event => void act(() => changeMentorshipStatus(uid, selected, event.target.value as Mentorship['status']), 'Status updated')}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></select></div></div><div className="mt-5"><div className="mb-1 flex justify-between text-xs text-slate-600 dark:text-slate-300"><span>Goal progress</span><span>{calculateGoalProgress(goals)}%</span></div><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded-full bg-emerald-600" style={{ width: `${calculateGoalProgress(goals)}%` }}/></div></div></header>
    <div className="grid gap-4 md:grid-cols-2">
      <Workspace title="Goals" icon={<Check/>} onAdd={() => void addItem('mentoryGoals')}>{goals.map(goal => <div key={goal.id} className="border-b py-3 text-sm dark:border-slate-800"><div className="flex justify-between gap-2"><strong>{goal.title}</strong><select aria-label={`Status for ${goal.title}`} value={goal.status} onChange={event => void updateWorkspaceItem(uid, 'mentoryGoals', goal.id, { status: event.target.value }, selected.id).then(() => listWorkspaceItems<MentoryGoal>(uid, selected.id, 'mentoryGoals').then(setGoals)).catch(loadError => toast.error(loadError.message))}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></div></div>)}</Workspace>
      <Workspace title="Tasks" icon={<Check/>} onAdd={() => void addItem('mentoryTasks')}>{tasks.map(task => <div key={task.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{task.title}</strong><p className="text-slate-600 dark:text-slate-300">{task.status.replace('_', ' ')} · {task.priority}</p></div>)}</Workspace>
      <Workspace title="Sessions" icon={<CalendarDays/>} onAdd={() => void addItem('mentorySessions')}>{sessions.map(session => <div key={session.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{session.title}</strong><p className="text-slate-600 dark:text-slate-300">{new Date(session.startAt).toLocaleString()} · {session.durationMinutes} min</p><p className="text-xs text-slate-500">Meeting links are not created by Mentory.</p></div>)}</Workspace>
      <Workspace title="Milestones" icon={<Check/>} onAdd={() => { const title = window.prompt('Milestone title'); if (title) void addMilestone(uid, selected.id, { title, outcome: '', dueDate: '', status: 'not_started' }).then(() => listMilestones(uid, selected.id).then(setMilestones)).catch(addError => toast.error(addError.message)); }}>{milestones.map(milestone => <div key={milestone.id} className="border-b py-3 text-sm dark:border-slate-800"><strong>{milestone.title}</strong><select className="ml-2 rounded-lg border bg-transparent p-1 text-xs" value={milestone.status} aria-label={`Status for ${milestone.title}`} onChange={event => void setMilestoneStatus(uid, milestone, event.target.value as MentoryMilestone['status']).then(() => listMilestones(uid, selected.id).then(setMilestones)).catch(loadError => toast.error(loadError.message))}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></div>)}</Workspace>
    </div>
  </main>;

  const pendingRequests = requests.filter(request => request.mentorId === uid && request.status === 'pending').length;
  return <main className="mx-auto max-w-6xl space-y-6 p-4 pb-28 md:p-8">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-emerald-700 dark:text-emerald-400"><GraduationCap size={16}/> Mentory</p><h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950 dark:text-white md:text-4xl">Grow through meaningful guidance.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">Find the right knowledge, share what you know, and make progress together.</p></div><div className="flex flex-wrap items-center gap-2"><button className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" onClick={() => navigate('/mentory/community')}>Groups & programmes</button>{mine && <button className={button} onClick={() => setShowForm(true)}>Edit mentor profile <ArrowRight size={15}/></button>}</div></header>
    {mine && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><div className="relative h-28 bg-slate-100 dark:bg-slate-800 sm:h-36">{mine.wallpaperUrl && <img src={mine.wallpaperUrl} alt="" className="h-full w-full object-cover"/>}<div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"/></div><div className="flex flex-wrap items-center gap-3 p-4 pt-0 sm:p-5 sm:pt-0"><div className="-mt-9 grid h-[76px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-slate-100 text-xl font-bold text-slate-600 dark:border-slate-900 dark:bg-slate-800 dark:text-slate-200">{mine.profileImageUrl ? <img src={mine.profileImageUrl} alt={`${mine.displayName} profile`} className="h-full w-full object-cover"/> : mine.displayName.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1 pt-2"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Your mentor profile</p><h2 className="font-semibold">{mine.displayName}</h2><p className="text-sm text-slate-600 dark:text-slate-300">{mine.headline}</p></div><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Published</span></div></section>}
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Mentory sections">{(['discover', 'requests', 'mentorships'] as const).map(item => <button key={item} role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`rounded-xl px-4 py-2.5 text-sm font-semibold capitalize transition ${tab === item ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{item}{item === 'requests' && pendingRequests > 0 ? ` (${pendingRequests})` : ''}</button>)}</div>
    {tab === 'discover' ? <><div className={`${panel} !p-0`}><label className="flex items-center gap-3 px-4"><Search size={19} className="shrink-0 text-slate-500"/><input className="w-full bg-transparent py-4 text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white" placeholder="Search people, subjects, skills, or audience" value={queryText} onChange={event => setQueryText(event.target.value)}/><span className="sr-only">Search mentor profiles</span></label></div>
      {filteredProfiles.length ? <div className="grid gap-4 md:grid-cols-2">{filteredProfiles.map(profile => <article key={profile.ownerId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="relative h-24 bg-slate-100 dark:bg-slate-800">{profile.wallpaperUrl && <img src={profile.wallpaperUrl} alt="" className="h-full w-full object-cover"/>}<div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent"/></div><div className="p-5 pt-0"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="-mt-8 grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-slate-100 text-lg font-bold text-slate-600 dark:border-slate-900 dark:bg-slate-800 dark:text-slate-100">{profile.profileImageUrl ? <img src={profile.profileImageUrl} alt={`${profile.displayName} profile`} className="h-full w-full object-cover"/> : profile.displayName.slice(0, 1).toUpperCase()}</div><div className="min-w-0 pt-2"><h2 className="truncate font-semibold text-slate-950 dark:text-white">{profile.displayName}</h2><p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{profile.headline}</p></div></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{profile.experienceYears} yrs</span></div><p className="mt-4 line-clamp-4 text-sm leading-6 text-slate-700 dark:text-slate-300">{profile.biography}</p>{profile.location && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{profile.location}{profile.region ? ` · ${profile.region}` : ''}</p>}{profile.expertise.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{profile.expertise.slice(0, 5).map(topic => <span key={topic} className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:text-slate-200">{topic}</span>)}{profile.expertise.length > 5 && <span className="px-1 py-1 text-[11px] text-slate-500">+{profile.expertise.length - 5}</span>}</div>}{profile.targetAudience?.length ? <p className="mt-3 text-xs text-slate-600 dark:text-slate-400"><strong className="text-slate-800 dark:text-slate-200">Supports: </strong>{profile.targetAudience.join(' · ')}</p> : null}<SocialProfileLinks links={profile.socialLinks} whatsappUsername={profile.whatsappUsername}/><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">{profile.phoneNumber ? <a className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-emerald-700 dark:text-slate-300" href={`tel:${profile.phoneNumber.replace(/[^+\d]/g, '')}`}><Phone size={14}/> Call mentor</a> : <span/>}<button className={button} disabled={busy} onClick={() => void createRequest(profile)}>Request mentorship</button></div></div></article>)}</div> : <Empty title="No mentors found" message="Try another subject or skill. Mentor listings appear here when people publish their profiles."/>}</>
      : tab === 'requests' ? <div className="space-y-3">{requests.length ? requests.map(request => <article key={request.id} className={`${panel} flex flex-wrap items-center justify-between gap-4`}><div><strong>{request.mentorId === uid ? `Request from ${request.menteeName}` : `Request to ${request.mentorName}`}</strong><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{request.objectives}</p><span className="text-xs font-semibold capitalize text-emerald-800 dark:text-emerald-400">{request.status}</span></div><div className="flex gap-2">{request.status === 'pending' && request.mentorId === uid && <><button className={button} onClick={() => void act(() => decideRequest(uid, request, 'accepted'), 'Request accepted')}>Accept</button><button className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700" onClick={() => void act(() => decideRequest(uid, request, 'declined'), 'Request declined')}>Decline</button></>}{request.status === 'pending' && request.menteeId === uid && <button className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700" onClick={() => void act(() => withdrawRequest(uid, request), 'Request withdrawn')}>Withdraw</button>}</div></article>) : <Empty title="No requests yet" message="Mentorship requests and their status will appear here."/>}</div>
      : <div className="grid gap-4 md:grid-cols-2">{relationships.length ? relationships.map(relationship => <article key={relationship.id} className={panel}><p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">{relationship.status}</p><h2 className="mt-1 font-semibold">{relationship.mentorId === uid ? relationship.menteeName : relationship.mentorName}</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{relationship.objectives}</p><button className={`${button} mt-4`} onClick={() => navigate(`/mentory/${relationship.id}`)}>Open workspace</button></article>) : <Empty title="No mentorships yet" message="Accepted requests become private, persistent workspaces."/>}</div>}
    {showForm && <ProfileDialog profile={mine} userRole={userRole || 'student'} onClose={() => setShowForm(false)} onSubmit={form => void act(() => createProfile(form), mine ? 'Mentor profile updated' : 'Mentor profile published')}/>}
  </main>;
}

function ProfileDialog({ profile, userRole, onClose, onSubmit }: { profile: MentorProfile | null; userRole: string; onClose: () => void; onSubmit: (form: FormData) => void }) {
  const [topicSearch, setTopicSearch] = useState('');
  const [selectedTopics, setSelectedTopics] = useState<string[]>(profile?.expertise || []);
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>(profile?.targetAudience || []);
  const [profileImageUrl, setProfileImageUrl] = useState(profile?.profileImageUrl || '');
  const [wallpaperUrl, setWallpaperUrl] = useState(profile?.wallpaperUrl || '');
  const [uploadCount, setUploadCount] = useState(0);
  const onUploadingChange = (active: boolean) => setUploadCount(count => Math.max(0, count + (active ? 1 : -1)));
  const topicQuery = topicSearch.trim().toLowerCase();
  const matchingGroups = MENTORY_TOPIC_GROUPS.map(group => ({ ...group, topics: group.topics.filter(topic => topic.toLowerCase().includes(topicQuery)) })).filter(group => group.topics.length > 0);
  const toggleTopic = (topic: string) => setSelectedTopics(current => current.includes(topic) ? current.filter(item => item !== topic) : current.length < 12 ? [...current, topic] : current);
  const toggleAudience = (audience: string) => setSelectedAudiences(current => current.includes(audience) ? current.filter(item => item !== audience) : current.length < 12 ? [...current, audience] : current);
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-950" onSubmit={event => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); }}>
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-7"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-700 dark:text-emerald-400">Mentory profile</p><h2 className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{profile ? 'Update your mentor profile' : 'Create your mentor profile'}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Tell learners who you are and what you can help them learn.</p></div><button type="button" onClick={onClose} aria-label="Close mentor profile form" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X/></button></div>
      <div className="space-y-7 px-5 py-5 sm:px-7 sm:py-6">
        <section><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Your profile look</h3><p className="mb-4 mt-1 text-xs text-slate-600 dark:text-slate-400">A clear photo and cover help learners recognize you.</p><div className="grid gap-4 sm:grid-cols-2"><MediaUploadField label="Profile picture" description="Square photos work best. Up to 10 MB." value={profileImageUrl} onChange={setProfileImageUrl} previewAspect="1/1" onUploadingChange={onUploadingChange}/><MediaUploadField label="Profile wallpaper" description="A wide cover photo for your profile." value={wallpaperUrl} onChange={setWallpaperUrl} previewAspect="3/1" onUploadingChange={onUploadingChange}/></div><input type="hidden" name="profileImageUrl" value={profileImageUrl}/><input type="hidden" name="wallpaperUrl" value={wallpaperUrl}/></section>
        <section className="grid gap-4 sm:grid-cols-2"><Field label="Name shown on your profile"><input className={input} name="displayName" required maxLength={100} placeholder="Your name" defaultValue={profile?.displayName}/></Field><Field label="What you teach or mentor"><input className={input} name="headline" required maxLength={140} placeholder="e.g. A-level Chemistry and science projects" defaultValue={profile?.headline}/></Field><Field label="Years of experience"><input className={input} name="experienceYears" type="number" min="0" max="60" required defaultValue={profile?.experienceYears ?? 0}/></Field><Field label="Current GoLearn account role"><input className={`${input} opacity-70`} value={userRole.replace('_', ' ')} readOnly aria-readonly="true"/><span className="mt-1 block text-[11px] text-slate-500">Your existing account role is retained; this profile does not change it.</span></Field><Field label="Country or region"><input className={input} name="region" maxLength={100} placeholder="e.g. Uganda" defaultValue={profile?.region}/></Field><Field label="City or location"><input className={input} name="location" maxLength={120} placeholder="e.g. Kampala · online" defaultValue={profile?.location}/></Field></section>
        <section><div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Areas you can mentor</h3><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Pick up to 12 specific topics. Browse groups or search; your choices appear as chips.</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{selectedTopics.length}/12</span></div>
          {selectedTopics.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{selectedTopics.map(topic => <button key={topic} type="button" onClick={() => toggleTopic(topic)} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">{topic}<X size={13}/></button>)}</div>}
          <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-slate-700"><Search size={16} className="text-slate-500"/><input className="w-full bg-transparent py-3 text-sm outline-none dark:text-white" value={topicSearch} onChange={event => setTopicSearch(event.target.value)} placeholder="Search subjects, skills, or careers"/><span className="sr-only">Search mentor topics</span></label>
          <div className="mt-3 space-y-2">{matchingGroups.map((group, index) => <details key={group.name} open={Boolean(topicQuery) || (!topicQuery && index === 0)} className="group rounded-xl border border-slate-200 dark:border-slate-800"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800 marker:hidden dark:text-slate-100">{group.name}<ChevronDown size={16} className="shrink-0 transition group-open:rotate-180"/></summary><div className="grid gap-2 border-t border-slate-100 p-3 dark:border-slate-800 sm:grid-cols-2">{group.topics.map(topic => <label key={topic} className={`flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-xs leading-5 transition ${selectedTopics.includes(topic) ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-100' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900'} ${selectedTopics.length >= 12 && !selectedTopics.includes(topic) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}><input className="mt-1 accent-emerald-700" type="checkbox" name="expertise" value={topic} checked={selectedTopics.includes(topic)} disabled={selectedTopics.length >= 12 && !selectedTopics.includes(topic)} onChange={() => toggleTopic(topic)}/><span>{topic}</span></label>)}</div></details>)}</div>
          {matchingGroups.length === 0 && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">No topic matches yet. Search another phrase or tell learners in your profile description.</p>}
        </section>
        <section><div className="flex items-end justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Who do you support?</h3><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Select the learners or professionals you want to help.</p></div><span className="text-xs text-slate-500">{selectedAudiences.length} selected</span></div><div className="mt-3 flex flex-wrap gap-2">{MENTORY_AUDIENCES.map(audience => <label key={audience} className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-medium transition ${selectedAudiences.includes(audience) ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900'}`}><input className="sr-only" type="checkbox" name="targetAudience" value={audience} checked={selectedAudiences.includes(audience)} disabled={selectedAudiences.length >= 12 && !selectedAudiences.includes(audience)} onChange={() => toggleAudience(audience)}/>{audience}</label>)}</div></section>
        <section className="grid gap-4 sm:grid-cols-2"><Field label="About you"><textarea className={`${input} min-h-32 resize-y`} name="biography" required maxLength={2000} placeholder="Share your background, approach, and the kind of progress you help people make." defaultValue={profile?.biography}/></Field><div className="space-y-4"><Field label="Languages"><input className={input} name="languages" maxLength={300} placeholder="e.g. English, Luganda, Swahili" defaultValue={profile?.languages.join(', ')}/></Field><Field label="Other professional fields (optional)"><input className={input} name="industries" maxLength={500} placeholder="e.g. public health, climate, finance" defaultValue={profile?.industries.join(', ')}/></Field><Field label="Phone number for calls (optional)"><input className={input} name="phoneNumber" type="tel" autoComplete="tel" maxLength={40} placeholder="Include country code, e.g. +256…" defaultValue={profile?.phoneNumber}/></Field><Field label="WhatsApp username (optional)"><input className={input} name="whatsappUsername" maxLength={80} placeholder="Your WhatsApp username or wa.me link" defaultValue={profile?.whatsappUsername}/><span className="mt-1 block text-[11px] text-slate-500">A phone number remains available for direct calling. A username is displayed as provided.</span></Field></div></section>
        <section><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Social profile links</h3><p className="mb-3 mt-1 text-xs text-slate-600 dark:text-slate-400">Add a profile URL or username. Only links you fill in appear on your profile.</p><div className="grid gap-3 sm:grid-cols-2">{socialOptions.map(({ key, label }) => <label key={key} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 dark:border-slate-700"><BrandSocialMark platform={key}/><span className="sr-only">{label} profile URL or username</span><input className="w-full min-w-0 bg-transparent py-3 text-sm outline-none dark:text-white" name={`social.${key}`} type="text" maxLength={300} autoComplete="off" placeholder={`${label} URL or username`} defaultValue={profile?.socialLinks?.[key]}/></label>)}</div></section>
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600 dark:bg-slate-900 dark:text-slate-300">Publishing makes the fields you add visible to signed-in GoLearn members. Your account role and private mentorship workspaces do not change.</p>
      </div>
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-7"><button type="button" className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900" onClick={onClose}>Not now</button><button className={button} disabled={uploadCount > 0}>{uploadCount > 0 && <Loader2 className="animate-spin" size={16}/>}Publish mentor profile</button></div>
    </form>
  </div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block space-y-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">{label}{children}</label>; }
function Workspace({ title, icon, children, onAdd }: { title: string; icon: React.ReactNode; children: React.ReactNode; onAdd: () => void }) { return <section className={panel}><header className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-semibold">{icon}{title}</h2><button aria-label={`Add ${title}`} onClick={onAdd} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><Plus size={16}/></button></header>{children || <p className="text-sm text-slate-600 dark:text-slate-300">Nothing here yet.</p>}</section>; }
function Empty({ title, message }: { title: string; message: string }) { return <div className={`${panel} text-center`}><Users className="mx-auto mb-2 text-slate-500"/><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{message}</p></div>; }

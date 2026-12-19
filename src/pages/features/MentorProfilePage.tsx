import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bell, BellRing, BookOpen, BriefcaseBusiness, CalendarDays, Check, CircleAlert, GraduationCap, Handshake, Loader2, MapPin, MessageCircle, Phone, PlayCircle, Users, Video, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { getMentorProfile, listMyMentorFollows, listMentorships, listRequests, setMentorNotifications, toggleMentorFollow } from '@/services/mentoryService';
import { getOrCreateChat } from '@/services/chatService';
import type { MentorFollow, MentorProfile, MentorRequest } from '@/types/mentory';
import MentorshipRequestDialog from '@/pages/features/MentorshipRequestDialog';

const socialNames: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', snapchat: 'Snapchat', linkedin: 'LinkedIn', reddit: 'Reddit', x: 'X', whatsapp: 'WhatsApp', website: 'Website' };
const socialHref = (platform: string, value: string) => {
  const input = value.trim();
  if (!input) return '';
  if (/^https:\/\//i.test(input)) return input;
  if (/^http:\/\//i.test(input)) return input.replace(/^http:/i, 'https:');
  const handle = input.replace(/^@/, '').replace(/^\//, '');
  if (platform === 'whatsapp') return /^\+?[\d\s()-]+$/.test(input) ? `https://wa.me/${input.replace(/\D/g, '')}` : `https://wa.me/${handle}`;
  const bases: Record<string, string> = { instagram: `https://instagram.com/${handle}`, facebook: `https://facebook.com/${handle}`, tiktok: `https://tiktok.com/@${handle}`, youtube: `https://youtube.com/@${handle}`, snapchat: `https://snapchat.com/add/${handle}`, linkedin: `https://linkedin.com/in/${handle}`, reddit: `https://reddit.com/user/${handle}`, x: `https://x.com/${handle}` };
  return bases[platform] || '';
};
const pill = 'rounded-full border border-white/90 bg-white/75 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200';

export default function MentorProfilePage() {
  const { mentorId = '' } = useParams<{ mentorId: string }>();
  const navigate = useNavigate();
  const { currentUser, userData, userRole } = useAuth();
  const [profile, setProfile] = useState<MentorProfile | null>(null);
  const [follow, setFollow] = useState<MentorFollow | null>(null);
  const [ownRequest, setOwnRequest] = useState<MentorRequest | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyChecked, setNotifyChecked] = useState(false);
  const uid = currentUser?.uid || '';
  const ownProfile = uid === mentorId;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setOwnRequest(null);
    Promise.all([getMentorProfile(mentorId), uid ? listMyMentorFollows(uid) : Promise.resolve([])])
      .then(([mentor, follows]) => {
        if (!active) return;
        setProfile(mentor);
        const ownFollow = (follows as MentorFollow[]).find(item => item.mentorId === mentorId) || null;
        setFollow(ownFollow);
        setNotifyChecked(Boolean(ownFollow?.notificationsEnabled));
        if (uid) void listRequests(uid).then(requests => {
          if (active) setOwnRequest(requests.find(item => item.menteeId === uid && item.mentorId === mentorId) || null);
        }).catch(error => console.warn('Could not load this learner’s request status:', error));
      })
      .catch(() => { if (active) toast.error('Could not load this mentor profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mentorId, uid]);

  const runFollow = async () => {
    if (!uid || !profile || ownProfile || busy) return;
    setBusy(true);
    try {
      const nowFollowing = await toggleMentorFollow(uid, mentorId);
      const nextCount = Math.max(0, Number(profile.followerCount || 0) + (nowFollowing ? 1 : -1));
      setProfile({ ...profile, followerCount: nextCount });
      setFollow(nowFollowing ? { id: `${uid}__${mentorId}`, followerId: uid, mentorId, notificationsEnabled: false } : null);
      setNotifyChecked(false);
      toast.success(nowFollowing ? 'You are following this mentor.' : 'You unfollowed this mentor.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not update follow status.'); }
    finally { setBusy(false); }
  };

  const saveNotifications = async () => {
    if (!uid || !profile || ownProfile || busy) return;
    setBusy(true);
    try {
      await setMentorNotifications(uid, mentorId, notifyChecked);
      const follows = await listMyMentorFollows(uid);
      const ownFollow = follows.find(item => item.mentorId === mentorId) || null;
      setFollow(ownFollow);
      const countDelta = !follow && ownFollow ? 1 : follow && !ownFollow ? -1 : 0;
      if (countDelta) setProfile({ ...profile, followerCount: Math.max(0, Number(profile.followerCount || 0) + countDelta) });
      setNotifyOpen(false);
      toast.success(notifyChecked ? 'Mentor updates are enabled.' : 'Mentor updates are turned off.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not update notifications.'); }
    finally { setBusy(false); }
  };

  const openAcceptedMentorship = async () => {
    if (!uid || !ownRequest || busy) return;
    setBusy(true);
    try {
      const relationship = (await listMentorships(uid)).find(item => item.requestId === ownRequest.id);
      if (!relationship) throw new Error('The mentorship workspace is not available yet. Please try again shortly.');
      navigate(`/mentory/${relationship.id}`);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not open the mentorship workspace.'); }
    finally { setBusy(false); }
  };

  const messageMentor = async () => {
    if (!uid || !profile || ownProfile || busy) return;
    setBusy(true);
    try {
      const chatId = await getOrCreateChat(uid, mentorId,
        { fullName: userData?.fullName || currentUser?.displayName || 'GoLearn member', role: userRole || 'student', username: userData?.username || '' },
        { fullName: profile.displayName, role: profile.role });
      navigate(`/chat/${chatId}`);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not open the chat.'); }
    finally { setBusy(false); }
  };

  if (loading) return <div className="grid min-h-[55vh] place-items-center"><Loader2 className="animate-spin text-emerald-700" aria-label="Loading mentor profile"/></div>;
  if (!profile) return <main className="mx-auto max-w-3xl p-6"><section className="rounded-3xl border bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900"><CircleAlert className="mx-auto mb-3 text-rose-500"/><h1 className="text-xl font-bold">Mentor profile unavailable</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">This profile may be unpublished or no longer exist.</p><button onClick={() => navigate('/mentory')} className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">Back to Mentory</button></section></main>;

  const socialEntries = Object.entries(profile.socialLinks || {}).filter(([, value]) => Boolean(value?.trim()));
  const topics = profile.expertise || [];
  const formats = profile.formats || [];
  return <main className="mentor-profile-shell mx-auto max-w-6xl px-4 py-5 pb-24 md:px-8 md:py-8">
    <button onClick={() => navigate('/mentory')} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"><ArrowLeft size={17}/> Discover mentors</button>
    <section className="mentor-profile-card overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_28px_80px_rgba(58,74,91,.12)] dark:border-slate-800 dark:bg-slate-900">
      <div className="mentor-profile-backdrop relative h-36 overflow-hidden sm:h-52"><div className="absolute inset-0 bg-gradient-to-r from-[#e8f0fb] via-[#edf5ef] to-[#f5eafa] dark:from-[#243044] dark:via-[#24352f] dark:to-[#322840]"/><div className="absolute -right-12 -top-32 h-72 w-72 rounded-full bg-[#d8c8f6]/60 blur-2xl"/><div className="absolute -left-10 bottom-[-110px] h-64 w-64 rounded-full bg-[#ccebd6]/70 blur-2xl"/><div className="absolute bottom-5 left-5 rounded-full bg-white/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-slate-600 backdrop-blur dark:bg-slate-900/50 dark:text-slate-200">Mentor profile</div></div>
      <div className="px-5 pb-6 sm:px-9 sm:pb-9">
        <div className="-mt-12 flex flex-wrap items-end justify-between gap-4 sm:-mt-16">
          <div className="flex min-w-0 items-end gap-4"><div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[1.8rem] border-[5px] border-white bg-[#e5efe8] text-3xl font-bold text-slate-700 shadow-lg dark:border-slate-900 dark:bg-slate-800 dark:text-slate-100 sm:h-32 sm:w-32">{profile.profileImageUrl ? <img src={profile.profileImageUrl} alt={`${profile.displayName} portrait`} className="h-full w-full object-cover"/> : profile.displayName.slice(0, 1).toUpperCase()}</div><div className="min-w-0 pb-1"><p className="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-emerald-800 dark:text-emerald-300">{formats.includes('online') && formats.includes('in_person') ? 'Online · In person' : formats.includes('in_person') ? 'In-person mentoring' : 'Online mentoring'}</p><h1 className="truncate text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-3xl">{profile.displayName}</h1></div></div>
        <div className="flex flex-wrap gap-2">{ownProfile ? <button onClick={() => navigate('/mentory')} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white">Edit profile</button> : <><button onClick={() => void runFollow()} disabled={busy} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm transition disabled:opacity-50 ${follow ? 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white' : 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900'}`}><Users size={16}/>{follow ? 'Following' : 'Follow'}</button><button onClick={() => ownRequest?.status === 'accepted' ? void openAcceptedMentorship() : ownRequest?.status === 'pending' ? navigate('/mentory') : setRequestOpen(true)} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-emerald-800 bg-white px-4 py-2.5 text-sm font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-600 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"><Handshake size={16}/>{ownRequest?.status === 'pending' ? 'Request pending' : ownRequest?.status === 'accepted' ? 'Open mentorship workspace' : 'Request mentorship'}</button><button onClick={() => { setNotifyChecked(Boolean(follow?.notificationsEnabled)); setNotifyOpen(true); }} title="Mentor update notifications" aria-label="Manage mentor update notifications" className={`grid h-11 w-11 place-items-center rounded-xl border shadow-sm transition ${follow?.notificationsEnabled ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}><BellRing size={18}/></button><button onClick={() => void messageMentor()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#7057c8] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#5e46b4] disabled:opacity-50"><MessageCircle size={16}/>Message</button></>}</div>
        </div>
        <p className="mt-6 max-w-3xl text-lg font-bold leading-snug text-slate-800 dark:text-slate-100 sm:text-xl">{profile.headline}</p>
        {profile.location && <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300"><MapPin size={15}/>{profile.location}{profile.region ? `, ${profile.region}` : ''}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Users size={18}/>} value={Number(profile.followerCount || 0).toLocaleString()} label="Followers" tone="mint"/>
          <Stat icon={<BookOpen size={18}/>} value={Number(profile.lessonsMade || 0).toLocaleString()} label="Lessons made" tone="lavender"/>
          <Stat icon={<Video size={18}/>} value={Number(profile.videosPosted || 0).toLocaleString()} label="Videos posted" tone="peach"/>
          <Stat icon={<BriefcaseBusiness size={18}/>} value={`${profile.experienceYears}`} label="Years' experience" tone="blue"/>
        </div>
      </div>
    </section>

    <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_.7fr]">
      <div className="space-y-5">
        <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900 sm:p-7"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-emerald-800 dark:text-emerald-300">About</p><h2 className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">A little about me</h2><p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-600 dark:text-slate-300">{profile.biography}</p></section>
        <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900 sm:p-7"><div className="flex items-center gap-2"><GraduationCap size={19} className="text-[#7057c8]"/><h2 className="text-xl font-extrabold text-slate-950 dark:text-white">Mentoring focus</h2></div><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Topics and skills I can help you build.</p><div className="mt-4 flex flex-wrap gap-2">{topics.length ? topics.map(topic => <span className={pill} key={topic}>{topic}</span>) : <span className="text-sm text-slate-500">Focus areas will be added soon.</span>}</div></section>
        {profile.mentoringMethods?.length ? <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900 sm:p-7"><h2 className="text-xl font-extrabold text-slate-950 dark:text-white">Ways we can work together</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{profile.mentoringMethods.map((method, index) => <div key={method} className="flex items-center gap-3 rounded-2xl bg-[#f6f8f5] p-3.5 dark:bg-slate-800"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#7057c8] shadow-sm dark:bg-slate-900">{index === 0 ? <Video size={17}/> : index === 1 ? <CalendarDays size={17}/> : index === 2 ? <Users size={17}/> : index === 3 ? <PlayCircle size={17}/> : <BookOpen size={17}/>}</span><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{method}</span></div>)}</div></section> : null}
      </div>
      <aside className="space-y-5">
        <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-extrabold text-slate-950 dark:text-white">Who I support</h2><div className="mt-4 flex flex-wrap gap-2">{profile.targetAudience?.length ? profile.targetAudience.map(item => <span className={pill} key={item}>{item}</span>) : <span className="text-sm text-slate-500">Open to learners at every stage.</span>}</div></section>
        {profile.phoneNumber && <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-extrabold text-slate-950 dark:text-white">Get in touch</h2><a className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800" href={`tel:${profile.phoneNumber.replace(/[^+\d]/g, '')}`}><Phone size={16}/>Call mentor</a></section>}
        {(socialEntries.length > 0 || profile.additionalLinks?.length) && <section className="rounded-3xl border border-white/80 bg-white p-6 shadow-[0_15px_40px_rgba(58,74,91,.07)] dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-extrabold text-slate-950 dark:text-white">Find me online</h2><div className="mt-4 flex flex-col gap-2">{socialEntries.map(([platform, raw]) => { const value = raw || ''; const href = socialHref(platform, value); return href ? <a key={platform} target="_blank" rel="noreferrer" href={href} className="flex items-center justify-between rounded-xl bg-[#f6f8f5] px-3.5 py-3 text-sm font-semibold text-slate-700 hover:bg-[#eef3ee] dark:bg-slate-800 dark:text-slate-200"><span>{socialNames[platform] || platform}</span><span className="max-w-[60%] truncate text-xs font-normal text-slate-500">{value}</span></a> : <p key={platform} className="text-xs text-slate-500">{socialNames[platform] || platform}: {value}</p>; })}{profile.whatsappUsername && !profile.socialLinks?.whatsapp && <a href={socialHref('whatsapp', profile.whatsappUsername)} target="_blank" rel="noreferrer" className="rounded-xl bg-[#f6f8f5] px-3.5 py-3 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">WhatsApp · {profile.whatsappUsername}</a>}{profile.additionalLinks?.map(link => <a key={`${link.label}:${link.url}`} target="_blank" rel="noreferrer" href={link.url} className="flex items-center justify-between rounded-xl bg-[#f6f8f5] px-3.5 py-3 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"><span>{link.label}</span><span className="max-w-[60%] truncate text-xs font-normal text-slate-500">{link.url}</span></a>)}</div></section>}
      </aside>
    </div>
    {requestOpen && profile && <MentorshipRequestDialog open={requestOpen} profile={profile} uid={uid} menteeName={userData?.fullName || currentUser?.displayName || 'GoLearn member'} menteeRole={userRole || userData?.role || 'student'} onClose={() => setRequestOpen(false)} onSubmitted={input => setOwnRequest({ id: `${uid}__${mentorId}`, menteeId: uid, menteeName: userData?.fullName || currentUser?.displayName || 'GoLearn member', menteeRole: userRole || userData?.role || 'student', mentorId, mentorName: profile.displayName, mentorshipType: 'individual', ...input, status: 'pending' })}/>}
    {notifyOpen && <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget) setNotifyOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="mentor-notifications-title" className="w-full max-w-md rounded-3xl border border-white/70 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"><div className="flex items-start justify-between gap-4"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Bell size={22}/></div><button onClick={() => setNotifyOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close notifications dialog"><X size={18}/></button></div><h2 id="mentor-notifications-title" className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">Exclusive mentor updates</h2><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Get notified when {profile.displayName} shares new lessons, videos, or mentoring opportunities. You can change this any time.</p><button onClick={() => setNotifyChecked(value => !value)} aria-pressed={notifyChecked} className="mt-5 flex w-full items-center justify-between rounded-2xl border border-slate-200 p-4 text-left dark:border-slate-700"><span><strong className="block text-sm">Mentor channel updates</strong><small className="mt-1 block text-xs text-slate-500">{notifyChecked ? 'Notifications are on' : 'Notifications are off'}</small></span><span className={`grid h-6 w-6 place-items-center rounded-full border ${notifyChecked ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 dark:border-slate-600'}`}>{notifyChecked && <Check size={15}/>}</span></button><div className="mt-5 flex gap-3"><button onClick={() => setNotifyOpen(false)} className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Not now</button><button disabled={busy} onClick={() => void saveNotifications()} className="flex-1 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white dark:bg-white dark:text-slate-900">{busy ? 'Saving…' : 'Save preference'}</button></div></section></div>}
  </main>;
}

function Stat({ icon, value, label, tone }: { icon: React.ReactNode; value: string; label: string; tone: 'mint' | 'lavender' | 'peach' | 'blue' }) {
  const color = { mint: 'bg-[#edf6ee] text-[#397657]', lavender: 'bg-[#f1edfb] text-[#7157bd]', peach: 'bg-[#fff1e7] text-[#bd7047]', blue: 'bg-[#eaf1fa] text-[#4d709d]' }[tone];
  return <div className="rounded-2xl border border-slate-100 bg-[#fcfcfa] p-3.5 dark:border-slate-800 dark:bg-slate-950"><div className={`grid h-8 w-8 place-items-center rounded-xl ${color}`}>{icon}</div><strong className="mt-3 block text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">{value}</strong><span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</span></div>;
}

import { useNavigate } from 'react-router-dom';
import { Bot, HeartHandshake, MessageSquare, UserRound, Users, Bell } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { SEO } from '@/components/SEO';

const links = [
  { title: 'Liv Teams', description: 'Collaborate in team workspaces, meetings, and shared resources.', path: '/features/liv-teams', icon: Users },
  { title: 'LivFund', description: 'Explore and manage funding campaigns and contributions.', path: '/features/liv-fund', icon: HeartHandshake },
  { title: 'Hanna AI', description: 'Get help with planning, writing, and everyday work.', path: '/features/hanna-ai', icon: Bot },
  { title: 'Chat', description: 'Continue your conversations and keep your history.', path: '/chat', icon: MessageSquare },
  { title: 'Updates', description: 'Read the latest updates shared with your account.', path: '/updates', icon: Bell },
  { title: 'Profile', description: 'View and maintain your existing account profile.', path: '/profile', icon: UserRound },
];

export default function UnifiedDashboard() {
  const navigate = useNavigate();
  const { userData } = useAuth();
  const firstName = userData?.fullName?.trim().split(/\s+/)[0] || 'there';
  return <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-10 sm:px-8">
    <SEO title="GoLearn | Your account" description="Your unified GoLearn account workspace." noIndex />
    <header className="mb-8">
      <img src="/golearn-wordmark.png" alt="GoLearn" width="156" height="60" className="dashboard-wordmark mb-3 h-auto w-[156px] object-contain object-left" />
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Welcome, {firstName}</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">One account for your profile, conversations, teams, funding, and Hanna AI.</p>
    </header>
    <section aria-label="Your workspace" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {links.map(({ title, description, path, icon: Icon }) => <button key={path} onClick={() => navigate(path)} className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
        <span className="mb-4 inline-flex rounded-xl bg-emerald-50 p-3 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon className="h-5 w-5" /></span>
        <span className="block font-semibold text-slate-900 dark:text-white">{title}</span>
        <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</span>
      </button>)}
    </section>
  </main>;
}

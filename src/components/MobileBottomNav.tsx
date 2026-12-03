import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, MessageSquare, MoreHorizontal, Bell, Settings, X, Users, HeartHandshake, UserRound, LogOut, Moon, Sun, Sparkles, GraduationCap } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import { toast } from 'sonner';
import { useUnreadChatsCount } from '@/hooks/useUnreadChats';
import { useUnreadNotificationsCount } from '@/hooks/useUnreadNotifications';

type NavItem = { name: string; path: string; icon: React.ElementType; primary?: boolean; onClick?: () => void };
type Role = 'student' | 'teacher' | 'parent' | 'school_admin' | 'platform_admin';

const roleNavigation = (_role: Role, openMore: () => void): { main: NavItem[]; secondary: NavItem[] } => {
  const main: NavItem[] = [
    { name: 'Home', path: '/dashboard', icon: Home },
    { name: 'Teams', path: '/features/liv-teams', icon: Users },
    { name: 'Chat', path: '/chat', icon: MessageSquare, primary: true },
    { name: 'More', path: '#more', icon: MoreHorizontal, onClick: openMore },
  ];
  // Keep the More sheet focused on platform tools; it intentionally has no Students page entry.
  const secondary: NavItem[] = [
    { name: 'LivFund', path: '/features/liv-fund', icon: HeartHandshake },
    { name: 'Updates', path: '/updates', icon: Bell },
    { name: 'Hanna AI', path: '/features/hanna-ai', icon: Sparkles },
    { name: 'Mentory', path: '/mentory', icon: GraduationCap },
    { name: 'Profile', path: '/profile', icon: UserRound },
    { name: 'Settings', path: '/settings', icon: Settings },
  ];
  return { main, secondary };
};

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { userRole, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const unreadChats = useUnreadChatsCount();
  const unreadNotifications = useUnreadNotificationsCount();
  const role = (userRole || 'student') as Role;
  const [showMore, setShowMore] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigation = useMemo(() => roleNavigation(role, () => setShowMore(true)), [role]);
  const badgeFor = (path: string) => path === '/chat' ? unreadChats : path === '/updates' ? unreadNotifications : 0;

  const isActive = (path: string) => path !== '#more' && (location.pathname === path || location.pathname.startsWith(`${path}/`));
  const go = (path: string) => { setShowMore(false); navigate(path); };
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try { await logout(); toast.success('You are signed out'); navigate('/login'); }
    catch { toast.error('Could not sign out'); }
    finally { setIsLoggingOut(false); setShowLogoutConfirm(false); }
  };

  return <>
    <nav className="md:hidden fixed bottom-3 left-3 right-3 z-40 rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-[0_12px_35px_rgba(15,23,42,.16)] px-2 py-2" aria-label={`${role} mobile navigation`}>
      <div className="flex items-center justify-between gap-1">
        {navigation.main.map(item => {
          const Icon = item.icon;
          const active = isActive(item.path);
          const badge = badgeFor(item.path);
          return <button key={item.name} onClick={() => item.onClick ? item.onClick() : navigate(item.path)} aria-label={item.name === 'Chat' ? 'Chat, open conversations' : item.name} className={`relative ${item.primary ? 'flex min-w-[76px] flex-col items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 py-2 text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-95' : `flex min-w-[54px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${active ? 'bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}`}>
            <Icon className="h-5 w-5" />
            <span className={item.name === 'Chat' ? 'whitespace-nowrap text-[11px] font-bold' : 'max-w-[72px] truncate'}>{item.name}</span>
            {badge > 0 && <span role="status" aria-label={`${badge} unread ${item.name === 'Chat' ? 'messages' : 'updates'}`} className="absolute right-1 top-0.5 z-10 grid min-h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white shadow-sm ring-2 ring-white dark:ring-slate-900">{badge > 99 ? '99+' : badge}</span>}
          </button>;
        })}
      </div>
    </nav>

    {showMore && <div className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-sm" onClick={() => setShowMore(false)}>
      <div className="w-full rounded-t-[28px] border-t border-slate-200 bg-[#f7f7fb] p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900" onClick={event => event.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between border-b border-slate-200/80 pb-4 dark:border-slate-800"><div><span className="text-[10px] uppercase tracking-[.16em] text-slate-400">{role.replace('_', ' ')} space</span><h3 className="text-xl font-semibold tracking-tight">More tools</h3></div><button onClick={() => setShowMore(false)} className="rounded-full bg-white p-2 text-slate-500 dark:bg-slate-800" aria-label="Close menu"><X className="h-5 w-5" /></button></div>
        <div className="grid grid-cols-3 gap-2 py-2">{navigation.secondary.map(item => {
          const Icon = item.icon;
          const badge = badgeFor(item.path);
          return <button key={item.name} onClick={() => go(item.path)} aria-label={`${item.name}${badge > 0 ? `, ${badge} unread updates` : ''}`} className="relative flex flex-col items-center gap-2 rounded-2xl bg-white p-3 text-slate-700 transition-all dark:bg-slate-800 dark:text-slate-200">
            {badge > 0 && <span role="status" aria-label={`${badge} unread updates`} className="absolute right-2 top-2 z-10 grid min-h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[10px] font-extrabold leading-none text-white shadow-sm ring-2 ring-white dark:ring-slate-800">{badge > 99 ? '99+' : badge}</span>}
            <span className="rounded-xl bg-slate-100 p-2 dark:bg-slate-700"><Icon className="h-5 w-5" /></span>
            <span className="text-center text-[11px] font-medium">{item.name}</span>
          </button>;
        })}</div>
        <button onClick={toggleTheme} aria-pressed={theme === 'dark'} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"><span className="rounded-lg bg-slate-100 p-1.5 dark:bg-slate-700">{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <button onClick={() => { setShowMore(false); setShowLogoutConfirm(true); }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"><LogOut className="h-4 w-4" /> Log out</button>
      </div>
    </div>}
    <LogoutConfirmDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm} onConfirm={handleLogout} isLoading={isLoggingOut} />
  </>;
};

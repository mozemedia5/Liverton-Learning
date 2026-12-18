import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, MessageSquare, MoreHorizontal, Bell, Settings, X, HeartHandshake, UserRound, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import AskHannaIcon from '@/components/AskHannaIcon';
import { MentoryNavIcon, TeamsNavIcon } from '@/components/NavigationBrandIcons';
import { toast } from 'sonner';
import { useUnreadChatsCount } from '@/hooks/useUnreadChats';
import { useUnreadNotificationsCount } from '@/hooks/useUnreadNotifications';

type NavItem = { name: string; path: string; icon: React.ElementType; onClick?: () => void };
type Role = 'student' | 'teacher' | 'parent' | 'school_admin' | 'platform_admin';

const roleNavigation = (_role: Role, openMore: () => void): { main: NavItem[]; secondary: NavItem[] } => ({
  main: [
    { name: 'Home', path: '/dashboard', icon: Home },
    { name: 'Teams', path: '/features/liv-teams', icon: TeamsNavIcon },
    { name: 'Chat', path: '/chat', icon: MessageSquare },
    { name: 'More', path: '#more', icon: MoreHorizontal, onClick: openMore },
  ],
  // Keep More focused on platform tools; it intentionally has no Students page entry.
  secondary: [
    { name: 'LivFund', path: '/features/liv-fund', icon: HeartHandshake },
    { name: 'Updates', path: '/updates', icon: Bell },
    { name: 'Hanna AI', path: '/features/hanna-ai', icon: AskHannaIcon },
    { name: 'Mentory', path: '/mentory', icon: MentoryNavIcon },
    { name: 'Profile', path: '/profile', icon: UserRound },
    { name: 'Settings', path: '/settings', icon: Settings },
  ],
});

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
      <div className="flex items-center justify-around gap-1">
        {navigation.main.map(item => {
          const Icon = item.icon;
          const active = item.path === '#more' ? showMore || navigation.secondary.some(link => isActive(link.path)) : isActive(item.path);
          const badge = badgeFor(item.path);
          return <button key={item.name} type="button" onClick={() => item.onClick ? item.onClick() : navigate(item.path)} aria-label={item.name === 'Chat' ? 'Chat, open conversations' : item.name} aria-current={active && item.path !== '#more' ? 'page' : undefined} aria-expanded={item.path === '#more' ? showMore : undefined} className={`relative grid h-12 w-14 place-items-center rounded-full bg-transparent text-slate-500 transition-[color,transform] duration-200 ease-out hover:scale-105 hover:bg-transparent hover:text-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95 motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:active:transform-none dark:text-slate-400 dark:hover:text-emerald-300 ${active ? 'scale-105 text-emerald-700 dark:text-emerald-300' : ''}`}>
            <Icon className="h-[27px] w-[27px]" strokeWidth={active ? 3 : 2.7} aria-hidden="true" />
            {active && <span aria-hidden="true" className="absolute bottom-1 h-[3px] w-5 rounded-full bg-emerald-700 dark:bg-emerald-300" />}
            {badge > 0 && <span role="status" aria-label={`${badge} unread ${item.name === 'Chat' ? 'messages' : 'updates'}`} className="absolute right-2 top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white shadow-sm ring-2 ring-white dark:ring-slate-900">{badge > 99 ? '99+' : badge}</span>}
          </button>;
        })}
      </div>
    </nav>

    {showMore && <div className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-sm" onClick={() => setShowMore(false)}>
      <div className="w-full rounded-t-[28px] border-t border-slate-200 bg-[#f7f7fb] p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900" onClick={event => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-200/80 pb-4 dark:border-slate-800"><h3 className="text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">More</h3><button onClick={() => setShowMore(false)} className="rounded-full bg-transparent p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Close menu"><X className="h-5 w-5" strokeWidth={2.7} /></button></div>
        <div className="grid grid-cols-3 gap-2 py-2">{navigation.secondary.map(item => {
          const Icon = item.icon;
          const badge = badgeFor(item.path);
          const active = isActive(item.path);
          return <button key={item.name} onClick={() => go(item.path)} aria-current={active ? 'page' : undefined} aria-label={`${item.name}${badge > 0 ? `, ${badge} unread updates` : ''}`} className={`relative flex min-h-[86px] flex-col items-center justify-center gap-2 rounded-2xl bg-white px-2 py-3 text-slate-700 transition-colors hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 ${active ? 'text-emerald-800 ring-1 ring-emerald-700/20 dark:text-emerald-300' : ''}`}>
            {badge > 0 && <span role="status" aria-label={`${badge} unread updates`} className="absolute right-2 top-2 z-10 grid min-h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[10px] font-extrabold leading-none text-white shadow-sm ring-2 ring-white dark:ring-slate-800">{badge > 99 ? '99+' : badge}</span>}
            <Icon className="h-6 w-6" strokeWidth={2.7} aria-hidden="true" />
            <span className="text-center text-xs font-bold tracking-tight">{item.name}</span>
          </button>;
        })}</div>
        <button onClick={toggleTheme} aria-pressed={theme === 'dark'} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"><span className="grid h-7 w-7 place-items-center">{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <button onClick={() => { setShowMore(false); setShowLogoutConfirm(true); }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold dark:border-slate-700 dark:bg-slate-800"><LogOut className="h-4 w-4" /> Log out</button>
      </div>
    </div>}
    <LogoutConfirmDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm} onConfirm={handleLogout} isLoading={isLoggingOut} />
  </>;
};

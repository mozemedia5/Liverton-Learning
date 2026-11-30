import { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  BarChart3, ChevronLeft, ChevronRight, HeartHandshake, Home, LogOut, GraduationCap,
  MessageCircle, Moon, Settings, ShieldCheck, Sparkles, Sun, Users,
  UserRound,
} from 'lucide-react';
import type { UserRole } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { toast } from 'sonner';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import { useUnreadChatsCount } from '@/hooks/useUnreadChats';
import { useUnreadNotificationsCount } from '@/hooks/useUnreadNotifications';

interface DesktopNavbarProps {
  userRole: UserRole | null;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

type NavItem = { label: string; path: string; icon: React.ElementType; badge?: string };

const homeFor = (role: UserRole | null) => {
  if (role === 'teacher') return '/dashboard';
  if (role === 'parent') return '/dashboard';
  if (role === 'school_admin') return '/dashboard';
  if (role === 'platform_admin') return '/admin/dashboard';
  return '/dashboard';
};

const roleCopy = (role: UserRole | null) => {
  if (role === 'teacher') return { title: 'Educator studio', mark: 'E', subtitle: 'Build learning that travels' };
  if (role === 'parent') return { title: 'Parent space', mark: 'P', subtitle: 'A clearer view of progress' };
  if (role === 'school_admin') return { title: 'Organization hub', mark: 'O', subtitle: 'Move your community forward' };
  if (role === 'platform_admin') return { title: 'Platform control', mark: 'A', subtitle: 'Keep Liverton healthy' };
  return { title: 'Student space', mark: 'S', subtitle: 'Learn in your own rhythm' };
};

export function DesktopNavbar({ userRole, isCollapsed, setIsCollapsed }: DesktopNavbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const unreadChats = useUnreadChatsCount();
  const unreadNotifications = useUnreadNotificationsCount();
  const copy = roleCopy(userRole);

  const sections = useMemo(() => {
    const home: NavItem = { label: 'Overview', path: homeFor(userRole), icon: Home };
    const primary: NavItem[] = [home, { label: 'Liv Teams', path: '/features/liv-teams', icon: Users }, { label: 'Mentory', path: '/mentory', icon: GraduationCap }];
    const tools: NavItem[] = [
      { label: 'LivFund', path: '/features/liv-fund', icon: HeartHandshake },
      { label: 'Chat', path: '/chat', icon: MessageCircle, badge: unreadChats > 0 ? String(unreadChats) : undefined },
      { label: 'Hanna AI', path: '/features/hanna-ai', icon: Sparkles },
      { label: 'Updates', path: '/updates', icon: MessageCircle, badge: unreadNotifications > 0 ? String(unreadNotifications) : undefined },
      { label: 'Profile', path: '/profile', icon: UserRound },
    ];
    if (userRole === 'platform_admin') {
      primary.push({ label: 'Users', path: '/admin/users', icon: Users });
      tools.push({ label: 'Admin analytics', path: '/admin/analytics', icon: BarChart3 });
    }
    return { primary, tools };
  }, [userRole, unreadChats, unreadNotifications]);
  const isActive = (path: string) => location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));
  const go = (item: NavItem) => navigate(item.path);
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success('You are signed out');
      navigate('/login');
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <button key={item.path} onClick={() => go(item)} className={`liv-nav-item ${isActive(item.path) ? 'is-active' : ''} ${isCollapsed ? 'is-collapsed' : ''}`} title={isCollapsed ? item.label : undefined}>
        <Icon size={19} strokeWidth={isActive(item.path) ? 2.3 : 1.8} />
        {!isCollapsed && <span>{item.label}</span>}
        {!isCollapsed && item.badge && <span className="liv-nav-badge">{item.badge}</span>}
      </button>
    );
  };

  return (
    <aside className={`liv-sidebar ${isCollapsed ? 'is-collapsed' : ''}`}>
      <div className="liv-sidebar-brand">
        <button className="liv-brand-mark" onClick={() => navigate(homeFor(userRole))} aria-label="Liverton home"><img src="/liverton-mark.jpg" alt="Liverton" /></button>
        {!isCollapsed && <div><strong>Liverton</strong><span>Learning platform</span></div>}
        <button className="liv-collapse" onClick={() => setIsCollapsed(!isCollapsed)} aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}>
          {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <div className={`liv-workspace ${isCollapsed ? 'is-collapsed' : ''}`}>
        <div className="liv-workspace-avatar">{copy.mark}</div>
        {!isCollapsed && <div><span>Workspace</span><strong>{copy.title}</strong><small>{copy.subtitle}</small></div>}
      </div>

      <div className="liv-sidebar-scroll">
        <p className="liv-nav-label">Main menu</p>
        {sections.primary.map(renderItem)}
        <p className="liv-nav-label">Workspace</p>
        {sections.tools.map(renderItem)}
        <p className="liv-nav-label">Account</p>
        {renderItem({ label: 'Settings', path: '/settings', icon: Settings })}
        {renderItem({ label: 'Profile', path: '/profile', icon: ShieldCheck })}
      </div>

      <div className={`liv-sidebar-footer ${isCollapsed ? 'is-collapsed' : ''}`}>
        <button
          className="liv-theme-toggle"
          onClick={toggleTheme}
          aria-pressed={theme === 'dark'}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          {!isCollapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
        </button>
        <button className="liv-user-card" onClick={() => navigate('/profile')} title={isCollapsed ? 'Open profile' : undefined}>
          <div className="liv-avatar">{copy.mark}</div>
          {!isCollapsed && <div><strong>{copy.title.replace(' space', '').replace(' studio', '')}</strong><span>{userRole === 'teacher' ? 'Educator account' : 'Liverton member'}</span></div>}
        </button>
        <button className="liv-logout" onClick={() => setShowLogoutConfirm(true)} title="Log out"><LogOut size={17} />{!isCollapsed && <span>Log out</span>}</button>
      </div>
      <LogoutConfirmDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm} onConfirm={handleLogout} isLoading={isLoggingOut} />
    </aside>
  );
}

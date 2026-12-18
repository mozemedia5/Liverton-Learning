import { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import type { ElementType } from 'react';
import {
  Bell, BarChart3, HeartHandshake, Home, LogOut, MessageCircle,
  MoreHorizontal, Moon, Settings, Sun, Users, UserRound, X,
} from 'lucide-react';
import type { UserRole } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { toast } from 'sonner';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import { useUnreadChatsCount } from '@/hooks/useUnreadChats';
import { useUnreadNotificationsCount } from '@/hooks/useUnreadNotifications';
import AskHannaIcon from '@/components/AskHannaIcon';
import { MentoryNavIcon, TeamsNavIcon } from '@/components/NavigationBrandIcons';

interface DesktopNavbarProps {
  userRole: UserRole | null;
}

type NavItem = { label: string; path: string; icon: ElementType; badge?: string };

const homeFor = (role: UserRole | null) => role === 'platform_admin' ? '/admin/dashboard' : '/dashboard';

const roleMark = (role: UserRole | null) => {
  if (role === 'teacher') return 'E';
  if (role === 'parent') return 'P';
  if (role === 'school_admin') return 'O';
  if (role === 'platform_admin') return 'A';
  return 'S';
};

export function DesktopNavbar({ userRole }: DesktopNavbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [showMore, setShowMore] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const unreadChats = useUnreadChatsCount();
  const unreadNotifications = useUnreadNotificationsCount();
  const mark = roleMark(userRole);

  const primaryItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { label: 'Home', path: homeFor(userRole), icon: Home },
      { label: 'Teams', path: '/features/liv-teams', icon: TeamsNavIcon },
      { label: 'Mentory', path: '/mentory', icon: MentoryNavIcon },
      { label: 'Chat', path: '/chat', icon: MessageCircle, badge: unreadChats > 0 ? String(unreadChats) : undefined },
    ];
    if (userRole === 'platform_admin') items.push({ label: 'Users', path: '/admin/users', icon: Users });
    return items;
  }, [userRole, unreadChats]);

  const moreItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { label: 'LivFund', path: '/features/liv-fund', icon: HeartHandshake },
      { label: 'Hanna AI', path: '/features/hanna-ai', icon: AskHannaIcon },
      { label: 'Updates', path: '/updates', icon: Bell, badge: unreadNotifications > 0 ? String(unreadNotifications) : undefined },
      { label: 'Settings', path: '/settings', icon: Settings },
    ];
    if (userRole === 'platform_admin') items.push({ label: 'Admin analytics', path: '/admin/analytics', icon: BarChart3 });
    return items;
  }, [userRole, unreadNotifications]);

  const isActive = (path: string) => location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));
  const isMoreActive = moreItems.some(item => isActive(item.path));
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
    const unreadLabel = item.badge ? `, ${item.badge} unread ${item.label === 'Chat' ? 'messages' : 'updates'}` : '';
    return (
      <button
        key={item.path}
        type="button"
        onClick={() => { setShowMore(false); navigate(item.path); }}
        className={`liv-nav-item liv-nav-icon-only ${isActive(item.path) ? 'is-active' : ''}`}
        aria-label={`${item.label}${unreadLabel}`}
        aria-current={isActive(item.path) ? 'page' : undefined}
        title={item.label}
      >
        <Icon size={23} strokeWidth={2.6} aria-hidden="true" />
        <span className="sr-only">{item.label}</span>
        {item.badge && <span className="liv-nav-badge" aria-hidden="true">{Number(item.badge) > 99 ? '99+' : item.badge}</span>}
      </button>
    );
  };

  return (
    <aside className="liv-sidebar liv-icon-rail">
      <div className="liv-sidebar-brand liv-icon-rail-brand">
        <button type="button" className="liv-brand-mark" onClick={() => navigate(homeFor(userRole))} aria-label="Liverton home" title="Liverton home">
          <img src="/golearn-icon.png" alt="" />
        </button>
      </div>

      <nav className="liv-sidebar-scroll liv-icon-rail-nav" aria-label="Primary navigation">
        {primaryItems.map(renderItem)}
      </nav>

      <div className="liv-sidebar-footer liv-icon-rail-footer">
        <div className="liv-more-anchor">
          <button
            type="button"
            className={`liv-nav-item liv-nav-icon-only ${showMore || isMoreActive ? 'is-active' : ''}`}
            onClick={() => setShowMore(value => !value)}
            aria-label="More tools"
            title="More tools"
            aria-expanded={showMore}
            aria-controls="liv-desktop-more"
          >
            <MoreHorizontal size={24} strokeWidth={2.8} aria-hidden="true" />
            <span className="sr-only">More tools</span>
          </button>
          {showMore && <section id="liv-desktop-more" className="liv-more-panel" aria-label="More navigation">
            <div className="liv-more-heading"><strong>More</strong><button type="button" onClick={() => setShowMore(false)} aria-label="Close more tools" title="Close"><X size={17} strokeWidth={2.5}/></button></div>
            <nav className="liv-more-items" aria-label="More destinations">{moreItems.map(item => {
              const Icon = item.icon;
              return <button key={item.path} type="button" onClick={() => { setShowMore(false); navigate(item.path); }} aria-current={isActive(item.path) ? 'page' : undefined}>
                <Icon size={19} strokeWidth={2.5} aria-hidden="true"/><span>{item.label}</span>
                {item.badge && <small aria-label={`${item.badge} unread updates`}>{Number(item.badge) > 99 ? '99+' : item.badge}</small>}
              </button>;
            })}
            <button type="button" onClick={() => { setShowMore(false); navigate('/profile'); }} aria-current={isActive('/profile') ? 'page' : undefined}><UserRound size={19} strokeWidth={2.5} aria-hidden="true"/><span>Profile</span></button>
            </nav>
          </section>}
        </div>

        <button type="button" className="liv-nav-item liv-nav-icon-only liv-rail-action" onClick={toggleTheme} aria-pressed={theme === 'dark'} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          {theme === 'dark' ? <Sun size={21} strokeWidth={2.6} aria-hidden="true" /> : <Moon size={21} strokeWidth={2.6} aria-hidden="true" />}
        </button>
        <button type="button" className="liv-nav-item liv-nav-icon-only liv-user-card" onClick={() => navigate('/profile')} aria-label="Profile" title="Profile">
          <span className="liv-avatar" aria-hidden="true">{mark}</span>
        </button>
        <button type="button" className="liv-nav-item liv-nav-icon-only liv-logout" onClick={() => setShowLogoutConfirm(true)} aria-label="Log out" title="Log out">
          <LogOut size={20} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </div>
      <LogoutConfirmDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm} onConfirm={handleLogout} isLoading={isLoggingOut} />
    </aside>
  );
}

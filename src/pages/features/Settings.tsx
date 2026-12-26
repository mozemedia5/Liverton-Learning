import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ArrowLeft, FileText, LogOut, ShieldCheck, User } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import { toast } from 'sonner';

export default function Settings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { logout } = useAuth();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success('You are signed out');
      navigate('/login');
    } catch {
      toast.error('Could not sign out');
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground transition-colors duration-300">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <nav aria-label="Settings navigation" className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4 sm:px-6">
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => navigate(-1)} aria-label="Go back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-base font-semibold tracking-tight">Settings</h1>
        </nav>
      </header>

      <div className="mx-auto max-w-3xl px-4 pb-20 pt-7 sm:px-6 sm:pt-9">
        <p className="mb-7 max-w-xl text-sm leading-6 text-muted-foreground">
          Adjust how Liverton looks and manage your account and privacy information.
        </p>

        <section aria-labelledby="appearance-heading" className="border-b border-border py-5 first:pt-0">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <h2 id="appearance-heading" className="text-[15px] font-semibold leading-5">Appearance</h2>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">Use a darker workspace theme.</p>
            </div>
            <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} aria-label="Dark mode" />
          </div>
        </section>

        <section aria-labelledby="privacy-heading" className="border-b border-border py-5">
          <h2 id="privacy-heading" className="text-[15px] font-semibold leading-5">Legal and privacy</h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">Review the documents that explain your rights and use of Liverton.</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" className="h-9 rounded-lg px-3" onClick={() => navigate('/privacy-policy')}>
              <ShieldCheck className="mr-2 h-4 w-4" /> Privacy policy
            </Button>
            <Button variant="outline" size="sm" className="h-9 rounded-lg px-3" onClick={() => navigate('/terms')}>
              <FileText className="mr-2 h-4 w-4" /> Terms of service
            </Button>
          </div>
        </section>

        <section aria-labelledby="account-heading" className="py-5">
          <h2 id="account-heading" className="text-[15px] font-semibold leading-5">Account</h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">Manage your profile or sign out of Liverton.</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" className="h-9 rounded-lg px-3" onClick={() => navigate('/profile')}>
              <User className="mr-2 h-4 w-4" /> Edit profile
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-lg border-red-200 px-3 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
              onClick={() => setShowLogoutConfirm(true)}
            >
              <LogOut className="mr-2 h-4 w-4" /> Log out
            </Button>
          </div>
        </section>
      </div>

      <LogoutConfirmDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm} onConfirm={handleLogout} isLoading={isLoggingOut} />
    </main>
  );
}

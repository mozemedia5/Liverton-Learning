import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AskHannaIcon from '@/components/AskHannaIcon';

/** A small launcher for the single, integrated Hanna experience. */
export function HannaButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const openHanna = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      navigate('/features/hanna-ai', {
        state: detail?.prompt ? { hannaPrompt: detail.prompt } : undefined,
      });
    };
    window.addEventListener('open-hanna', openHanna);
    return () => window.removeEventListener('open-hanna', openHanna);
  }, [navigate]);

  if (location.pathname === '/features/hanna-ai') return null;

  return (
    <button
      type="button"
      onClick={() => navigate('/features/hanna-ai')}
      title="Open Hanna AI"
      aria-label="Open Hanna AI"
      className="fixed bottom-24 right-5 z-40 flex items-center gap-2 rounded-full border border-emerald-500/30 bg-black p-1.5 pr-4 text-xs font-bold text-white shadow-[0_12px_32px_rgba(16,185,129,0.3)] transition-all duration-300 hover:scale-105 hover:bg-zinc-900 hover:shadow-[0_16px_40px_rgba(16,185,129,0.35)] active:scale-95 lg:bottom-6"
    >
      <AskHannaIcon size={36} showText={false} className="rounded-full shadow-md" />
      <span className="whitespace-nowrap font-bold tracking-wide text-emerald-300">Hanna</span>
    </button>
  );
}

export default HannaButton;

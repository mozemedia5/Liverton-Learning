import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProfileDialog } from '../src/pages/features/Mentory';
import type { MentorProfile } from '../src/types/mentory';
import '../src/index.css';

function MentoryWizardFixture() {
  const [result, setResult] = useState<MentorProfile | null>(null);
  const [open, setOpen] = useState(true);

  return <>
    {open && <ProfileDialog profile={null} userId="e2e-user" initialView={new URLSearchParams(window.location.search).has('intro') ? 'intro' : 'form'} onClose={() => setOpen(false)} onSubmit={async profile => { setResult(profile); }} />}
    {result && <output data-testid="submitted-profile">{JSON.stringify(result)}</output>}
    {!open && !result && <p>Wizard closed</p>}
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><MentoryWizardFixture /></StrictMode>);

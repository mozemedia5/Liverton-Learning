import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProfileDialog } from '../src/pages/features/Mentory';
import type { MentorProfile } from '../src/types/mentory';
import '../src/index.css';

const takenUsername = new URLSearchParams(window.location.search).get('taken');

function MentoryWizardFixture() {
  const [result, setResult] = useState<MentorProfile | null>(null);
  const [open, setOpen] = useState(true);

  return <>
    {open && <ProfileDialog profile={null} userId="e2e-user" initialView="form" onClose={() => setOpen(false)} onSubmit={async profile => {
      if (profile.username === takenUsername) throw new Error('That mentor username is not available. Please choose another one.');
      setResult(profile);
    }} />}
    {result && <output data-testid="submitted-profile">{JSON.stringify(result)}</output>}
    {!open && !result && <p>Wizard closed</p>}
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><MentoryWizardFixture /></StrictMode>);

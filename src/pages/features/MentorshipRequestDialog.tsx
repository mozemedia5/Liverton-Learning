import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { sendRequest } from '@/services/mentoryService';
import type { MentorProfile, MentorRequest } from '@/types/mentory';
import type { UserRole } from '@/types';
import { validateRequest } from '@/lib/mentoryDomain';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const fieldClass = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white';

type Props = {
  open: boolean;
  profile: MentorProfile;
  uid: string;
  menteeName: string;
  menteeRole: UserRole;
  onClose: () => void;
  onSubmitted: (input: Pick<MentorRequest, 'objectives' | 'expectations' | 'preferredFormat' | 'relevantBackground' | 'message'>) => void;
};

export default function MentorshipRequestDialog({ open, profile, uid, menteeName, menteeRole, onClose, onSubmitted }: Props) {
  const supportedFormats: MentorRequest['preferredFormat'][] = profile.formats?.length ? profile.formats : ['online'];
  const [preferredFormat, setPreferredFormat] = useState<MentorRequest['preferredFormat']>(supportedFormats.length > 1 ? 'either' : supportedFormats[0] || 'online');
  const [objectives, setObjectives] = useState('');
  const [expectations, setExpectations] = useState('');
  const [relevantBackground, setRelevantBackground] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const input = { objectives, expectations, preferredFormat, relevantBackground, message };
    const validationError = validateRequest(input);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    try {
      await sendRequest(uid, menteeName, menteeRole, profile, input);
      toast.success(`Your request was sent to ${profile.displayName}.`);
      onSubmitted(input);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not send the mentorship request.');
    } finally {
      setSaving(false);
    }
  };

  return <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto rounded-2xl p-0">
      <form onSubmit={event => void submit(event)}>
        <DialogHeader className="border-b border-slate-100 px-5 py-5 text-left dark:border-slate-800 sm:px-6">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-800 dark:text-emerald-300">Mentorship request</p>
          <DialogTitle className="mt-1 text-xl font-bold">Start a conversation with {profile.displayName}</DialogTitle>
          <DialogDescription className="text-sm leading-6">Share what you want to work on and how you’d like to meet. The mentor can review your request before accepting.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 py-5 sm:px-6">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">Your goal <span className="text-rose-600">*</span>
            <textarea required minLength={10} maxLength={1200} rows={3} value={objectives} onChange={event => setObjectives(event.target.value)} className={`${fieldClass} mt-1.5 resize-y`} placeholder="What would you like to achieve together?" aria-describedby="mentory-objectives-help" />
            <span id="mentory-objectives-help" className="mt-1 block text-xs font-normal text-slate-500">Be specific; at least 10 characters. {objectives.length}/1,200</span>
          </label>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">How would you like to meet?
            <select value={preferredFormat} onChange={event => setPreferredFormat(event.target.value as MentorRequest['preferredFormat'])} className={`${fieldClass} mt-1.5`}>
              {supportedFormats.includes('online') && <option value="online">Online</option>}
              {supportedFormats.includes('in_person') && <option value="in_person">In person</option>}
              {supportedFormats.length > 1 && <option value="either">Either works</option>}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">What do you hope to get from mentoring?
            <textarea maxLength={1200} rows={2} value={expectations} onChange={event => setExpectations(event.target.value)} className={`${fieldClass} mt-1.5 resize-y`} placeholder="For example: feedback, a learning plan, or accountability." />
          </label>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">Relevant background
            <textarea maxLength={1200} rows={2} value={relevantBackground} onChange={event => setRelevantBackground(event.target.value)} className={`${fieldClass} mt-1.5 resize-y`} placeholder="Share any experience or context that may help." />
          </label>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">A note to {profile.displayName}
            <textarea maxLength={1000} rows={2} value={message} onChange={event => setMessage(event.target.value)} className={`${fieldClass} mt-1.5 resize-y`} placeholder="Introduce yourself or add anything else." />
          </label>
        </div>
        <DialogFooter className="border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-6">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
          <button type="submit" disabled={saving || objectives.trim().length < 10} className="min-h-11 rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-700">{saving ? 'Sending…' : 'Send request'}</button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

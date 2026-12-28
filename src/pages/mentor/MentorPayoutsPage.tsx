import { useMemo, useState } from 'react';
import { CircleDollarSign, Loader2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime, formatMoney } from '@/lib/mentorEarningsDomain';
import { requestMentorWithdrawal } from '@/services/mentorEarningsService';
import {
  AnalyticsEmpty,
  AnalyticsLoading,
  MentorAnalyticsShell,
  useMentorAnalyticsData,
} from './MentorAnalyticsData';

const METHODS = ['Bank transfer', 'Mobile money', 'Flutterwave'] as const;
const MIN_WITHDRAWAL = 1000;

function statusLabel(status: string): string {
  if (status === 'paid') return 'Paid out';
  if (status === 'rejected') return 'Rejected';
  return 'Processing';
}

export default function MentorPayoutsPage() {
  const data = useMentorAnalyticsData();
  const { currency } = data;

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('Bank transfer');
  const [destination, setDestination] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedAmount = useMemo(() => {
    const n = Number(String(amount).replace(/,/g, '').trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amount]);

  const canWithdraw = data.available >= MIN_WITHDRAWAL;
  const amountTooBig = parsedAmount > 0 && parsedAmount > data.available;
  const amountTooSmall = parsedAmount > 0 && parsedAmount < MIN_WITHDRAWAL;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (parsedAmount <= 0) {
      setFormError('Enter the amount you would like to withdraw.');
      return;
    }
    if (parsedAmount < MIN_WITHDRAWAL) {
      setFormError(`The minimum withdrawal is ${formatMoney(MIN_WITHDRAWAL, currency)}.`);
      return;
    }
    if (parsedAmount > data.available) {
      setFormError(`That is more than your available balance of ${formatMoney(data.available, currency)}.`);
      return;
    }
    if (destination.trim().length < 5) {
      setFormError('Add the account or mobile money number we should pay you on.');
      return;
    }
    setBusy(true);
    try {
      const result = await requestMentorWithdrawal({
        amount: parsedAmount,
        currency,
        method,
        destination: destination.trim(),
        note: note.trim() || undefined,
      });
      toast.success(`Withdrawal requested: ${formatMoney(result.amount, result.currency)} is now processing.`);
      setAmount('');
      setDestination('');
      setNote('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not request that withdrawal. Please try again.';
      setFormError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:text-slate-100';

  return (
    <MentorAnalyticsShell
      title="Payouts & withdrawals"
      subtitle="How much your lessons and videos have earned, how much has already been paid into your account, and how much you can withdraw now."
    >
      {data.loading ? (
        <AnalyticsLoading label="Loading your payout account…" />
      ) : data.loadFailed ? (
        <AnalyticsEmpty title="We couldn’t load your payout account" body="Check your connection and reopen this page." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total earned <CircleDollarSign className="h-4 w-4" />
              </span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(data.totalEarned, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                Live {formatMoney(data.summary.earnedFromLive, currency)} · Videos {formatMoney(data.summary.earnedFromVideos, currency)}
                {data.summary.earnedFromCourses > 0 ? ` · Modules ${formatMoney(data.summary.earnedFromCourses, currency)}` : ''}
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Paid to your account <Wallet className="h-4 w-4" />
              </span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(data.paidOut, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {data.payoutRequests.filter((r) => r.status === 'paid').length} completed payout{data.payoutRequests.filter((r) => r.status === 'paid').length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Withdrawal processing</span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(data.pending, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">Reserved from your balance</span>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Available to withdraw</span>
              <strong className="mt-2 block text-lg leading-tight text-slate-900 dark:text-white">
                {formatMoney(data.available, currency)}
              </strong>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {canWithdraw ? 'You can request a withdrawal below' : `Withdrawals start at ${formatMoney(MIN_WITHDRAWAL, currency)}`}
              </span>
            </div>
          </div>

          <section className="mt-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Request a withdrawal</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              The amount is reserved from your available balance right away and paid out by the Liverton team. Its progress will show in your payout history below.
            </p>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="withdraw-amount" className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Amount ({currency})
                </label>
                <input
                  id="withdraw-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={data.available > 0 ? `Up to ${data.available.toLocaleString()}` : '0'}
                  className={inputClass}
                />
                {amountTooBig && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    That is more than your available balance of {formatMoney(data.available, currency)}.
                  </p>
                )}
                {amountTooSmall && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    The minimum withdrawal is {formatMoney(MIN_WITHDRAWAL, currency)}.
                  </p>
                )}
                {data.available > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.floor(data.available)))}
                    className="mt-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
                  >
                    Withdraw full available balance
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="withdraw-method" className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Payout method
                </label>
                <select
                  id="withdraw-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}
                  className={inputClass}
                >
                  {METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="withdraw-destination" className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Account or mobile money number
                </label>
                <input
                  id="withdraw-destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. 0700 000 000 or your bank account number"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  We pay this destination directly. Double-check it before submitting.
                </p>
              </div>

              <div>
                <label htmlFor="withdraw-note" className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Note <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="withdraw-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Anything the payouts team should know"
                  className={inputClass}
                />
              </div>

              {formError && (
                <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || !canWithdraw}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                {busy ? 'Requesting…' : 'Request withdrawal'}
              </button>
              {!canWithdraw && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  You need at least {formatMoney(MIN_WITHDRAWAL, currency)} available before you can withdraw. Earnings appear here as soon as a learner payment completes.
                </p>
              )}
            </form>
          </section>

          <h2 className="mb-3 mt-8 text-base font-semibold text-slate-900 dark:text-white">Payout history</h2>
          {data.payoutRequests.length === 0 ? (
            <AnalyticsEmpty
              title="No withdrawals yet"
              body="When you request a withdrawal, it will appear here — processing first, then paid once the money reaches your account."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <ul>
                {data.payoutRequests.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-slate-800">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{formatMoney(r.amount, r.currency)}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {r.method} · {r.destination}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Requested {formatDateTime(r.createdAt)}
                        {r.paidAt ? ` · Paid ${formatDateTime(r.paidAt)}` : ''}
                      </span>
                      {r.adminNote && (
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{r.adminNote}</span>
                      )}
                    </span>
                    <span
                      className={
                        r.status === 'paid'
                          ? 'shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : r.status === 'rejected'
                            ? 'shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-950/40 dark:text-red-300'
                            : 'shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      }
                    >
                      {statusLabel(r.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </MentorAnalyticsShell>
  );
}

import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { getAdminFirestore, json, parseBody, requireIdentity, safeString } from '../server.js';

/**
 * Mentor payout ledger.
 *
 * When a learner payment completes (Flutterwave verification), the amount
 * the mentor earned is credited to `mentorPayouts/{mentorId}` so the mentor
 * dashboard can show exactly how much was earned, how much has been paid
 * out, and how much is available to withdraw. Withdrawals are requested
 * through this module, which re-checks the balance server-side in a
 * transaction before reserving the amount — the client can never withdraw
 * more than has actually been earned.
 */

const MIN_WITHDRAWAL = 1000;

type Db = Firestore;

interface CreditInput {
  mentorId: string;
  mentorName?: string;
  amount: number;
  currency: string;
  paymentId: string;
  lessonId?: string;
  courseId?: string;
  kind?: 'live' | 'video' | 'course';
  itemTitle?: string;
  buyerName?: string;
}

function payoutRef(db: Db, mentorId: string) {
  return db.collection('mentorPayouts').doc(mentorId);
}

/**
 * Credit a completed payment to the mentor's payout account. Idempotent:
 * the ledger entry id is derived from the payment id, so re-verifying the
 * same payment never double-credits. Must be called inside the same
 * transaction that marks the payment completed (or with a transaction
 * writer compatible with this one).
 */
export async function creditMentorEarning(
  writer: Transaction,
  db: Db,
  input: CreditInput,
): Promise<void> {
  const amount = Number(input.amount);
  const mentorId = safeString(input.mentorId, 160);
  if (!mentorId || !Number.isFinite(amount) || amount <= 0 || !input.paymentId) return;

  const currency = safeString(input.currency || 'UGX', 12).toUpperCase() || 'UGX';
  // Flat ledger collection keyed by payment id: idempotent and easy to audit.
  const ledgerRef = db.collection('mentorPayoutLedger').doc(input.paymentId);
  const ledgerSnap = await writer.get(ledgerRef);
  if (ledgerSnap.exists) return;

  const ref = payoutRef(db, mentorId);
  const snap = await writer.get(ref);
  const current = snap.exists ? snap.data() || {} : {};
  const totalEarned = Number(current.totalEarned || 0) + amount;
  const totalPaidOut = Number(current.totalPaidOut || 0);
  const pendingWithdrawals = Number(current.pendingWithdrawals || 0);
  const earnedFromLive = Number(current.earnedFromLive || 0) + (input.kind === 'live' ? amount : 0);
  const earnedFromVideos = Number(current.earnedFromVideos || 0) + (input.kind === 'video' ? amount : 0);
  const earnedFromCourses = Number(current.earnedFromCourses || 0) + (input.kind === 'course' ? amount : 0);

  writer.set(ref, {
    mentorId,
    mentorName: safeString(input.mentorName || current.mentorName || '', 160),
    currency,
    totalEarned,
    totalPaidOut,
    pendingWithdrawals,
    availableBalance: Math.max(0, totalEarned - totalPaidOut - pendingWithdrawals),
    earnedFromLive,
    earnedFromVideos,
    earnedFromCourses,
    updatedAt: new Date(),
    createdAt: snap.exists ? current.createdAt || new Date() : new Date(),
  }, { merge: true });

  writer.set(ledgerRef, {
    paymentId: input.paymentId,
    mentorId,
    amount,
    currency,
    kind: input.kind || 'live',
    lessonId: input.lessonId || '',
    courseId: input.courseId || '',
    itemTitle: safeString(input.itemTitle || '', 200),
    buyerName: safeString(input.buyerName || '', 160),
    createdAt: new Date(),
  });
}

/**
 * POST /api/mentor-payouts/withdraw
 * Body: { amount, currency, method, destination, note? }
 * Reserves the amount from the mentor's available balance and creates a
 * pending payout request for the platform team to pay out.
 */
export async function handleMentorWithdrawal(req: VercelRequest, res: VercelResponse) {
  try {
    const identity = await requireIdentity(req);
    const body = parseBody(req);
    const amount = Number(body.amount);
    const currency = safeString(body.currency || 'UGX', 12).toUpperCase() || 'UGX';
    const method = safeString(body.method, 60) || 'Bank transfer';
    const destination = safeString(body.destination, 200);
    const note = safeString(body.note, 500);

    if (!Number.isFinite(amount) || amount <= 0) {
      return json(res, 400, { error: 'Enter the amount you would like to withdraw.' });
    }
    if (amount < MIN_WITHDRAWAL) {
      return json(res, 400, { error: `The minimum withdrawal is ${MIN_WITHDRAWAL.toLocaleString()} ${currency}.` });
    }
    if (!destination.trim()) {
      return json(res, 400, { error: 'Add the account or mobile money number we should pay you on.' });
    }
    if (destination.trim().length < 5) {
      return json(res, 400, { error: 'That payout destination looks too short. Please check it and try again.' });
    }

    const db = getAdminFirestore();
    const requestId = `payout_${randomUUID()}`;
    let availableBalance = 0;

    await db.runTransaction(async (writer) => {
      const ref = payoutRef(db, identity.uid);
      const snap = await writer.get(ref);
      const data = snap.exists ? snap.data() || {} : {};
      const totalEarned = Number(data.totalEarned || 0);
      const totalPaidOut = Number(data.totalPaidOut || 0);
      const pendingWithdrawals = Number(data.pendingWithdrawals || 0);
      const accountCurrency = safeString(data.currency || currency, 12).toUpperCase() || currency;
      availableBalance = Math.max(0, totalEarned - totalPaidOut - pendingWithdrawals);

      if (accountCurrency !== currency) {
        throw Object.assign(new Error('CURRENCY_MISMATCH'), { statusCode: 400 });
      }
      if (amount > availableBalance) {
        throw Object.assign(new Error('INSUFFICIENT_BALANCE'), { statusCode: 400 });
      }

      writer.set(db.collection('payoutRequests').doc(requestId), {
        id: requestId,
        mentorId: identity.uid,
        mentorName: safeString(identity.name || data.mentorName || '', 160),
        mentorEmail: safeString(identity.email || '', 200),
        amount,
        currency,
        method,
        destination: destination.trim(),
        note,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      writer.set(ref, {
        mentorId: identity.uid,
        currency,
        totalEarned,
        totalPaidOut,
        pendingWithdrawals: pendingWithdrawals + amount,
        availableBalance: availableBalance - amount,
        updatedAt: new Date(),
        createdAt: snap.exists ? data.createdAt || new Date() : new Date(),
      }, { merge: true });
      availableBalance -= amount;
    });

    return json(res, 200, {
      requestId,
      amount,
      currency,
      availableBalance,
      status: 'pending',
      message: 'Withdrawal requested. Liverton will process your payout and update its status here.',
    });
  } catch (error) {
    const code = (error as { statusCode?: number }).statusCode;
    const message = error instanceof Error ? error.message : 'unknown';
    if (message === 'AUTH_REQUIRED' || message.includes('auth/')) return json(res, 401, { error: 'Authentication required.' });
    if (message === 'INSUFFICIENT_BALANCE') return json(res, 400, { error: 'That amount is more than your available balance. Check your earnings and try again.' });
    if (message === 'CURRENCY_MISMATCH') return json(res, 400, { error: 'Withdraw in the currency your earnings were paid in.' });
    if (message.startsWith('SERVER_CONFIG_MISSING')) return json(res, 503, { error: 'Server configuration is incomplete.' });
    if (code === 400) return json(res, 400, { error: 'That withdrawal could not be processed. Please try again.' });
    console.error('Mentor withdrawal error', message);
    return json(res, 500, { error: 'Could not request that withdrawal. Please try again.' });
  }
}

/**
 * GET /api/mentor-payouts/account
 * Returns the signed-in mentor's payout account and their payout requests.
 */
export async function handleMentorPayoutAccount(req: VercelRequest, res: VercelResponse) {
  try {
    const identity = await requireIdentity(req);
    const db = getAdminFirestore();
    const snap = await payoutRef(db, identity.uid).get();
    const data = snap.exists ? snap.data() || {} : {};
    const requestsSnap = await db.collection('payoutRequests').where('mentorId', '==', identity.uid).limit(100).get();
    const payoutRequests = requestsSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          amount: Number(r.amount || 0),
          currency: String(r.currency || 'UGX'),
          method: String(r.method || ''),
          destination: String(r.destination || ''),
          status: String(r.status || 'pending'),
          createdAt: r.createdAt?.toDate?.()?.toISOString() || null,
          paidAt: r.paidAt?.toDate?.()?.toISOString() || null,
        };
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const totalEarned = Number(data.totalEarned || 0);
    const totalPaidOut = Number(data.totalPaidOut || 0);
    const pendingWithdrawals = Number(data.pendingWithdrawals || 0);
    return json(res, 200, {
      mentorId: identity.uid,
      currency: String(data.currency || 'UGX').toUpperCase(),
      totalEarned,
      totalPaidOut,
      pendingWithdrawals,
      availableBalance: Math.max(0, totalEarned - totalPaidOut - pendingWithdrawals),
      earnedFromLive: Number(data.earnedFromLive || 0),
      earnedFromVideos: Number(data.earnedFromVideos || 0),
      earnedFromCourses: Number(data.earnedFromCourses || 0),
      payoutRequests,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown';
    if (message === 'AUTH_REQUIRED' || message.includes('auth/')) return json(res, 401, { error: 'Authentication required.' });
    if (message.startsWith('SERVER_CONFIG_MISSING')) return json(res, 503, { error: 'Server configuration is incomplete.' });
    console.error('Mentor payout account error', message);
    return json(res, 500, { error: 'Could not load your payout account.' });
  }
}

export { FieldValue };

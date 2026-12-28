import { auth, db } from '@/lib/firebase';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getTeacherLessons, type ZoomLesson } from '@/lib/zoomService';
import { toDate, type MentorEarningPayment } from '@/lib/mentorEarningsDomain';

const API_BASE_URL = (import.meta.env.VITE_VERCEL_API_BASE_URL || '').replace(/\/$/, '');

async function authHeaders() {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to continue.');
  return { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' };
}

async function parseError(response: Response) {
  const body = (await response.json().catch(() => ({}))) as { error?: unknown };
  return new Error(typeof body.error === 'string' ? body.error : 'The request could not be completed.');
}

/* ------------------------------------------------------------------ types */

export type PayoutRequestStatus = 'pending' | 'paid' | 'rejected';

export interface PayoutRequest {
  id: string;
  mentorId: string;
  amount: number;
  currency: string;
  method: string;
  destination: string;
  note?: string;
  status: PayoutRequestStatus;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  paidAt?: Date | null;
  adminNote?: string;
}

export interface MentorPayoutAccount {
  mentorId: string;
  currency: string;
  totalEarned: number;
  /** Amount already paid out to the mentor (completed payout requests). */
  totalPaidOut: number;
  /** Amount reserved by pending withdrawal requests. */
  pendingWithdrawals: number;
  /** Earned minus paid out minus pending — what can be withdrawn now. */
  availableBalance: number;
  payoutRequests: PayoutRequest[];
}

/** Shape returned by the server after a withdrawal is requested. */
export interface WithdrawalResult {
  requestId: string;
  amount: number;
  currency: string;
  availableBalance: number;
  status: PayoutRequestStatus;
}

/* ------------------------------------------------------- live lesson data */

/**
 * The mentor's own lessons (live lessons and posted video lessons) from the
 * `zoomLessons` collection, where `teacherId` is the mentor's uid.
 */
export function subscribeToMentorLessons(
  mentorId: string,
  callback: (lessons: ZoomLesson[]) => void,
  onError?: () => void,
): Unsubscribe {
  const lessonsQuery = query(collection(db, 'zoomLessons'), where('teacherId', '==', mentorId));
  return onSnapshot(
    lessonsQuery,
    (snapshot) => {
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as ZoomLesson));
    },
    () => onError?.(),
  );
}

/**
 * Registrations for the mentor's lessons. Firestore rules let the lesson
 * teacher read enrolments for their own lessons, so we query per lesson
 * (bounded by the mentor's own lesson list) and merge the results.
 */
export async function fetchRegistrationsForLessons(
  lessonIds: string[],
): Promise<Array<Record<string, unknown> & { id: string }>> {
  if (!lessonIds.length) return [];
  const results = await Promise.all(
    lessonIds.map(async (lessonId) => {
      try {
        const snap = await new Promise<import('firebase/firestore').QuerySnapshot>(
          (resolve, reject) => {
            const unsub = onSnapshot(
              query(collection(db, 'studentEnrollments'), where('lessonId', '==', lessonId)),
              (s) => { unsub(); resolve(s); },
              (err) => { unsub(); reject(err); },
            );
          },
        );
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string });
      } catch {
        return [];
      }
    }),
  );
  return results.flat();
}

/**
 * Live subscription to registrations for the given lessons. Re-subscribes
 * whenever the lesson set changes (ids are the stable key).
 */
export function subscribeToRegistrations(
  lessonIds: string[],
  callback: (enrollments: Array<Record<string, unknown> & { id: string }>) => void,
): Unsubscribe {
  if (!lessonIds.length) {
    callback([]);
    return () => undefined;
  }
  const perLesson = new Map<string, Array<Record<string, unknown> & { id: string }>>();
  const unsubscribes: Unsubscribe[] = [];
  let emitQueued = false;
  const emit = () => {
    if (emitQueued) return;
    emitQueued = true;
    queueMicrotask(() => {
      emitQueued = false;
      callback([...perLesson.values()].flat());
    });
  };
  for (const lessonId of lessonIds) {
    unsubscribes.push(
      onSnapshot(
        query(collection(db, 'studentEnrollments'), where('lessonId', '==', lessonId)),
        (snap) => {
          perLesson.set(lessonId, snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string }));
          emit();
        },
        () => { perLesson.set(lessonId, []); emit(); },
      ),
    );
  }
  return () => unsubscribes.forEach((u) => u());
}

/* ------------------------------------------------------------ payments */

function mapPayment(id: string, data: Record<string, unknown>): MentorEarningPayment {
  return {
    id,
    lessonId: typeof data.lessonId === 'string' ? data.lessonId : undefined,
    courseId: typeof data.courseId === 'string' ? data.courseId : typeof data.moduleId === 'string' ? data.moduleId : undefined,
    itemTitle: String(data.item || 'Liverton purchase'),
    buyerName: String(data.buyerName || data.userName || 'Liverton learner'),
    amount: Number(data.amount || 0),
    currency: String(data.currency || 'UGX').toUpperCase(),
    status: String(data.status || 'pending'),
    date: toDate(data.verifiedAt) || toDate(data.createdAt),
  };
}

/**
 * Completed (and pending) payments for this mentor's lessons and modules.
 * Payments carry `teacherId`/`mentorId` once credited by the server; older
 * payments are matched by lessonId/courseId on the client.
 */
export function subscribeToMentorPayments(
  mentorId: string,
  lessonIds: string[],
  courseIds: string[],
  callback: (payments: MentorEarningPayment[]) => void,
): Unsubscribe {
  const byId = new Map<string, MentorEarningPayment>();
  const unsubscribes: Unsubscribe[] = [];
  let emitQueued = false;
  const emit = () => {
    if (emitQueued) return;
    emitQueued = true;
    queueMicrotask(() => {
      emitQueued = false;
      callback([...byId.values()].sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0)));
    });
  };

  const watch = (q: import('firebase/firestore').Query) => {
    unsubscribes.push(
      onSnapshot(q, (snap) => {
        snap.docs.forEach((d) => byId.set(d.id, mapPayment(d.id, d.data() as Record<string, unknown>)));
        emit();
      }, () => undefined),
    );
  };

  watch(query(collection(db, 'payments'), where('teacherId', '==', mentorId), where('status', '==', 'completed')));
  watch(query(collection(db, 'payments'), where('mentorId', '==', mentorId), where('status', '==', 'completed')));
  for (const lessonId of lessonIds.slice(0, 30)) {
    watch(query(collection(db, 'payments'), where('lessonId', '==', lessonId), where('status', '==', 'completed')));
  }
  for (const courseId of courseIds.slice(0, 10)) {
    watch(query(collection(db, 'payments'), where('courseId', '==', courseId), where('status', '==', 'completed')));
  }
  return () => unsubscribes.forEach((u) => u());
}

/* -------------------------------------------------------------- payouts */

function mapPayoutRequest(id: string, data: Record<string, unknown>): PayoutRequest {
  return {
    id,
    mentorId: String(data.mentorId || data.teacherId || ''),
    amount: Number(data.amount || 0),
    currency: String(data.currency || 'UGX').toUpperCase(),
    method: String(data.method || 'Bank transfer'),
    destination: String(data.destination || ''),
    note: typeof data.note === 'string' ? data.note : undefined,
    status: (['pending', 'paid', 'rejected'].includes(String(data.status)) ? String(data.status) : 'pending') as PayoutRequestStatus,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    paidAt: toDate(data.paidAt),
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
  };
}

export function subscribeToPayoutRequests(
  mentorId: string,
  callback: (requests: PayoutRequest[]) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'payoutRequests'), where('mentorId', '==', mentorId)),
    (snap) => {
      const requests = snap.docs
        .map((d) => mapPayoutRequest(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      callback(requests);
    },
    () => callback([]),
  );
}

/**
 * The mentor's payout account document (maintained server-side as payments
 * complete). Falls back to zeroes when the mentor has not earned yet —
 * never to invented balances.
 */
export function subscribeToPayoutAccount(
  mentorId: string,
  callback: (account: MentorPayoutAccount | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'mentorPayouts', mentorId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const requests: PayoutRequest[] = [];
      callback({
        mentorId,
        currency: String(data.currency || 'UGX').toUpperCase(),
        totalEarned: Number(data.totalEarned || 0),
        totalPaidOut: Number(data.totalPaidOut || 0),
        pendingWithdrawals: Number(data.pendingWithdrawals || 0),
        availableBalance: Number(data.availableBalance || 0),
        payoutRequests: requests,
      });
    },
    () => callback(null),
  );
}

export async function fetchPayoutAccount(mentorId: string): Promise<MentorPayoutAccount | null> {
  const snap = await getDoc(doc(db, 'mentorPayouts', mentorId));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  return {
    mentorId,
    currency: String(data.currency || 'UGX').toUpperCase(),
    totalEarned: Number(data.totalEarned || 0),
    totalPaidOut: Number(data.totalPaidOut || 0),
    pendingWithdrawals: Number(data.pendingWithdrawals || 0),
    availableBalance: Number(data.availableBalance || 0),
    payoutRequests: [],
  };
}

/** Ask the server to reserve a withdrawal from the mentor's available balance. */
export async function requestMentorWithdrawal(input: {
  amount: number;
  currency: string;
  method: string;
  destination: string;
  note?: string;
}): Promise<WithdrawalResult> {
  const response = await fetch(`${API_BASE_URL}/api/mentor-payouts/withdraw`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await parseError(response);
  return response.json() as Promise<WithdrawalResult>;
}

export { getTeacherLessons };
export type { ZoomLesson };

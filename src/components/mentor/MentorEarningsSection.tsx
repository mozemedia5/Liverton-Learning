import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarClock, CircleDollarSign, Play, Radio, Users, Wallet } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToTeacherCourses } from '@/services/courseService';
import {
  subscribeToMentorLessons,
  subscribeToMentorPayments,
  subscribeToPayoutAccount,
  subscribeToPayoutRequests,
  subscribeToRegistrations,
  type MentorPayoutAccount,
  type PayoutRequest,
} from '@/services/mentorEarningsService';
import {
  formatDateTime,
  formatMoney,
  summariseMentorEarnings,
  type MentorEarningPayment,
} from '@/lib/mentorEarningsDomain';
import { formatLessonTime } from '@/components/lessons/lessonUi';
import type { ZoomLesson } from '@/lib/zoomService';

/**
 * Compact mentor earnings panel for the dashboard. Every number comes from
 * the mentor's real `zoomLessons`, `studentEnrollments`, `payments` and
 * `mentorPayouts` documents. Each row is clickable and opens the matching
 * deep-analysis page.
 */
export default function MentorEarningsSection() {
  const navigate = useNavigate();
  const { currentUser, userRole } = useAuth();
  const mentorId = currentUser?.uid || '';
  const isMentor = userRole === 'teacher';

  const [lessons, setLessons] = useState<ZoomLesson[]>([]);
  const [enrollments, setEnrollments] = useState<Array<Record<string, unknown> & { id: string }>>([]);
  const [payments, setPayments] = useState<MentorEarningPayment[]>([]);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [account, setAccount] = useState<MentorPayoutAccount | null>(null);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const lessonIds = useMemo(() => lessons.map((l) => l.id).sort(), [lessons]);
  const lessonIdsKey = lessonIds.join(',');

  useEffect(() => {
    if (!mentorId || !isMentor) return;
    let receivedLessons = false;
    const unsubLessons = subscribeToMentorLessons(
      mentorId,
      (next) => {
        receivedLessons = true;
        setLoadFailed(false);
        setLoading(false);
        setLessons(next);
      },
      () => {
        if (!receivedLessons) {
          setLoadFailed(true);
          setLoading(false);
        }
      },
    );
    const unsubCourses = subscribeToTeacherCourses(mentorId, (courses) => {
      setCourseIds(courses.map((c) => c.id));
    });
    const unsubAccount = subscribeToPayoutAccount(mentorId, setAccount);
    const unsubRequests = subscribeToPayoutRequests(mentorId, setPayoutRequests);
    return () => {
      unsubLessons();
      unsubCourses();
      unsubAccount();
      unsubRequests();
    };
  }, [mentorId, isMentor]);

  useEffect(() => {
    if (!mentorId || !isMentor || !lessonIdsKey) {
      setEnrollments([]);
      setPayments([]);
      return;
    }
    const ids = lessonIdsKey.split(',');
    const unsubEnrollments = subscribeToRegistrations(ids, setEnrollments);
    const unsub = subscribeToMentorPayments(mentorId, ids, courseIds, setPayments);
    return () => {
      unsubEnrollments();
      unsub();
    };
  }, [mentorId, isMentor, lessonIdsKey, courseIds.join(',')]);

  const summary = useMemo(
    () => summariseMentorEarnings(lessons, enrollments, payments),
    [lessons, enrollments, payments],
  );

  const currency = account?.currency || summary.currency;
  const totalEarned = account ? account.totalEarned : summary.totalEarned;
  const paidOut = account?.totalPaidOut || 0;
  const pending = account?.pendingWithdrawals || payoutRequests.filter((r) => r.status === 'pending').reduce((s, r) => s + r.amount, 0);
  const available = account ? account.availableBalance : Math.max(0, totalEarned - paidOut - pending);

  if (!isMentor) return null;

  const openLesson = (lessonId: string) => navigate(`/mentor/analytics/lessons/${lessonId}`);

  return (
    <section aria-label="Mentor earnings and registrations" className="mt-8">
      <div className="liv-section-head" style={{ marginTop: 0 }}>
        <h2>Your lessons &amp; earnings</h2>
        <button type="button" onClick={() => navigate('/mentor/analytics')}>
          Deep analysis <ArrowUpRight size={14} style={{ verticalAlign: '-3px' }} />
        </button>
      </div>

      {loading ? (
        <div className="liv-card" style={{ padding: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--liv-muted)' }}>Loading your lessons and earnings…</p>
        </div>
      ) : loadFailed ? (
        <div className="liv-card" style={{ padding: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--liv-muted)' }}>
            We couldn’t load your earnings just now. Check your connection and reopen this page.
          </p>
        </div>
      ) : lessons.length === 0 ? (
        <div className="liv-card" style={{ padding: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--liv-muted)' }}>
            No lessons yet. Schedule a live lesson or post a video lesson in Mentory, and registrations and earnings will appear here.
          </p>
          <button
            type="button"
            className="liv-button liv-button-light"
            style={{ marginTop: 12 }}
            onClick={() => navigate('/mentory')}
          >
            Open Mentory <ArrowUpRight size={14} />
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/registrations')}
              className="liv-card text-left"
              style={{ padding: 14, cursor: 'pointer' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--liv-muted)', fontWeight: 700 }}>
                Registrations <Users size={15} />
              </span>
              <strong style={{ display: 'block', marginTop: 6, fontSize: 20, lineHeight: 1.1 }}>{summary.totalRegistrations}</strong>
              <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--liv-muted)' }}>
                across {summary.liveLessons.length} live · {summary.videoLessons.length} video
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/earnings')}
              className="liv-card text-left"
              style={{ padding: 14, cursor: 'pointer' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--liv-muted)', fontWeight: 700 }}>
                Earned <CircleDollarSign size={15} />
              </span>
              <strong style={{ display: 'block', marginTop: 6, fontSize: 20, lineHeight: 1.1 }}>{formatMoney(totalEarned, currency)}</strong>
              <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--liv-muted)' }}>
                Live {formatMoney(summary.earnedFromLive, currency)} · Videos {formatMoney(summary.earnedFromVideos, currency)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="liv-card text-left"
              style={{ padding: 14, cursor: 'pointer' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--liv-muted)', fontWeight: 700 }}>
                Paid to you <Wallet size={15} />
              </span>
              <strong style={{ display: 'block', marginTop: 6, fontSize: 20, lineHeight: 1.1 }}>{formatMoney(paidOut, currency)}</strong>
              <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--liv-muted)' }}>
                {pending > 0 ? `${formatMoney(pending, currency)} withdrawal pending` : 'No withdrawal pending'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/mentor/analytics/payouts')}
              className="liv-card text-left"
              style={{ padding: 14, cursor: 'pointer' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--liv-muted)', fontWeight: 700 }}>
                Available <ArrowUpRight size={15} />
              </span>
              <strong style={{ display: 'block', marginTop: 6, fontSize: 20, lineHeight: 1.1 }}>{formatMoney(available, currency)}</strong>
              <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--liv-muted)' }}>Tap to request a withdrawal</span>
            </button>
          </div>

          {summary.nextLiveLesson && (
            <button
              type="button"
              onClick={() => openLesson(summary.nextLiveLesson!.lesson.id)}
              className="liv-card mt-3 flex w-full items-center gap-3 text-left"
              style={{ padding: 14, cursor: 'pointer' }}
            >
              <span className="liv-row-icon"><CalendarClock size={16} /></span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: 'block', fontSize: 13 }}>Next live lesson: {summary.nextLiveLesson.lesson.title}</strong>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--liv-muted)', marginTop: 2 }}>
                  {formatLessonTime(summary.nextLiveLesson.lesson)} · {summary.nextLiveLesson.registeredCount} registered
                  {summary.nextLiveLesson.capacity ? ` of ${summary.nextLiveLesson.capacity}` : ''}
                </span>
              </span>
              <ArrowRight size={15} style={{ color: 'var(--liv-muted)', flexShrink: 0 }} />
            </button>
          )}

          <div className="liv-card mt-3" style={{ padding: 6 }}>
            {[...summary.liveLessons, ...summary.videoLessons]
              .sort((a, b) => b.registeredCount - a.registeredCount)
              .slice(0, 5)
              .map((a) => (
                <button
                  key={a.lesson.id}
                  type="button"
                  onClick={() => openLesson(a.lesson.id)}
                  className="liv-list-row"
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <span className="liv-row-icon">
                    {a.kind === 'video' ? <Play size={15} /> : <Radio size={15} />}
                  </span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.lesson.title}</strong>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--liv-muted)', marginTop: 1 }}>
                      {a.kind === 'video' ? 'Video lesson' : 'Live lesson'} · {a.registeredCount} registered · {formatMoney(a.grossCollected, a.currency)} earned
                    </span>
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--liv-muted)', flexShrink: 0 }}>
                    {a.price > 0 ? formatMoney(a.price, a.currency) : 'Free'}
                  </span>
                </button>
              ))}
            <button
              type="button"
              onClick={() => navigate('/mentor/analytics')}
              className="liv-list-row"
              style={{ width: '100%', textAlign: 'left' }}
            >
              <span className="liv-row-icon"><ArrowUpRight size={15} /></span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: 'block', fontSize: 13 }}>Open deep analysis</strong>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--liv-muted)', marginTop: 1 }}>
                  Who registered for each lesson, what each lesson earned, and your payout history.
                </span>
              </span>
            </button>
          </div>

          <p style={{ margin: '8px 2px 0', fontSize: 12, color: 'var(--liv-muted)' }}>
            Last updated from your live lesson records
            {summary.nextLiveLesson?.registrations[0]?.enrolledAt
              ? ` · most recent registration ${formatDateTime(summary.nextLiveLesson.registrations[0].enrolledAt)}`
              : ''}
            . Tap any card or lesson to see the full breakdown.
          </p>
        </>
      )}
    </section>
  );
}

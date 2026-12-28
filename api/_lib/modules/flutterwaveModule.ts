import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue } from 'firebase-admin/firestore';
import { applyCors, getAdminFirestore, json, parseBody, requireIdentity, safeString } from '../server.js';
import { creditMentorEarning } from './mentorPayoutModule.js';

function appUrl(req: VercelRequest) {
  return process.env.APP_URL?.trim() || process.env.PUBLIC_APP_URL?.trim() || (typeof req.headers.origin === 'string' ? req.headers.origin : '') || 'https://liverton-learning.vercel.app';
}

function lessonPrice(lesson: Record<string, unknown>) {
  const raw = lesson.price ?? lesson.enrollmentFee ?? 0;
  const amount = Number(raw);
  return { amount, currency: safeString(lesson.currency || 'UGX', 12).toUpperCase() };
}

function teamBands(lesson: Record<string, unknown>) {
  const raw = lesson.teamPricing;
  if (!Array.isArray(raw)) return [] as Array<{ minMembers: number; maxMembers: number | null; price: number }>;
  return raw
    .filter((b) => b && typeof b === 'object')
    .map((b) => {
      const band = b as Record<string, unknown>;
      return {
        minMembers: Math.max(1, Math.floor(Number(band.minMembers) || 1)),
        maxMembers: band.maxMembers == null ? null : Math.max(1, Math.floor(Number(band.maxMembers))),
        price: Number(band.price),
      };
    })
    .filter((b) => Number.isFinite(b.price) && b.price >= 0)
    .sort((a, b) => a.minMembers - b.minMembers);
}

function teamPriceFor(lesson: Record<string, unknown>, memberCount: number) {
  return teamBands(lesson).find((b) => memberCount >= b.minMembers && (b.maxMembers == null || memberCount <= b.maxMembers)) || null;
}

async function teamLessonAccess(db: ReturnType<typeof getAdminFirestore>, lessonId: string, teamId: string, memberIds: string[]) {
  if (memberIds.length === 0) return false;
  const snap = await db.collection('studentEnrollments').where('teamId', '==', teamId).where('lessonId', '==', lessonId).limit(1).get();
  return !snap.empty;
}

async function lessonAlreadyEnrolled(db: ReturnType<typeof getAdminFirestore>, lessonId: string, uid: string) {
  const enrolled = await db.collection('studentEnrollments').doc(`${lessonId}_${uid}`).get();
  if (enrolled.exists) return true;
  const snap = await db.collection('studentEnrollments').where('studentId', '==', uid).where('lessonId', '==', lessonId).limit(1).get();
  return !snap.empty;
}

export async function handleFlutterwaveInitialize(req: VercelRequest, res: VercelResponse) {
  try {
    const identity = await requireIdentity(req);
    const body = parseBody(req);
    const courseId = safeString(body.courseId, 160);
    const lessonId = safeString(body.lessonId, 160);
    const teamId = safeString(body.teamId, 160);

    if (lessonId && teamId && !courseId) {
      const db = getAdminFirestore();
      const lessonSnapshot = await db.collection('zoomLessons').doc(lessonId).get();
      if (!lessonSnapshot.exists) return json(res, 404, { error: 'Lesson not found.' });
      const lesson = lessonSnapshot.data() || {};
      if (lesson.status === 'cancelled' || lesson.status === 'completed' && lesson.kind !== 'video') return json(res, 404, { error: 'This lesson is not available for purchase.' });
      const teamSnapshot = await db.collection('teams').doc(teamId).get();
      if (!teamSnapshot.exists) return json(res, 404, { error: 'Team not found.' });
      const team = teamSnapshot.data() || {};
      const members = Array.isArray(team.members) ? team.members : [];
      const memberIds = [...new Set<string>([
        ...members.map((m: Record<string, unknown>) => String(m.userId || '')).filter(Boolean),
        ...(Array.isArray(team.memberIds) ? team.memberIds.map((v: unknown) => String(v)) : []),
        ...(team.ownerId ? [String(team.ownerId)] : []),
      ])];
      const buyer = members.find((m: Record<string, unknown>) => String(m.userId || '') === identity.uid);
      const isOwner = String(team.ownerId || '') === identity.uid;
      const isAdmin = isOwner || String(buyer?.role || '') === 'admin' || (Array.isArray(team.adminIds) && team.adminIds.map(String).includes(identity.uid));
      if (!isAdmin) return json(res, 403, { error: 'Only the team owner or a team admin can buy this lesson for the team.' });
      if (memberIds.length < 2) return json(res, 400, { error: 'This team does not have enough members for team access.' });
      if (await teamLessonAccess(db, lessonId, teamId, memberIds)) return json(res, 200, { alreadyEnrolled: true, lessonId, teamId });
      const band = teamPriceFor(lesson as Record<string, unknown>, memberIds.length);
      if (!band) return json(res, 400, { error: 'No team price is set for a team of this size. Contact the mentor.' });
      const { currency } = lessonPrice(lesson as Record<string, unknown>);
      const amount = band.price;
      if (!Number.isFinite(amount) || amount <= 0) return json(res, 400, { error: 'This lesson does not have a valid team price for your team size.' });
      const secretKey = process.env.FLW_SECRET_KEY?.trim();
      if (!secretKey) return json(res, 503, { error: 'Flutterwave checkout is not configured on the server.' });
      const txRef = `liverton-team-lesson-${identity.uid}-${lessonId}-${teamId}-${randomUUID()}`;
      const redirectUrl = process.env.FLW_REDIRECT_URL?.trim() || `${appUrl(req)}/payments?lessonId=${encodeURIComponent(lessonId)}&teamId=${encodeURIComponent(teamId)}`;
      const customerName = identity.name || safeString(body.customerName, 120) || 'Liverton learner';
      const customerEmail = identity.email || safeString(body.customerEmail, 160);
      if (!customerEmail) return json(res, 400, { error: 'A verified learner email is required before checkout.' });
      const providerResponse = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tx_ref: txRef,
          amount,
          currency,
          redirect_url: redirectUrl,
          customer: { email: customerEmail, name: customerName },
          customizations: { title: lesson.title || 'Liverton Learning lesson', description: `Team access to ${lesson.title || 'this lesson'}` },
          meta: { lessonId, teamId, userId: identity.uid },
        }),
      });
      const providerBody = await providerResponse.json().catch(() => ({}));
      const checkoutUrl = providerBody?.data?.link;
      if (!providerResponse.ok || providerBody?.status !== 'success' || typeof checkoutUrl !== 'string') {
        console.error('Flutterwave team lesson initialize failed', { status: providerResponse.status, message: providerBody?.message });
        return json(res, 502, { error: 'Flutterwave could not start checkout. Please try again.' });
      }
      await db.collection('payments').doc(txRef).set({
        id: txRef,
        txRef,
        userId: identity.uid,
        buyerId: identity.uid,
        teacherId: String(lesson.teacherId || ''),
        mentorId: String(lesson.teacherId || ''),
        lessonKind: lesson.kind === 'video' ? 'video' : 'live',
        lessonId,
        teamId,
        teamName: String(team.name || ''),
        memberCount: memberIds.length,
        item: lesson.title || 'Lesson',
        type: 'Team Lesson Purchase',
        amount,
        currency,
        status: 'pending',
        provider: 'flutterwave',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return json(res, 200, { checkoutUrl, txRef, lessonId, teamId });
    }

    if (lessonId && !courseId) {
      const db = getAdminFirestore();
      const lessonSnapshot = await db.collection('zoomLessons').doc(lessonId).get();
      if (!lessonSnapshot.exists) return json(res, 404, { error: 'Lesson not found.' });
      const lesson = lessonSnapshot.data() || {};
      if (lesson.status === 'cancelled' || lesson.status === 'completed') return json(res, 404, { error: 'This lesson is not available for purchase.' });
      if (lesson.teacherId === identity.uid) return json(res, 400, { error: 'You own this lesson.' });
      if (await lessonAlreadyEnrolled(db, lessonId, identity.uid)) return json(res, 200, { alreadyEnrolled: true, lessonId });
      const { amount, currency } = lessonPrice(lesson as Record<string, unknown>);
      if (!Number.isFinite(amount) || amount <= 0) return json(res, 400, { error: 'This lesson does not have a valid paid price.' });
      const secretKey = process.env.FLW_SECRET_KEY?.trim();
      if (!secretKey) return json(res, 503, { error: 'Flutterwave checkout is not configured on the server.' });
      const txRef = `liverton-lesson-${identity.uid}-${lessonId}-${randomUUID()}`;
      const redirectUrl = process.env.FLW_REDIRECT_URL?.trim() || `${appUrl(req)}/payments?lessonId=${encodeURIComponent(lessonId)}`;
      const customerName = identity.name || safeString(body.customerName, 120) || 'Liverton learner';
      const customerEmail = identity.email || safeString(body.customerEmail, 160);
      if (!customerEmail) return json(res, 400, { error: 'A verified learner email is required before checkout.' });
      const providerResponse = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tx_ref: txRef,
          amount,
          currency,
          redirect_url: redirectUrl,
          customer: { email: customerEmail, name: customerName },
          customizations: { title: lesson.title || 'Liverton Learning lesson', description: `Access to ${lesson.title || 'this lesson'}` },
          meta: { lessonId, userId: identity.uid },
        }),
      });
      const providerBody = await providerResponse.json().catch(() => ({}));
      const checkoutUrl = providerBody?.data?.link;
      if (!providerResponse.ok || providerBody?.status !== 'success' || typeof checkoutUrl !== 'string') {
        console.error('Flutterwave lesson initialize failed', { status: providerResponse.status, message: providerBody?.message });
        return json(res, 502, { error: 'Flutterwave could not start checkout. Please try again.' });
      }
      await db.collection('payments').doc(txRef).set({
        id: txRef,
        txRef,
        userId: identity.uid,
        teacherId: String(lesson.teacherId || ''),
        mentorId: String(lesson.teacherId || ''),
        lessonKind: lesson.kind === 'video' ? 'video' : 'live',
        lessonId,
        item: lesson.title || 'Lesson',
        type: 'Lesson Purchase',
        amount,
        currency,
        status: 'pending',
        provider: 'flutterwave',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return json(res, 200, { checkoutUrl, txRef, lessonId });
    }

    if (!courseId) return json(res, 400, { error: 'A module ID is required.' });

    const courseSnapshot = await getAdminFirestore().collection('courses').doc(courseId).get();
    if (!courseSnapshot.exists) return json(res, 404, { error: 'Module not found.' });
    const course = courseSnapshot.data() || {};
    if (course.status !== 'active' || course.visibility === 'private') return json(res, 404, { error: 'This module is not available for purchase.' });
    if (Array.isArray(course.enrolledStudents) && course.enrolledStudents.includes(identity.uid)) return json(res, 200, { alreadyEnrolled: true, courseId });

    const amount = Number(course.price || 0);
    const currency = safeString(course.currency || 'UGX', 12).toUpperCase();
    if (!Number.isFinite(amount) || amount <= 0) return json(res, 400, { error: 'This module does not have a valid paid price.' });
    const secretKey = process.env.FLW_SECRET_KEY?.trim();
    if (!secretKey) return json(res, 503, { error: 'Flutterwave checkout is not configured on the server.' });

    const txRef = `liverton-${identity.uid}-${courseId}-${randomUUID()}`;
    const redirectUrl = process.env.FLW_REDIRECT_URL?.trim() || `${appUrl(req)}/payments`;
    const customerName = identity.name || safeString(body.customerName, 120) || 'Liverton learner';
    const customerEmail = identity.email || safeString(body.customerEmail, 160);
    if (!customerEmail) return json(res, 400, { error: 'A verified learner email is required before checkout.' });

    const providerResponse = await fetch('https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tx_ref: txRef,
        amount,
        currency,
        redirect_url: redirectUrl,
        customer: { email: customerEmail, name: customerName },
        customizations: { title: course.title || 'Liverton Learning module', description: `Access to ${course.title || 'this learning module'}` },
        meta: { courseId, userId: identity.uid, moduleId: courseId },
      }),
    });
    const providerBody = await providerResponse.json().catch(() => ({}));
    const checkoutUrl = providerBody?.data?.link;
    if (!providerResponse.ok || providerBody?.status !== 'success' || typeof checkoutUrl !== 'string') {
      console.error('Flutterwave initialize failed', { status: providerResponse.status, message: providerBody?.message });
      return json(res, 502, { error: 'Flutterwave could not start checkout. Please try again.' });
    }

    await getAdminFirestore().collection('payments').doc(txRef).set({
      id: txRef,
      txRef,
      userId: identity.uid,
      teacherId: String(course.teacherId || ''),
      mentorId: String(course.teacherId || ''),
      courseId,
      moduleId: courseId,
      item: course.title || 'Learning module',
      type: 'Course Purchase',
      amount,
      currency,
      status: 'pending',
      provider: 'flutterwave',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return json(res, 200, { checkoutUrl, txRef, courseId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown';
    if (message === 'AUTH_REQUIRED' || message.includes('auth/')) return json(res, 401, { error: 'Authentication required.' });
    if (message.startsWith('SERVER_CONFIG_MISSING')) return json(res, 503, { error: 'Server configuration is incomplete.' });
    console.error('Flutterwave initialize error', message);
    return json(res, 500, { error: 'Could not start checkout.' });
  }
}

export async function handleFlutterwaveVerify(req: VercelRequest, res: VercelResponse) {
  try {
    const identity = await requireIdentity(req);
    const body = parseBody(req);
    const transactionId = safeString(body.transactionId, 160);
    const txRef = safeString(body.txRef, 240);
    if (!transactionId || !txRef) return json(res, 400, { error: 'A Flutterwave transaction ID and reference are required.' });

    const secretKey = process.env.FLW_SECRET_KEY?.trim();
    if (!secretKey) return json(res, 503, { error: 'Flutterwave verification is not configured on the server.' });
    const db = getAdminFirestore();
    const paymentReference = db.collection('payments').doc(txRef);
    const paymentSnapshot = await paymentReference.get();
    if (!paymentSnapshot.exists) return json(res, 404, { error: 'Payment intent not found.' });
    const payment = paymentSnapshot.data() || {};
    if (payment.userId !== identity.uid) return json(res, 403, { error: 'This payment does not belong to the signed-in learner.' });
    if (payment.status === 'completed') return json(res, 200, { verified: true, accessGranted: true, courseId: payment.courseId || undefined, lessonId: payment.lessonId || undefined });
    const isLessonPayment = Boolean(payment.lessonId) && !payment.courseId;
    const isTeamLessonPayment = isLessonPayment && Boolean(payment.teamId);

    const verificationResponse = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
    });
    const verificationBody = await verificationResponse.json().catch(() => ({}));
    const transaction = verificationBody?.data;
    const expectedAmount = Number(payment.amount || 0);
    const actualAmount = Number(transaction?.amount || 0);
    const expectedCurrency = String(payment.currency || 'UGX').toUpperCase();
    const actualCurrency = String(transaction?.currency || '').toUpperCase();
    const verified = verificationResponse.ok && verificationBody?.status === 'success' && transaction?.status === 'successful' && String(transaction?.tx_ref || '') === txRef && actualAmount === expectedAmount && actualCurrency === expectedCurrency;
    if (!verified) {
      await paymentReference.set({ status: transaction?.status === 'failed' ? 'failed' : 'pending', lastVerificationAt: new Date(), updatedAt: new Date() }, { merge: true });
      return json(res, 400, { verified: false, accessGranted: false, error: 'Flutterwave could not verify this payment against the intended purchase.' });
    }

    if (isLessonPayment) {
      const lessonId = String(payment.lessonId || '');
      if (!lessonId) return json(res, 400, { error: 'Payment is missing its lesson reference.' });
      const lessonReference = db.collection('zoomLessons').doc(lessonId);
      const lessonSnapshot = await lessonReference.get();
      if (!lessonSnapshot.exists) return json(res, 404, { error: 'The intended lesson no longer exists.' });
      const lesson = lessonSnapshot.data() || {};
      const { amount: lessonAmount, currency: lessonCurrency } = lessonPrice(lesson as Record<string, unknown>);
      if (isTeamLessonPayment) {
        const teamId = String(payment.teamId || '');
        const teamSnapshot = await db.collection('teams').doc(teamId).get();
        if (!teamSnapshot.exists) return json(res, 404, { error: 'The intended team no longer exists.' });
        const team = teamSnapshot.data() || {};
        const members = Array.isArray(team.members) ? team.members : [];
        const memberById = new Map<string, Record<string, unknown>>();
        members.forEach((m: Record<string, unknown>) => { if (m.userId) memberById.set(String(m.userId), m); });
        (Array.isArray(team.memberIds) ? team.memberIds : []).forEach((id: unknown) => { const uid = String(id); if (!memberById.has(uid)) memberById.set(uid, { userId: uid }); });
        if (team.ownerId && !memberById.has(String(team.ownerId))) memberById.set(String(team.ownerId), { userId: String(team.ownerId), fullName: team.ownerName || '', email: '' });
        const memberIds = [...memberById.keys()];
        const band = teamPriceFor(lesson as Record<string, unknown>, memberIds.length);
        if (!band || band.price !== expectedAmount || lessonCurrency !== expectedCurrency) return json(res, 400, { error: 'The team lesson price changed before verification. Access was not granted.' });
        await db.runTransaction(async transactionWriter => {
          const currentPayment = await transactionWriter.get(paymentReference);
          if (currentPayment.data()?.status === 'completed') return;
          let newlyEnrolled = 0;
          for (const memberId of memberIds) {
            const enrollmentRef = db.collection('studentEnrollments').doc(`${lessonId}_${memberId}`);
            const enrollmentSnapshot = await transactionWriter.get(enrollmentRef);
            if (!enrollmentSnapshot.exists) newlyEnrolled += 1;
            const member = memberById.get(memberId) || {};
            transactionWriter.set(enrollmentRef, {
              id: `${lessonId}_${memberId}`,
              studentId: memberId,
              studentName: String(member.fullName || member.email || 'Liverton learner'),
              lessonId,
              lessonTitle: lesson.title || 'Lesson',
              enrolledAt: new Date(),
              status: 'enrolled',
              teamId,
              teamName: String(team.name || payment.teamName || ''),
              buyerId: identity.uid,
              paymentId: txRef,
            }, { merge: true });
          }
          transactionWriter.update(lessonReference, { enrolledCount: Number(lesson.enrolledCount || 0) + newlyEnrolled, updatedAt: new Date() });
          // For live lessons, create the Liv Teams meeting room members join
          // from the team Lessons tab / lesson page. Video lessons stream directly.
          if (lesson.kind !== 'video') {
            const meetingRef = db.collection('teams').doc(teamId).collection('meetings').doc(`lesson_${lessonId}`);
            const meetingSnapshot = await transactionWriter.get(meetingRef);
            if (!meetingSnapshot.exists) {
              const scheduledAt = typeof lesson.scheduledDate === 'string' && lesson.scheduledDate ? lesson.scheduledDate : new Date().toISOString();
              transactionWriter.set(meetingRef, {
                id: `lesson_${lessonId}`,
                teamId,
                title: String(lesson.title || 'Lesson'),
                agenda: `Mentory live lesson: ${String(lesson.title || 'Lesson')}`,
                scheduledAt,
                duration: Number(lesson.duration || 60) || 60,
                type: 'meeting',
                joinUrl: typeof lesson.meetingUrl === 'string' && lesson.meetingUrl ? lesson.meetingUrl : '',
                notes: `Team purchase of Mentory lesson ${lessonId}. Buyer: ${identity.uid}.`,
                attendance: [],
                lessonId,
                paymentId: txRef,
                createdAt: new Date(),
              });
            }
          }
          transactionWriter.set(paymentReference, {
            status: 'completed',
            provider: 'flutterwave',
            providerReference: String(transaction.id || transactionId),
            verifiedAt: new Date(),
            updatedAt: new Date(),
          }, { merge: true });
          await creditMentorEarning(transactionWriter, db, {
            mentorId: String(lesson.teacherId || payment.teacherId || payment.mentorId || ''),
            mentorName: String(lesson.teacherName || ''),
            amount: expectedAmount,
            currency: expectedCurrency,
            paymentId: txRef,
            lessonId,
            kind: lesson.kind === 'video' ? 'video' : 'live',
            itemTitle: String(lesson.title || payment.item || 'Lesson'),
            buyerName: String(payment.teamName || team.name || identity.name || ''),
          });
        });
        return json(res, 200, { verified: true, accessGranted: true, lessonId, teamId });
      }
      if (lessonAmount !== expectedAmount || lessonCurrency !== expectedCurrency) return json(res, 400, { error: 'The lesson price changed before verification. Access was not granted.' });
      await db.runTransaction(async transactionWriter => {
        const currentPayment = await transactionWriter.get(paymentReference);
        if (currentPayment.data()?.status === 'completed') return;
        const enrollmentRef = db.collection('studentEnrollments').doc(`${lessonId}_${identity.uid}`);
        const enrollmentSnapshot = await transactionWriter.get(enrollmentRef);
        if (!enrollmentSnapshot.exists) {
          const enrolledCount = Number(lesson.enrolledCount || 0);
          transactionWriter.update(lessonReference, { enrolledCount: enrolledCount + 1, updatedAt: new Date() });
        }
        transactionWriter.set(enrollmentRef, {
          id: `${lessonId}_${identity.uid}`,
          studentId: identity.uid,
          studentName: identity.name || identity.email || 'Liverton learner',
          lessonId,
          lessonTitle: lesson.title || 'Lesson',
          enrolledAt: new Date(),
          status: 'enrolled',
          paymentId: txRef,
        }, { merge: true });
        transactionWriter.set(paymentReference, {
          status: 'completed',
          provider: 'flutterwave',
          providerReference: String(transaction.id || transactionId),
          verifiedAt: new Date(),
          updatedAt: new Date(),
        }, { merge: true });
        await creditMentorEarning(transactionWriter, db, {
          mentorId: String(lesson.teacherId || payment.teacherId || payment.mentorId || ''),
          mentorName: String(lesson.teacherName || ''),
          amount: expectedAmount,
          currency: expectedCurrency,
          paymentId: txRef,
          lessonId,
          kind: lesson.kind === 'video' ? 'video' : 'live',
          itemTitle: String(lesson.title || payment.item || 'Lesson'),
          buyerName: identity.name || identity.email || '',
        });
      });
      return json(res, 200, { verified: true, accessGranted: true, lessonId });
    }

    const courseId = String(payment.courseId || '');
    if (!courseId) return json(res, 400, { error: 'Payment is missing its module reference.' });
    const courseReference = db.collection('courses').doc(courseId);
    const courseSnapshot = await courseReference.get();
    if (!courseSnapshot.exists) return json(res, 404, { error: 'The intended module no longer exists.' });
    const course = courseSnapshot.data() || {};
    if (Number(course.price || 0) !== expectedAmount || String(course.currency || 'UGX').toUpperCase() !== expectedCurrency) return json(res, 400, { error: 'The module price changed before verification. Access was not granted.' });

    await db.runTransaction(async transactionWriter => {
      const currentPayment = await transactionWriter.get(paymentReference);
      if (currentPayment.data()?.status === 'completed') return;
      transactionWriter.update(courseReference, {
        enrolledStudents: FieldValue.arrayUnion(identity.uid),
        updatedAt: new Date(),
      });
      transactionWriter.set(db.collection('enrollments').doc(`${courseId}_${identity.uid}`), {
        id: `${courseId}_${identity.uid}`,
        courseId,
        studentId: identity.uid,
        studentName: identity.name || identity.email || 'Liverton learner',
        teacherId: course.teacherId || '',
        enrolledAt: new Date(),
        progress: 0,
        status: 'active',
        paymentId: txRef,
      }, { merge: true });
      transactionWriter.set(paymentReference, {
        status: 'completed',
        provider: 'flutterwave',
        providerReference: String(transaction.id || transactionId),
        verifiedAt: new Date(),
        updatedAt: new Date(),
      }, { merge: true });
      await creditMentorEarning(transactionWriter, db, {
        mentorId: String(course.teacherId || payment.teacherId || payment.mentorId || ''),
        amount: expectedAmount,
        currency: expectedCurrency,
        paymentId: txRef,
        courseId,
        kind: 'course',
        itemTitle: String(course.title || payment.item || 'Learning module'),
        buyerName: identity.name || identity.email || '',
      });
    });
    return json(res, 200, { verified: true, accessGranted: true, courseId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown';
    if (message === 'AUTH_REQUIRED' || message.includes('auth/')) return json(res, 401, { error: 'Authentication required.' });
    if (message.startsWith('SERVER_CONFIG_MISSING')) return json(res, 503, { error: 'Server configuration is incomplete.' });
    console.error('Flutterwave verify error', message);
    return json(res, 500, { error: 'Could not verify payment.' });
  }
}

import { addDoc, collection, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { getOrCreateChat } from '@/services/chatService';
import type { MentorFollow, MentorProfile, MentorRequest, Mentorship } from '@/types/mentory';
import { canTransitionRequest, canTransitionMentorship, isMentorUsernameAvailableForUser, isValidMentorUsername, normalizeMentorUsername, validateMentorProfile, validateRequest } from '@/lib/mentoryDomain';

const col = (name: string) => collection(db, name);
const toItems = <T,>(snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }): T[] => snap.docs.map(d => ({ id: d.id, ...d.data() }) as T);
const requireUser = (uid: string) => { if (!uid || auth.currentUser?.uid !== uid) throw new Error('Your authenticated account does not match this action.'); };

export async function listMentorProfiles(): Promise<MentorProfile[]> {
  const snap = await getDocs(query(col('mentoryProfiles'), where('isPublished', '==', true), limit(100)));
  return toItems<MentorProfile>(snap);
}
export async function getMyMentorProfile(uid: string): Promise<MentorProfile | null> {
  requireUser(uid); const snap = await getDoc(doc(db, 'mentoryProfiles', uid)); return snap.exists() ? snap.data() as MentorProfile : null;
}
export async function getMentorProfile(ownerId: string): Promise<MentorProfile | null> {
  const snap = await getDoc(doc(db, 'mentoryProfiles', ownerId));
  if (!snap.exists()) return null;
  const profile = { ...snap.data(), ownerId: snap.id } as MentorProfile;
  return profile.isPublished || auth.currentUser?.uid === ownerId ? profile : null;
}
async function findPublishedMentorUsernameOwners(username: string): Promise<string[]> {
  const [byNormalizedUsername, byLegacyUsername] = await Promise.all([
    getDocs(query(col('mentoryProfiles'), where('usernameLower', '==', username), where('isPublished', '==', true), limit(2))),
    getDocs(query(col('mentoryProfiles'), where('username', '==', username), where('isPublished', '==', true), limit(2))),
  ]);
  return [...new Set([...byNormalizedUsername.docs, ...byLegacyUsername.docs].map(profile => profile.id))];
}
export async function isMentorUsernameAvailable(rawUsername: string, uid: string, allowOwnExisting = false): Promise<boolean> {
  requireUser(uid);
  const username = normalizeMentorUsername(rawUsername);
  if (!isValidMentorUsername(username)) return false;
  const claim = await getDoc(doc(db, 'mentoryUsernames', username));
  const claimOwnerId = claim.exists() ? String(claim.data().ownerId || '') : null;
  if (claimOwnerId !== null && (!allowOwnExisting || claimOwnerId !== uid)) return false;
  const legacyOwners = await findPublishedMentorUsernameOwners(username);
  return isMentorUsernameAvailableForUser(uid, claimOwnerId, legacyOwners, allowOwnExisting);
}
export async function saveMentorProfile(uid: string, data: MentorProfile): Promise<void> {
  requireUser(uid); const error = validateMentorProfile(data); if (error) throw new Error(error);
  const username = normalizeMentorUsername(data.username || '');
  if (!isValidMentorUsername(username)) throw new Error('Mentor usernames must be 5–30 characters and use letters, numbers, dots, underscores, or hyphens.');
  const legacyOwners = await findPublishedMentorUsernameOwners(username);
  if (legacyOwners.some(ownerId => ownerId !== uid)) throw new Error('That mentor username is not available. Please choose another one.');
  const profileRef = doc(db, 'mentoryProfiles', uid);
  const claimRef = doc(db, 'mentoryUsernames', username);
  await runTransaction(db, async transaction => {
    const [existingProfile, newClaim] = await Promise.all([transaction.get(profileRef), transaction.get(claimRef)]);
    const previousUsername = normalizeMentorUsername(String(existingProfile.data()?.usernameLower || existingProfile.data()?.username || ''));
    const previousClaimRef = previousUsername && previousUsername !== username ? doc(db, 'mentoryUsernames', previousUsername) : null;
    const previousClaim = previousClaimRef ? await transaction.get(previousClaimRef) : null;
    if (newClaim.exists() && (newClaim.data().ownerId !== uid || !existingProfile.exists())) throw new Error('That mentor username is not available. Please choose another one.');
    if (previousClaimRef && previousClaim?.exists() && previousClaim.data()?.ownerId === uid) transaction.delete(previousClaimRef);
    transaction.set(claimRef, { ownerId: uid, username, updatedAt: serverTimestamp() });
    transaction.set(profileRef, {
      ...data, ownerId: uid, username, usernameLower: username,
      followerCount: Number(existingProfile.data()?.followerCount ?? data.followerCount ?? 0),
      updatedAt: serverTimestamp(),
      ...(existingProfile.exists() ? {} : { createdAt: serverTimestamp() }),
    });
  });
}
export async function listMyMentorFollows(uid: string): Promise<MentorFollow[]> {
  requireUser(uid);
  return toItems<MentorFollow>(await getDocs(query(col('mentoryFollows'), where('followerId', '==', uid), limit(500))));
}
export async function toggleMentorFollow(uid: string, mentorId: string): Promise<boolean> {
  requireUser(uid);
  if (uid === mentorId) throw new Error('You cannot follow your own mentor profile.');
  const followRef = doc(db, 'mentoryFollows', `${uid}__${mentorId}`);
  const profileRef = doc(db, 'mentoryProfiles', mentorId);
  return runTransaction(db, async transaction => {
    const [follow, profile] = await Promise.all([transaction.get(followRef), transaction.get(profileRef)]);
    if (!profile.exists() || profile.data().isPublished !== true) throw new Error('This mentor profile is not available.');
    const count = Math.max(0, Number(profile.data().followerCount || 0));
    if (follow.exists()) {
      transaction.delete(followRef);
      transaction.update(profileRef, { followerCount: Math.max(0, count - 1), updatedAt: serverTimestamp() });
      return false;
    }
    transaction.set(followRef, { followerId: uid, mentorId, notificationsEnabled: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    transaction.update(profileRef, { followerCount: count + 1, updatedAt: serverTimestamp() });
    return true;
  });
}
export async function setMentorNotifications(uid: string, mentorId: string, enabled: boolean): Promise<void> {
  requireUser(uid);
  if (uid === mentorId) throw new Error('You cannot subscribe to your own mentor updates.');
  const followRef = doc(db, 'mentoryFollows', `${uid}__${mentorId}`);
  const profileRef = doc(db, 'mentoryProfiles', mentorId);
  await runTransaction(db, async transaction => {
    const [follow, profile] = await Promise.all([transaction.get(followRef), transaction.get(profileRef)]);
    if (!profile.exists() || profile.data().isPublished !== true) throw new Error('This mentor profile is not available.');
    if (follow.exists()) {
      transaction.update(followRef, { notificationsEnabled: enabled, updatedAt: serverTimestamp() });
    } else if (enabled) {
      transaction.set(followRef, { followerId: uid, mentorId, notificationsEnabled: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      transaction.update(profileRef, { followerCount: Math.max(0, Number(profile.data().followerCount || 0)) + 1, updatedAt: serverTimestamp() });
    }
  });
}
export async function listRequests(uid: string): Promise<MentorRequest[]> {
  requireUser(uid);
  const [incoming, outgoing] = await Promise.all([
    getDocs(query(col('mentoryRequests'), where('mentorId', '==', uid), limit(100))),
    getDocs(query(col('mentoryRequests'), where('menteeId', '==', uid), limit(100))),
  ]);
  return [...new Map([...toItems<MentorRequest>(incoming), ...toItems<MentorRequest>(outgoing)].map(x => [x.id, x])).values()];
}
export async function listMentorships(uid: string): Promise<Mentorship[]> {
  requireUser(uid); return toItems<Mentorship>(await getDocs(query(col('mentorships'), where('participants', 'array-contains', uid), limit(100))));
}
export async function sendRequest(uid: string, menteeName: string, menteeRole: MentorRequest['menteeRole'], profile: MentorProfile, input: Pick<MentorRequest, 'objectives'|'expectations'|'preferredFormat'|'relevantBackground'|'message'>): Promise<void> {
  requireUser(uid); if (profile.ownerId === uid) throw new Error('You cannot request mentorship from yourself.');
  const error = validateRequest(input); if (error) throw new Error(error);
  const id = `${uid}__${profile.ownerId}`; const ref = doc(db, 'mentoryRequests', id);
  await runTransaction(db, async tx => {
    const old = await tx.get(ref);
    const payload = { menteeId: uid, menteeName, menteeRole, mentorId: profile.ownerId, mentorName: profile.displayName, mentorshipType: 'individual', ...input, status: 'pending', updatedAt: serverTimestamp() };
    if (old.exists()) {
      if (!canTransitionRequest(String(old.data().status), 'pending', 'requester')) throw new Error('An active or accepted request already exists.');
      tx.update(ref, payload);
    } else tx.set(ref, { ...payload, createdAt: serverTimestamp() });
  });
  await notify(profile.ownerId, uid, 'mentory_request', 'New mentorship request', `${menteeName} has sent you a mentorship request.`, id);
}
export async function decideRequest(uid: string, req: MentorRequest, decision: 'accepted'|'declined'): Promise<string | null> {
  requireUser(uid); if (!canTransitionRequest(req.status, decision, 'mentor')) throw new Error('This request can no longer be changed.');
  const relationRef = doc(db, 'mentorships', req.id); const requestRef = doc(db, 'mentoryRequests', req.id);
  await runTransaction(db, async tx => {
    const fresh = await tx.get(requestRef); if (!fresh.exists() || fresh.data().mentorId !== uid || fresh.data().status !== 'pending') throw new Error('Request is no longer pending or you are not its recipient.');
    tx.update(requestRef, { status: decision, updatedAt: serverTimestamp() });
    if (decision === 'accepted') tx.set(relationRef, { requestId: req.id, mentorId: req.mentorId, mentorName: req.mentorName, menteeId: req.menteeId, menteeName: req.menteeName, participants: [req.mentorId, req.menteeId], status: 'active', objectives: req.objectives, preferredFormat: req.preferredFormat, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  await notify(req.menteeId, uid, `mentory_${decision}`, `Request ${decision}`, `${req.mentorName} ${decision} your mentorship request.`, req.id);
  if (decision !== 'accepted') return null;
  const chatId = await getOrCreateChat(uid, req.menteeId, { fullName: req.mentorName, role: 'teacher' }, { fullName: req.menteeName, role: req.menteeRole });
  await updateDoc(relationRef, { chatId, updatedAt: serverTimestamp() }); return chatId;
}
export async function withdrawRequest(uid: string, req: MentorRequest): Promise<void> {
  requireUser(uid); if (req.menteeId !== uid || !canTransitionRequest(req.status, 'withdrawn', 'requester')) throw new Error('This request cannot be withdrawn.');
  await updateDoc(doc(db, 'mentoryRequests', req.id), { status: 'withdrawn', updatedAt: serverTimestamp() });
  await notify(req.mentorId, uid, 'mentory_withdrawn', 'Request withdrawn', `${req.menteeName} withdrew their mentorship request.`, req.id);
}
export async function changeMentorshipStatus(uid: string, m: Mentorship, status: Mentorship['status']): Promise<void> {
  requireUser(uid); if (!m.participants.includes(uid) || !canTransitionMentorship(m.status, status)) throw new Error('This relationship cannot be changed to that status.');
  await updateDoc(doc(db, 'mentorships', m.id), { status, updatedAt: serverTimestamp() });
}
async function assertParticipant(uid: string, mentorshipId: string) {
  requireUser(uid); const snap = await getDoc(doc(db, 'mentorships', mentorshipId)); if (!snap.exists() || !snap.data().participants?.includes(uid)) throw new Error('Mentorship not found or access denied.');
}
export async function listWorkspaceItems<T>(uid: string, mentorshipId: string, collectionName: 'mentoryGoals'|'mentoryTasks'|'mentorySessions'): Promise<T[]> {
  await assertParticipant(uid, mentorshipId); return toItems<T>(await getDocs(query(col(collectionName), where('mentorshipId', '==', mentorshipId), limit(100))));
}
export async function addWorkspaceItem(uid: string, mentorshipId: string, collectionName: 'mentoryGoals'|'mentoryTasks'|'mentorySessions', data: Record<string, unknown>): Promise<void> {
  await assertParticipant(uid, mentorshipId); await addDoc(col(collectionName), { ...data, mentorshipId, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
export async function updateWorkspaceItem(uid: string, collectionName: 'mentoryGoals'|'mentoryTasks'|'mentorySessions', id: string, data: Record<string, unknown>, mentorshipId: string): Promise<void> {
  await assertParticipant(uid, mentorshipId); await updateDoc(doc(db, collectionName, id), { ...data, updatedAt: serverTimestamp() });
}
async function notify(recipientId: string, senderId: string, notificationType: string, title: string, message: string, requestId: string) {
  try { await addDoc(col('notifications'), { notificationType, senderId, targetUsers: [recipientId], title, message, requestId, isRead: false, createdAt: serverTimestamp(), redirectUrl: '/mentory' }); }
  catch (error) { console.warn('Mentory record saved, but notification delivery failed:', error); }
}

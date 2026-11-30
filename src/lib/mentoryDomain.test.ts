import { describe, expect, it } from 'vitest';
import { calculateGoalProgress, canTransitionMentorship, canTransitionRequest, validateMentorProfile, validateRequest } from './mentoryDomain';

describe('Mentory domain', () => {
 it('enforces actor-specific request transitions and permits re-request after a terminal rejection', () => {
  expect(canTransitionRequest('pending','accepted','mentor')).toBe(true);
  expect(canTransitionRequest('pending','accepted','requester')).toBe(false);
  expect(canTransitionRequest('pending','withdrawn','requester')).toBe(true);
  expect(canTransitionRequest('accepted','pending','requester')).toBe(false);
  expect(canTransitionRequest('declined','pending','requester')).toBe(true);
 });
 it('allows only valid mentorship lifecycle moves', () => {
  expect(canTransitionMentorship('active','paused')).toBe(true);
  expect(canTransitionMentorship('completed','active')).toBe(false);
  expect(canTransitionMentorship('terminated','paused')).toBe(false);
 });
 it('calculates progress from persisted goal states, not fabricated values', () => {
  expect(calculateGoalProgress([])).toBe(0);
  expect(calculateGoalProgress([{status:'completed'},{status:'in_progress'},{status:'not_started'}])).toBe(33);
 });
 it('validates profile/request sizes', () => {
  expect(validateMentorProfile({displayName:'A',headline:'Mentor',biography:'Bio',expertise:['Design'],experienceYears:2})).toBeNull();
  expect(validateMentorProfile({displayName:'',headline:'Mentor',biography:'Bio',expertise:[],experienceYears:2})).toContain('display name');
  expect(validateRequest({objectives:'Develop leadership',expectations:'',relevantBackground:'',message:''})).toBeNull();
  expect(validateRequest({objectives:'short',expectations:'',relevantBackground:'',message:''})).toContain('Objectives');
 });
});

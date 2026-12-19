import { describe, expect, it } from 'vitest';
import { filterMentorProfiles } from './mentoryDiscovery';
import type { MentorProfile } from '@/types/mentory';

const profile = (ownerId: string, displayName: string, expertise: string[]): MentorProfile => ({
  ownerId,
  displayName,
  role: 'teacher',
  headline: 'Learning mentor',
  biography: 'A real published profile.',
  expertise,
  industries: [],
  languages: ['English'],
  experienceYears: 3,
  formats: ['online'],
  isPublished: true,
});

describe('Mentory discovery filters', () => {
  const profiles = [
    profile('a', 'Ada', ['Coding and software development', 'Web development']),
    profile('b', 'Sam', ['Graphic design']),
    profile('c', 'Learner profile', ['Coding and software development']),
  ];

  it('matches profiles in a selected real topic group', () => {
    expect(filterMentorProfiles(profiles, '', 'Computing and digital skills').map(item => item.ownerId)).toEqual(['a', 'c']);
    expect(filterMentorProfiles(profiles, '', 'Creative and design skills').map(item => item.ownerId)).toEqual(['b']);
  });

  it('combines text search and topic filtering, and excludes the signed-in owner', () => {
    expect(filterMentorProfiles(profiles, 'web', 'Computing and digital skills', 'a').map(item => item.ownerId)).toEqual([]);
    expect(filterMentorProfiles(profiles, 'sam', '', 'a').map(item => item.ownerId)).toEqual(['b']);
  });

  it('returns all other profiles when no filter is selected', () => {
    expect(filterMentorProfiles(profiles, '', '', 'c').map(item => item.ownerId)).toEqual(['a', 'b']);
  });
});

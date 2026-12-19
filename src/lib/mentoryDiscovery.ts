import type { MentorProfile } from '@/types/mentory';
import { MENTORY_TOPIC_GROUPS } from '@/lib/mentoryTaxonomy';

/** Filters only published profile data already returned by the Mentory service. */
export function filterMentorProfiles(
  profiles: MentorProfile[],
  queryText: string,
  category: string,
  excludeOwnerId = '',
): MentorProfile[] {
  const query = queryText.trim().toLocaleLowerCase();
  const categoryGroup = MENTORY_TOPIC_GROUPS.find(group => group.name === category);
  const allowedTopics = categoryGroup ? new Set<string>(categoryGroup.topics) : null;

  return profiles.filter(profile => {
    if (profile.ownerId === excludeOwnerId) return false;
    const expertise = profile.expertise || [];
    if (allowedTopics && !expertise.some(topic => allowedTopics.has(topic))) return false;
    if (!query) return true;
    return [
      profile.displayName,
      profile.headline,
      profile.biography,
      profile.location || '',
      profile.region || '',
      ...expertise,
      ...(profile.industries || []),
      ...(profile.targetAudience || []),
    ].join(' ').toLocaleLowerCase().includes(query);
  });
}

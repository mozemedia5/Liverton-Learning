import { describe, expect, it } from 'vitest';
import { getDashboardRoute, normalizeUserRole } from './authNavigation';

describe('unified account dashboard routing', () => {
  it.each(['student', 'teacher', 'school_admin', 'parent'])('routes %s accounts to the shared dashboard', (role) => {
    expect(getDashboardRoute(role)).toBe('/dashboard');
  });

  it('keeps platform administration on its protected admin dashboard', () => {
    expect(getDashboardRoute('platform_admin')).toBe('/admin/dashboard');
  });

  it('normalizes legacy role aliases without changing the account identity', () => {
    expect(normalizeUserRole('educator')).toBe('teacher');
    expect(normalizeUserRole('organization')).toBe('school_admin');
    expect(normalizeUserRole('learner')).toBe('student');
  });

  it.each([
    ['educator', '/dashboard'],
    ['organization', '/dashboard'],
    ['org_admin', '/dashboard'],
    ['learner', '/dashboard'],
  ])('routes legacy role alias %s to %s', (role, route) => {
    expect(getDashboardRoute(role)).toBe(route);
  });

  it('returns no route for an unknown role', () => {
    expect(getDashboardRoute('unknown')).toBeNull();
  });
});

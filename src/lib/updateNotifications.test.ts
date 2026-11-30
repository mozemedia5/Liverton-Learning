import { describe, expect, it } from 'vitest';
import { isUpdateNotificationType } from './updateNotifications';

describe('Updates notification compatibility', () => {
  it('keeps historical announcement records in Updates', () => {
    expect(isUpdateNotificationType('announcement')).toBe(true);
  });

  it('accepts newly typed update records', () => {
    expect(isUpdateNotificationType('update')).toBe(true);
  });

  it('accepts records with no explicit type, matching legacy fallback behavior', () => {
    expect(isUpdateNotificationType(undefined)).toBe(true);
    expect(isUpdateNotificationType(null)).toBe(true);
  });

  it('does not classify opportunities or insights as Updates', () => {
    expect(isUpdateNotificationType('quiz')).toBe(false);
    expect(isUpdateNotificationType('course')).toBe(false);
    expect(isUpdateNotificationType('reminder')).toBe(false);
  });
});

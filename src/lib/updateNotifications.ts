/**
 * Historical notifications were persisted with type="announcement". Keep those
 * records visible in the renamed Updates view while accepting the new type too.
 */
export function isUpdateNotificationType(type: string | null | undefined): boolean {
  return type == null || type === 'announcement' || type === 'update';
}

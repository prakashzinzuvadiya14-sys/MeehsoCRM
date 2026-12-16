export const ALLOWED_SELLER_EMAILS = [
  'prakashzinzuvadiya14@gmail.com',
  'zinzuvadiyap50@gmail.com',
] as const;

export const ADMIN_CONTACT_EMAILS: readonly string[] = ALLOWED_SELLER_EMAILS;

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function isAllowedSellerEmail(email?: string | null): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return (ALLOWED_SELLER_EMAILS as readonly string[]).includes(normalized);
}

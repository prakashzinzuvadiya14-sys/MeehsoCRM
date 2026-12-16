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

export function formatGoogleAuthError(error: unknown, currentHost?: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before completing sign-in. Click Continue with Google to try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return currentHost
        ? `Domain "${currentHost}" is not yet listed under Firebase Authorized Domains. Add it in Firebase Authentication settings.`
        : 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Sign-In. Check your internet connection and retry.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Unable to complete Google sign-in. Please try again.';
  }
}

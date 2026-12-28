/**
 * Google Health integration (Google Health API — replaces the retired Google
 * Fit API). All actual syncing is done by the Render backend, which only
 * counts device-measured activity; manually entered data is excluded.
 * The frontend only handles:
 *   1. Redirecting the user through the OAuth consent screen (connect)
 *   2. Asking the backend to delete the stored tokens (disconnect)
 *   3. Requesting an on-demand sync (sync now)
 */

const API_URL = import.meta.env.VITE_API_URL as string;

/**
 * Redirects the browser to the backend OAuth consent screen.
 * After the user grants access, Google redirects back to the backend callback,
 * which stores the refresh token and redirects to /profile?googleFit=connected.
 *
 * Sends `returnOrigin` (current browser origin) so a **deployed** API can send
 * the user back to **local Vite** (http://localhost:5173) when that origin is
 * allowed by the API (`FRONTEND_URL` list or localhost rules in server.js).
 */
export function initiateGoogleFitConnect(userId: string): void {
  const params = new URLSearchParams({ userId });
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('returnOrigin', window.location.origin);
  }
  window.location.href = `${API_URL}/api/auth/google?${params.toString()}`;
}

/**
 * Removes the stored Google Health tokens and marks the user as disconnected.
 * Requires a valid Firebase ID token — only the owner can disconnect.
 */
export async function disconnectGoogleFit(idToken: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/auth/google/disconnect`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || 'Failed to disconnect Google Health');
  }
}

/** Thrown by syncGoogleFitNow; `reconnectRequired` means the user must connect again. */
export class SyncError extends Error {
  constructor(
    message: string,
    public readonly reconnectRequired: boolean = false
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

/**
 * Triggers an immediate sync of the current user's activity (last 7 days).
 * Requires a valid Firebase ID token.
 */
export async function syncGoogleFitNow(idToken: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/sync-google-fit/me`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      reconnectRequired?: boolean;
    };
    throw new SyncError(body.error || 'Sync failed', Boolean(body.reconnectRequired));
  }
}

/** Shown when access was granted but the Google account has no Google Health profile. */
export const HEALTH_SETUP_MESSAGE =
  'Connected, but Google Health is not set up on your Google account yet. Open the Google Health app, sign in with the same account and finish setup, then tap Sync now.';

/** User-facing message for the `?googleFit=error&reason=...` OAuth redirect. */
export function connectErrorMessage(reason: string | null): string {
  if (reason === 'scope_denied') {
    return 'Please allow access to your activity and fitness data so Fit & Lit can read your steps.';
  }
  return 'Could not connect Google Health. Please try again.';
}

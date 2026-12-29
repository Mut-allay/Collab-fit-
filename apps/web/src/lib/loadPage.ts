const KEY = "fitlit-reloaded-at";
/** A second failure this soon means reloading didn't help. */
const RETRY_AFTER_MS = 30_000;

/**
 * Loads a page's code. After an update is published, an app that was already
 * open asks for files that no longer exist, so reload once to get the new version.
 */
export async function loadPage<T>(load: () => Promise<T>, reload = () => window.location.reload()): Promise<T> {
  try {
    return await load();
  } catch (error) {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (!navigator.onLine || Date.now() - last < RETRY_AFTER_MS) throw error;
    sessionStorage.setItem(KEY, String(Date.now()));
    reload();
    return new Promise(() => {}); // Keep the spinner up until the reload happens.
  }
}

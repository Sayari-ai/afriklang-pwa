/**
 * What the "Retry" button of the error screens (app/error.tsx, app/global-error.tsx) calls.
 *
 * Next renamed the prop it passes to error boundaries: `unstable_retry` (16.2) became `retry`
 * (16.3), and 16.4 no longer passes `unstable_retry` at all. The app kept calling
 * `unstable_retry` after the bump to 16.4.6, so Retry threw "t is not a function" on every tap
 * and left the speaker stuck on the error screen. The props are typed by hand in those files, so
 * the type check could not see the rename.
 *
 * This takes whichever function Next gave and, when it gave none, reloads the page: a future
 * rename can make Retry heavier, never dead.
 */

export type ErrorBoundaryActions = {
  /** Re-fetch and re-render the segment (Next 16.3+). */
  retry?: unknown;
  /** Re-render without re-fetching (every Next version). */
  reset?: unknown;
  /** The 16.2 name, gone in 16.4. Kept so an older build still works. */
  unstable_retry?: unknown;
};

const isFunction = (f: unknown): f is () => void => typeof f === "function";

/** The function the Retry button should call. Never throws when called. */
export function retryAction(props: ErrorBoundaryActions, reload: () => void = () => window.location.reload()): () => void {
  const fn = [props.retry, props.unstable_retry, props.reset].find(isFunction);
  const safeReload = () => {
    try {
      reload();
    } catch {
      // nothing more to try
    }
  };
  return () => {
    try {
      if (fn) fn();
      else safeReload();
    } catch {
      safeReload();
    }
  };
}

/**
 * A script file of the app could not be loaded (ChunkLoadError): the page names a file of an
 * older version that is gone after an update (APP2-22). PostHog, Nov-Dec 2026: 38 times, 24
 * speakers, each left on the error screen. Pure: exported for tests.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === "ChunkLoadError") return true;
  return typeof message === "string" && /Loading (CSS )?chunk [\w-]+ failed/.test(message);
}

const CHUNK_RELOAD_KEY = "afriklang.chunkReloadAt.v1";
/** At most one automatic reload a minute: a file that is really gone must not loop. */
const CHUNK_RELOAD_GAP_MS = 60_000;

/**
 * For a ChunkLoadError, reload the page once (the new version then loads) instead of showing the
 * error screen. Returns whether it reloaded. Never throws.
 */
export function reloadOnceForChunkError(
  error: unknown,
  { storage, reload, now = Date.now() }: { storage?: Pick<Storage, "getItem" | "setItem"> | null; reload?: () => void; now?: number } = {},
): boolean {
  if (!isChunkLoadError(error)) return false;
  try {
    const store = storage === undefined ? window.sessionStorage : storage;
    if (!store) return false;
    const last = Number(store.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Number.isFinite(last) && now - last < CHUNK_RELOAD_GAP_MS) return false;
    store.setItem(CHUNK_RELOAD_KEY, String(now));
    (reload ?? (() => window.location.reload()))();
    return true;
  } catch {
    return false;
  }
}

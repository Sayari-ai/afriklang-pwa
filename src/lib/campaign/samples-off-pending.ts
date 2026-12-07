/**
 * "Accept without samples" (notice v4, owner 2026-12-07) is two calls: sign the account consent, then
 * turn samples off. When the second one fails (the network drops), the account step disappears on the
 * next reload (the consent is signed) and the choice would be lost. So the choice is kept on the phone
 * (localStorage, per signed-in user) until samples are off, and the app shell retries it
 * (useSamplesOffRetry in CampaignShell). Turning samples on or off in the menu replaces it: the
 * speaker's newest choice wins.
 */

const KEY = "afriklang.campaign.samplesOffPending.v1";
const MAX = 50;

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(s: Store | null): string[] {
  try {
    const v: unknown = JSON.parse(s?.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(s: Store | null, list: string[]) {
  try {
    s?.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // storage full or blocked: the step shows the failure and its retry button instead
  }
}

/** The speaker chose "Accept without samples": samples must go off, even if the call fails now. */
export function markSamplesOffPending(userId: string, s: Store | null = storage()) {
  write(s, [...read(s).filter((x) => x !== userId), userId]);
}

/** Samples are off, or the speaker made a newer choice. */
export function clearSamplesOffPending(userId: string, s: Store | null = storage()) {
  const list = read(s);
  if (list.includes(userId)) write(s, list.filter((x) => x !== userId));
}

export function samplesOffPending(userId: string, s: Store | null = storage()): boolean {
  return read(s).includes(userId);
}

/**
 * What the shell does with a pending choice, from the saved campaign list: samples already off (or
 * not offered) = nothing to send, forget it; still on = send "off" again.
 */
export function pendingSamplesAction(pending: boolean, samplesSigned: boolean | null): "none" | "clear" | "withdraw" {
  if (!pending) return "none";
  return samplesSigned ? "withdraw" : "clear";
}

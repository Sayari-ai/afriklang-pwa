import { isInAppBrowser } from "@/lib/campaign/in-app-browser";

/**
 * Which "how to allow the microphone" steps fit this phone. Speakers wrote in saying the
 * microphone stayed "blocked" after they changed a setting (contributor concerns, 2026-11): the
 * one-line message did not say where the switch is, nor that Android also has a switch for
 * Chrome itself, nor that an app opened inside WhatsApp or Facebook never gets the microphone.
 */
export type MicHelp = "inApp" | "android" | "ios" | "desktop";

export function micHelpFor(userAgent: string | null | undefined): MicHelp {
  const ua = userAgent ?? "";
  if (isInAppBrowser(ua)) return "inApp";
  if (/Android/i.test(ua)) return "android";
  // iPadOS 13+ reports itself as a Mac; touch points tell them apart where it matters.
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "desktop";
}

/**
 * The Google app's built-in browser on iPhone and iPad (user agent "GSA/…"). Its user agent has a
 * "Safari/" token, so `isInAppBrowser` does not count it: most speakers record from it without
 * trouble (Dec 2026: 65 speakers, 746 uploads in 30 days). On some phones its audio engine never
 * loads, and only then does the studio send the speaker to Safari.
 */
export function isGoogleAppOnIos(userAgent: string | null | undefined): boolean {
  const ua = userAgent ?? "";
  return /iPhone|iPad|iPod/.test(ua) && /\bGSA\//.test(ua);
}

/**
 * The recording did not start within this time after the countdown: the browser never answered
 * the microphone request (a prompt left open or hidden, or an in-app browser that never shows it),
 * or the audio pipeline hung. Without a limit the studio stayed on "Get ready…" for good.
 */
export const MIC_START_TIMEOUT_MS = 15_000;
/** After this long, the label says to answer the browser's microphone question. */
export const MIC_START_HINT_MS = 2_500;

/**
 * How many numbered steps the "microphone blocked" panel shows for each phone
 * (messages: campaign.studio.mic.steps.<help>.s1…sN). Replays (2026-11) showed speakers on a
 * blocked microphone tapping Record again and again: the paragraph of help in the red message
 * went unread, and Record only flashed the same error. The panel replaces Record until it works.
 */
export const MIC_BLOCKED_STEPS: Record<Exclude<MicHelp, "inApp">, number> = { android: 4, ios: 3, desktop: 4 };

"use client";

/**
 * A page from an older build of the app, in front of a newer server.
 *
 * The service worker serves a saved copy of a page when the network is slow or absent (APP-002),
 * so the app can open on a page made by an earlier deploy. Tapping a link in it then asks the
 * server (the new build) for the next page, and Next.js runs the new build's page code inside the
 * old page. Script files that both builds name the same way (a shared chunk number) are not loaded
 * again, so the new code misses what it needs and throws `l[e] is not a function` (PostHog, Dec
 * 2026: every occurrence was on a page of an older build). Next.js then loads the page in full and
 * the speaker carries on, after an error and a lost second.
 *
 * Here the shell asks the server which build it runs (/api/build). When it is another one, a tap
 * on a link of the app is left to the browser: a full page load, as after the error, without it.
 */

import { track } from "@/lib/analytics/events";

const BUILD = process.env.NEXT_PUBLIC_APP_BUILD ?? "";

/** Whether the server runs another build than this page. Unknown on either side: no. Pure. */
export function isStaleBuild(page: string, server: string | null | undefined): boolean {
  return Boolean(page && server && page !== server);
}

/** What a click carries, read from the event and its link. */
export type LinkClick = {
  button: number;
  modifier: boolean;
  href: string | null;
  target: string | null;
  download: boolean;
};

/**
 * The address the browser itself should load for this click, or null to leave the click to the
 * app (another site, a new tab, a download, a modified click, the same page or a #fragment). Pure.
 */
export function fullLoadTarget(click: LinkClick, here: string): string | null {
  if (click.button !== 0 || click.modifier || !click.href || click.download) return null;
  if (click.target && click.target !== "_self") return null;
  let url: URL;
  let current: URL;
  try {
    current = new URL(here);
    url = new URL(click.href, current);
  } catch {
    return null;
  }
  if (url.origin !== current.origin) return null;
  if (url.pathname === current.pathname && url.search === current.search) return null;
  return url.href;
}

let stale = false;
let checking = false;

/** Ask the server for its build, at most one question at a time. Once stale, stays stale. */
export async function checkBuild(): Promise<void> {
  if (stale || checking || !BUILD || typeof window === "undefined" || navigator.onLine === false) return;
  checking = true;
  try {
    const res = await fetch("/api/build", { cache: "no-store", headers: { Accept: "application/json" } });
    if (!res.ok) return;
    const body = (await res.json()) as { build?: unknown };
    const server = typeof body?.build === "string" ? body.build : null;
    if (isStaleBuild(BUILD, server)) {
      stale = true;
      track("stale_page_detected", { page_build: BUILD, server_build: server ?? "" });
    }
  } catch {
    // offline or an old server without /api/build: nothing known, nothing changes
  } finally {
    checking = false;
  }
}

/**
 * Capture-phase click listener on the document: on a stale page, a link of the app is followed by
 * the browser (the click never reaches Next's router, which would run the new build's code here).
 */
export function onStaleLinkClick(event: MouseEvent): void {
  if (!stale || event.defaultPrevented) return;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement)) return;
  const href = fullLoadTarget(
    {
      button: event.button,
      modifier: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
      href: link.getAttribute("href"),
      target: link.getAttribute("target"),
      download: link.hasAttribute("download"),
    },
    window.location.href,
  );
  if (!href) return;
  // No preventDefault: the browser follows the link itself.
  event.stopPropagation();
}

/** For tests only. */
export function resetStaleBuildForTests(value = false): void {
  stale = value;
  checking = false;
}

"use client";

/**
 * Frame of the speaker app: a brand header with the account button, the page, and two tabs
 * (Missions, History) once signed in. The studio takes the whole screen, without this frame.
 *
 * The shell also keeps the outbox sending in the background for the signed-in speaker, and says
 * when the phone is offline (screens then show the saved copy of their data).
 */

import { ClipboardList, CloudOff, History, LogOut, UserRound, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LocalePicker } from "@/components/locale-picker";
import { useSetAppLocale } from "@/hooks/use-set-app-locale";
import { isSupportedLocale } from "@/i18n/locales";
import { applyInvitationLocale } from "@/stores/app-locale";
import { signOutHere } from "@/lib/campaign/sign-out";
import { useCampaignList, useCampaignSession, useSavedCampaignList } from "@/lib/campaign/hooks";
import { useAppUpdate } from "@/lib/campaign/app-update";
import { measureClockSkew } from "@/lib/campaign/clock";
import { saveOfflinePages } from "@/lib/campaign/offline-pages";
import { checkBuild, onStaleLinkClick } from "@/lib/campaign/stale-build";
import { askPersistentStorage } from "@/lib/campaign/storage-safety";
import { useOutbox, useOutboxRunner } from "@/lib/campaign/outbox-client";
import { languageCodeOf } from "@/lib/campaign/profile-form";
import { identifyContributor, resetIdentity } from "@/lib/analytics/client";
import { signConsent, withdrawSamplesConsent } from "@/lib/campaign/api";
import { accountSamplesConsent } from "@/lib/campaign/samples-consent";
import { clearSamplesOffPending, pendingSamplesAction, samplesOffPending } from "@/lib/campaign/samples-off-pending";
import { safeExternalUrl } from "@/lib/security/safe-url";
import { ContactTeam } from "./ContactTeam";

const subscribeOnline = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine !== false, () => true);

export function CampaignShell({ children }: { children: ReactNode }) {
  const session = useCampaignSession();
  const pathname = usePathname() ?? "";
  const userId = session.status === "signedIn" ? session.userId : null;
  useOutboxRunner(userId);
  useSamplesOffRetry(userId);
  useOfflinePages();
  useStaleBuildGuard();
  useInvitationLocale(/^\/campaign\/[^/]+\/studio/.test(pathname));
  useAnalyticsIdentity(session.status);
  // Signed in: ask for storage the browser will not clear by itself (APP-007).
  useEffect(() => {
    if (userId) void askPersistentStorage();
  }, [userId]);

  // The studio is a full-screen, focused space.
  if (/^\/campaign\/[^/]+\/studio/.test(pathname)) return <>{children}</>;
  return <Frame signedIn={session.status === "signedIn"} email={session.status === "signedIn" ? session.email : null}>{children}</Frame>;
}

/**
 * The app opens in the language of the speaker's invitation (and consent) rather than the phone's,
 * unless they chose a language in the app (APP-029). Never switched inside the studio.
 */
function useInvitationLocale(inStudio: boolean) {
  const list = useCampaignList();
  const current = useLocale();
  const router = useRouter();
  const wanted = list.state === "ready" ? list.data.contributor.locale : null;
  useEffect(() => {
    if (inStudio || !wanted || !isSupportedLocale(wanted)) return;
    if (applyInvitationLocale(wanted, current)) router.refresh();
  }, [wanted, current, inStudio, router]);
}

/**
 * Analytics identity: the contributor id once the bridge has answered, with the role, native
 * language code and app locale only (never a name, email or phone). Forgotten when signed out
 * (here, in another tab, or by an expired session).
 */
function useAnalyticsIdentity(status: ReturnType<typeof useCampaignSession>["status"]) {
  const list = useCampaignList();
  const locale = useLocale();
  const contributor = list.state === "ready" ? list.data.contributor : null;
  const contributorId = contributor?.contributor_id ?? null;
  const nativeLanguage = contributor ? (languageCodeOf(contributor.profile.values?.nativeLanguage) ?? languageCodeOf(contributor.first_language?.code)) : null;
  useEffect(() => {
    if (status === "signedOut") resetIdentity();
    else if (status === "signedIn" && contributorId) identifyContributor(contributorId, { role: "speaker", native_language: nativeLanguage, app_locale: locale });
  }, [status, contributorId, nativeLanguage, locale]);
}

/**
 * A page saved by an older build (served by the service worker) loads the next page in full
 * rather than through the router (stale-build.ts). Asked on open, on coming back online and on
 * coming back to the foreground (an installed app stays open for days).
 */
function useStaleBuildGuard() {
  const online = useOnline();
  useEffect(() => {
    if (online) void checkBuild();
  }, [online]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void checkBuild();
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("click", onStaleLinkClick, true);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("click", onStaleLinkClick, true);
    };
  }, []);
}

/** Keep the speaker's pages saved on the phone so the app opens offline (offline-pages.ts). */
function useOfflinePages() {
  const list = useCampaignList();
  const online = useOnline();
  // Pages are rendered in one language: a language change saves them again (APP2-29).
  const locale = useLocale();
  // The phone's clock against the server's, for pool leases (clock.ts; at most every few hours).
  useEffect(() => {
    if (online) void measureClockSkew();
  }, [online]);
  const ids = list.state === "ready" ? list.data.campaigns.map((c) => c.campaign_id).join("\n") : null;
  useEffect(() => {
    if (ids === null || !online) return;
    // After the page has settled: never compete with what the speaker is loading.
    const t = setTimeout(() => void saveOfflinePages(ids ? ids.split("\n") : [], locale), 3000);
    return () => clearTimeout(t);
  }, [ids, online, locale]);
}

function Frame({ children, signedIn, email }: { children: ReactNode; signedIn: boolean; email: string | null }) {
  const t = useTranslations("campaign.home.shell");
  const pathname = usePathname() ?? "";
  const online = useOnline();
  // Offered here only, never in the studio, and not while a take is being sent (APP-022).
  const update = useAppUpdate();
  const box = useOutbox();
  const [account, setAccount] = useState(false);
  // The phone's Back button closes the sheet, not the page (APP-02): opening it adds a history
  // entry (same address; Next keeps its own state in it), Back removes it, and closing it in any
  // other way removes it too, so no dead entry is left behind.
  const closing = useRef(false);
  const openAccount = () => {
    closing.current = false;
    try {
      window.history.pushState({ afkAccountSheet: true }, "");
    } catch {
      // no entry: Back then leaves the page, as before
    }
    setAccount(true);
  };
  const closeAccount = () => {
    // Once: a second tap before Back has landed would leave the page.
    if (closing.current) return;
    closing.current = true;
    if ((window.history.state as { afkAccountSheet?: boolean } | null)?.afkAccountSheet) window.history.back();
    else setAccount(false);
  };
  useEffect(() => {
    if (!account) return;
    const onPop = () => setAccount(false);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [account]);
  const tabs = [
    { href: "/campaign", label: t("missions"), Icon: ClipboardList, active: pathname === "/campaign" || (/^\/campaign\/[^/]+/.test(pathname) && !pathname.startsWith("/campaign/history")) },
    { href: "/campaign/history", label: t("history"), Icon: History, active: pathname.startsWith("/campaign/history") },
  ];

  return (
    <div className="flex h-dvh flex-col bg-slate-100 text-slate-900">
      <header className="flex items-center justify-between gap-3 bg-primary px-4 pt-[max(env(safe-area-inset-top),10px)] pb-3 text-white">
        <Link href="/campaign" className="flex items-center gap-2 font-black tracking-tight">
          <Image src="/icons/Logo.svg" alt="" width={28} height={28} className="rounded-lg bg-white p-0.5" />
          <span>Afriklang</span>
        </Link>
        {signedIn ? (
          <button type="button" onClick={openAccount} aria-label={t("account")} aria-haspopup="dialog" className="grid size-10 place-items-center rounded-full bg-white/15 hover:bg-white/25">
            <UserRound size={20} aria-hidden />
          </button>
        ) : (
          // Before sign-in the account sheet is not there: the language can still be switched (N-20).
          <LanguageToggle />
        )}
      </header>
      {update.ready && online && !box.activeId ? (
        <div role="status" className="flex items-center justify-center gap-3 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary">
          <span>{t("update")}</span>
          <button type="button" onClick={update.apply} className="min-h-8 rounded-full bg-primary px-3 font-bold text-white">
            {t("updateRestart")}
          </button>
        </div>
      ) : null}
      {!online ? (
        <p role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-1.5 text-xs font-semibold text-amber-900">
          <CloudOff size={14} aria-hidden /> {t("offline")}
        </p>
      ) : null}
      {/* The app's root frame clips overflow, so this area scrolls itself. */}
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-6">{children}</div>
      </main>
      {signedIn ? (
        <nav aria-label={t("missions")} className="border-t border-slate-200 bg-white px-6 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)]">
          <ul className="flex justify-around">
            {tabs.map(({ href, label, Icon, active }) => (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-12 min-w-24 flex-col items-center justify-center rounded-xl px-3 text-xs font-bold ${active ? "text-primary" : "text-slate-500"}`}>
                  <span className={`mb-0.5 grid h-7 w-14 place-items-center rounded-full transition-colors ${active ? "bg-primary/10" : ""}`}>
                    <Icon size={20} strokeWidth={active ? 2.6 : 2} aria-hidden />
                  </span>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {account ? <AccountSheet email={email} onClose={closeAccount} /> : null}
    </div>
  );
}

/** English / Français in one tap, for the screens before sign-in. */
function LanguageToggle() {
  const locale = useLocale();
  const setLocale = useSetAppLocale();
  const other = locale === "fr" ? "en" : "fr";
  return (
    <button type="button" onClick={() => setLocale(other)} lang={other} className="min-h-10 rounded-full bg-white/15 px-4 text-sm font-bold hover:bg-white/25">
      {other === "fr" ? "Français" : "English"}
    </button>
  );
}

function AccountSheet({ email, onClose }: { email: string | null; onClose: () => void }) {
  const t = useTranslations("campaign.home.shell");
  const session = useCampaignSession();
  const userId = session.status === "signedIn" ? session.userId : null;
  const list = useCampaignList();
  const box = useOutbox();
  const closeRef = useRef<HTMLButtonElement>(null);
  const speakerId = list.state === "ready" ? list.data.contributor.speaker_id : null;

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // A modal: focus moves in, Tab stays inside, Escape closes, and focus returns to the account
  // button on close (APP-027).
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCloseRef.current();
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.hasAttribute("disabled"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
    // Once per opening: the parent re-renders (network, outbox) must not move the focus.
  }, []);

  function leave() {
    // This person's takes only (APP-025): another account's takes are not theirs to worry about.
    const waiting = box.items.filter((i) => i.userId === userId).length;
    if (waiting > 0 && !window.confirm(t("signOutPending", { n: waiting }))) return;
    void signOutHere(userId).finally(() => window.location.assign("/campaign"));
  }

  return (
    // Never taller than the screen (APP-02): the title and Close stay at the top, the rest scrolls,
    // and a strip of the page stays above it to tap away.
    <div className="fixed inset-0 z-40 mx-auto flex max-w-[480px] items-end bg-black/50 pt-[max(env(safe-area-inset-top),24px)]" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="acct-title" onClick={(e) => e.stopPropagation()} className="afk-pop flex max-h-full w-full flex-col rounded-t-3xl bg-primary text-white">
        <div className="flex shrink-0 items-center justify-between px-5 pt-4 pb-3">
          <h2 id="acct-title" className="text-lg font-black">{t("account")}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("close")} className="grid size-11 place-items-center rounded-full bg-white/15">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-[max(env(safe-area-inset-bottom),20px)]">
        {speakerId ? (
          <div className="mb-4 rounded-2xl bg-white/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/70">{t("speakerId")}</p>
            <p className="font-mono text-2xl font-bold tracking-wide">{speakerId}</p>
            <p className="mt-1 text-xs text-white/75">{t("speakerIdHelp")}</p>
          </div>
        ) : null}
        {email ? <p className="mb-4 text-sm text-white/85">{t("signedInAs", { email })}</p> : null}
        {/* The account consent: no button for it, but always a way (APP2-09). */}
        <SamplesToggle />
        <ContactTeam lead={t("withdrawAccount")} tone="dark" className="mb-4 text-white/85" />
        <p className="mb-2 text-sm font-semibold">{t("language")}</p>
        <LocalePicker className="mb-6" />
        <button type="button" onClick={leave} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white font-bold text-primary">
          <LogOut size={18} aria-hidden /> {t("signOut")}
        </button>
        </div>
      </div>
    </div>
  );
}

/**
 * "Accept without samples" whose "off" call failed (samples-off-pending.ts): sent again whenever the
 * saved campaign list changes (a reload, the network back), until the list says samples are off.
 */
function useSamplesOffRetry(userId: string | null) {
  const list = useSavedCampaignList();
  const sending = useRef(false);
  const offer = list.state === "ready" ? accountSamplesConsent(list.data.campaigns) : null;
  const signed = offer ? offer.signed : list.state === "ready" ? false : null;
  const reload = list.reload;
  useEffect(() => {
    if (!userId || signed === null || sending.current) return;
    const action = pendingSamplesAction(samplesOffPending(userId), signed);
    if (action === "clear") clearSamplesOffPending(userId);
    if (action !== "withdraw") return;
    sending.current = true;
    void withdrawSamplesConsent()
      .then((res) => {
        if (res.ok) {
          clearSamplesOffPending(userId);
          reload();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        sending.current = false;
      });
  }, [userId, signed, reload]);
}

/**
 * "Recordings as samples: On/Off" (decision A): signs or withdraws the samples consent (part of joining
 * since notice v4, 2026-12-07, and still the speaker's to turn off).
 * Shown only when the dashboard offers it. Never affects recording or uploads.
 */
function SamplesToggle() {
  const t = useTranslations("campaign.home.shell.samples");
  const locale = useLocale() === "fr" ? "fr" : "en";
  const list = useCampaignList();
  const session = useCampaignSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const offer = list.state === "ready" ? accountSamplesConsent(list.data.campaigns) : null;
  if (!offer) return null;
  const textUrl = safeExternalUrl(offer.textUrl);
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    // The speaker's newest choice wins over a pending "Accept without samples".
    if (session.status === "signedIn") clearSamplesOffPending(session.userId);
    const res = offer.signed ? await withdrawSamplesConsent() : await signConsent({ type: "samples", campaignId: offer.campaignId, version: offer.version, locale });
    if (res.ok) list.reload();
    else setFailed(true);
    setBusy(false);
  };
  return (
    <div className="mb-4 rounded-2xl bg-white/10 p-4">
      <div className="flex items-center justify-between gap-3">
        <span id="samples-label" className="text-sm font-semibold">{t("label")}</span>
        <button
          type="button"
          role="switch"
          aria-checked={offer.signed}
          aria-labelledby="samples-label"
          onClick={() => void toggle()}
          disabled={busy}
          className={`min-h-11 min-w-20 rounded-full px-4 text-sm font-bold disabled:opacity-60 ${offer.signed ? "bg-white text-primary" : "bg-white/15 text-white"}`}
        >
          {offer.signed ? t("on") : t("off")}
        </button>
      </div>
      <p className="mt-1 text-xs text-white/75">{t("help")}</p>
      {textUrl ? (
        <a href={textUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-white underline underline-offset-2">
          {t("read")}
        </a>
      ) : null}
      {failed ? <p role="alert" className="mt-1 text-xs font-semibold text-amber-200">{t("failed")}</p> : null}
    </div>
  );
}

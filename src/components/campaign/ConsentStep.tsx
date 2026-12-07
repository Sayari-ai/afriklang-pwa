"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { signConsent, withdrawSamplesConsent } from "@/lib/campaign/api";
import { offersSamplesBox, samplesConsentOf, samplesPartOfJoining, showsSamplesWithAccount } from "@/lib/campaign/samples-consent";
import { track } from "@/lib/analytics/events";
import { languageInText } from "@/lib/campaign/language-name";
import { clearWithdrawn } from "@/lib/campaign/withdrawals";
import { useCampaignSession } from "@/lib/campaign/hooks";
import { clearSamplesOffPending, markSamplesOffPending } from "@/lib/campaign/samples-off-pending";
import { isQualification, type CampaignCard, type CampaignFailure } from "@/lib/campaign/types";
import { safeExternalUrl } from "@/lib/security/safe-url";
import { FailureMessage, Notice, buttonPrimary } from "./CampaignHubParts";
import { ContactTeam } from "./ContactTeam";

/** `onChanged`: the text changed before it was signed (nothing was signed): reload only (APP2-15). */
type Props = { type: "account" | "campaign"; card: CampaignCard; onSigned: () => void; onChanged: () => void };

export function ConsentStep({ type, card, onSigned, onChanged }: Props) {
  const t = useTranslations("campaign.flow.consent");
  const tq = useTranslations("campaign.home.qualification");
  const locale = useLocale() === "fr" ? "fr" : "en";
  const id = useId();
  const session = useCampaignSession();
  const userId = session.status === "signedIn" ? session.userId : null;
  const consent = card.consents[type];
  // The address is typed by an admin on the dashboard: only http(s) may become a link.
  // The text in the language the speaker reads the app in (the locale recorded on signing).
  const textUrl = safeExternalUrl(consent.text_urls?.[locale] ?? consent.text_url);
  const [agreed, setAgreed] = useState(false);
  // The optional samples consent (decision A): unticked, never needed to go on.
  const samplesOffer = offersSamplesBox(type, card) ? samplesConsentOf(card) : null;
  const samplesUrl = safeExternalUrl(samplesOffer?.textUrl ?? null);
  // Part of joining (notice v4): the account consent says it; the dashboard records it on signing.
  const samplesWithAccount = showsSamplesWithAccount(type, card);
  // Recorded by notice (owner 2026-12-07: email, 24 hours to refuse): the dashboard asks once to confirm.
  const confirming = type === "account" && consent.confirm_due === true;
  const [samples, setSamples] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // a second tap before the re-render must not sign twice
  const [failure, setFailure] = useState<CampaignFailure | null>(null);
  const [changed, setChanged] = useState(false);

  const version = consent.required_version;
  const topic = card.topic.sub_domain ? `${card.topic.domain}, ${card.topic.sub_domain}` : card.topic.domain;

  /** `withoutSamples`: Accept without samples (part of joining): sign, then turn samples off. */
  async function sign(withoutSamples = false) {
    if (!version || !agreed || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    // The choice outlives this screen: kept on the phone until samples are off (the shell retries).
    if (userId && type === "account" && samplesWithAccount) {
      if (withoutSamples) markSamplesOffPending(userId);
      else clearSamplesOffPending(userId);
    }
    try {
      const res = await signConsent({ type, campaignId: type === "campaign" ? card.campaign_id : undefined, version, locale });
      if (res.ok) {
        // Takes held since a withdrawal from this app may go again.
        if (type === "campaign") clearWithdrawn(card.campaign_id);
        // Ticked: sign the samples consent too. Best effort: a failure never holds the speaker
        // back (the account menu offers the choice again).
        if (samples && samplesOffer) await signConsent({ type: "samples", campaignId: card.campaign_id, version: samplesOffer.version, locale }).catch(() => undefined);
        // Accepted without samples: the account consent is recorded; samples go off (signing again is
        // harmless, so a failure here is shown and the speaker can press the button again).
        if (withoutSamples) {
          const off = await withdrawSamplesConsent();
          if (!off.ok) return setFailure(off);
          if (userId) clearSamplesOffPending(userId);
        }
        track("consent_signed", type === "campaign" ? { kind: type, campaign_kind: card.kind ?? "collection" } : { kind: type, ...(withoutSamples ? { samples: "off" } : {}), ...(confirming ? { confirm: true } : {}) });
        return onSigned();
      }
      if (res.code === "consent_version_changed") {
        setChanged(true);
        setAgreed(false);
        onChanged(); // reload so the new text and version appear; nothing was signed
      } else setFailure(res);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t(confirming ? "confirmTitle" : type === "account" ? "accountTitle" : "campaignTitle")}</h1>
      {confirming ? <p className="text-base text-slate-700">{t("confirmLead")}</p> : null}
      {changed ? <Notice tone="warn"><p role="status">{t("changed")}</p></Notice> : null}
      {version === null ? (
        <Notice tone="warn">
          <div role="alert">
            <ContactTeam lead={t("notConfigured")} />
          </div>
        </Notice>
      ) : (
        <>
          <p className="text-base text-slate-700">{type === "account"
              ? t("accountSummary")
              : isQualification(card)
                ? t(samplesPartOfJoining(card) ? "testSummarySamples" : "testSummary", { language: languageInText(card.language.name, locale) })
                : topic
                  ? t("campaignSummary", { code: card.code, topic })
                  : t("campaignSummaryNoTopic", { code: card.code })}</p>
          {/* Its own line, the consent sentence untouched: the test is not paid (APP-06). */}
          {type === "campaign" && isQualification(card) ? <p className="text-base font-semibold text-slate-800">{tq("unpaid", { language: languageInText(card.language.name, locale) })}</p> : null}
          {textUrl ? (
            <a
              href={textUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-primary px-4 py-3 text-center text-base font-bold text-primary"
            >
              {t("readText")} <span className="ml-1 text-xs font-normal">{t("opensNewTab")}</span>
            </a>
          ) : (
            <div role="alert" className="text-amber-800">
              <ContactTeam lead={t("noLink")} />
            </div>
          )}
          <label htmlFor={`${id}-agree`} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-300 px-3 py-2">
            <input id={`${id}-agree`} type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="size-6 shrink-0 accent-primary" />
            <span className="text-base font-semibold text-slate-900">{t("agree")}</span>
          </label>
          {samplesWithAccount ? <p className="text-sm text-slate-700">{t("samplesWithAccount")}</p> : null}
          {samplesWithAccount ? <p className="text-sm text-slate-700">{t("refuseByEmail")}</p> : null}
          {samplesOffer ? (
            <div className="space-y-1">
              <label htmlFor={`${id}-samples`} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-3 py-2">
                <input id={`${id}-samples`} type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} className="size-6 shrink-0 accent-primary" />
                <span className="text-sm text-slate-800">{t("samplesOptIn")}</span>
              </label>
              {samplesUrl ? (
                <a href={samplesUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2">
                  {t("samplesText")} <span className="ml-1 text-xs font-normal">{t("opensNewTab")}</span>
                </a>
              ) : null}
            </div>
          ) : null}
          {failure ? <FailureMessage failure={failure} /> : null}
          <button type="button" onClick={() => sign()} disabled={!agreed || busy || !textUrl} aria-describedby={!agreed && textUrl ? `${id}-hint` : undefined} className={buttonPrimary}>
            {busy ? t("signing") : t(samplesWithAccount ? "accept" : "sign")}
          </button>
          {samplesWithAccount ? (
            <button type="button" onClick={() => sign(true)} disabled={!agreed || busy || !textUrl} aria-describedby={!agreed && textUrl ? `${id}-hint` : undefined} className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-slate-300 px-4 py-3 text-center text-base font-bold text-slate-800 disabled:opacity-50">
              {t("acceptWithoutSamples")}
            </button>
          ) : null}
          {!agreed && textUrl ? <p id={`${id}-hint`} className="text-sm text-slate-600">{t("agreeFirst")}</p> : null}
        </>
      )}
    </section>
  );
}

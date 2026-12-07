/**
 * The samples consent (decision A, SAY2-32): "my test recordings may be played as samples to
 * prospective customers". Never required: nothing here ever blocks recording or uploads. Pure: the
 * screens call the bridge.
 * Since 2026-12-07 (owner decision, contributor notice v4) the dashboard may mark it part of joining
 * (`part_of_joining`): accepting the account consent records it on the dashboard, so the app shows no
 * opt-in box, only a line on the account consent and the On/Off toggle in the menu.
 */

import type { CampaignCard } from "./types";

export type SamplesConsent = { campaignId: string; version: string; textUrl: string | null; signed: boolean; partOfJoining: boolean };

/** The card's samples consent when the dashboard offers one (a version), else null. */
export function samplesConsentOf(card: Pick<CampaignCard, "campaign_id" | "samples_consent">): SamplesConsent | null {
  const s = card.samples_consent;
  if (!s || typeof s !== "object" || typeof s.version !== "string" || !s.version.trim()) return null;
  return { campaignId: card.campaign_id, version: s.version, textUrl: typeof s.text_url === "string" && s.text_url ? s.text_url : null, signed: s.signed === true, partOfJoining: s.part_of_joining === true };
}

/** The speaker's samples consent across their cards (one account-wide choice): the first card that offers it. */
export function accountSamplesConsent(cards: readonly Pick<CampaignCard, "campaign_id" | "samples_consent">[]): SamplesConsent | null {
  for (const c of cards) {
    const s = samplesConsentOf(c);
    if (s) return s;
  }
  return null;
}

/** Whether a consent step offers the optional samples box: the campaign step, an offered, opt-in and unsigned samples consent. */
export function offersSamplesBox(type: "account" | "campaign", card: Pick<CampaignCard, "campaign_id" | "samples_consent">): boolean {
  const s = samplesConsentOf(card);
  return type === "campaign" && s !== null && !s.signed && !s.partOfJoining;
}

/** Whether the account consent step says that joining includes samples (part of joining, notice v4). */
export function showsSamplesWithAccount(type: "account" | "campaign", card: Pick<CampaignCard, "campaign_id" | "samples_consent">): boolean {
  return type === "account" && samplesConsentOf(card)?.partOfJoining === true;
}

/** Whether the dashboard marks the samples consent part of joining (notice v4): the test summary then says test recordings may be listening samples. */
export function samplesPartOfJoining(card: Pick<CampaignCard, "campaign_id" | "samples_consent">): boolean {
  return samplesConsentOf(card)?.partOfJoining === true;
}

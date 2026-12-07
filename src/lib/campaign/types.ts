/** Shapes the dashboard's campaign bridge returns (docs/CAMPAIGN_BRIDGE_CONTRACT.md in afriklang-landing-page). */

export type SpeechType = "read" | "spontaneous" | "conversational";
export type NextStep = "profile" | "blocked" | "account_consent" | "campaign_consent" | "paused" | "ready" | "closed";

export type ProfileValues = {
  nativeLanguage: string | null;
  variety: string | null;
  country: string | null;
  region: string | null;
  gender: string | null;
  ageBand: string | null;
  device: string | null;
};

export type ContributorView = {
  contributor_id: string;
  speaker_id: string | null;
  locale: "en" | "fr";
  profile: { complete: boolean; missing: string[]; values: ProfileValues | null };
  /**
   * The language the applicant marked as their first one on the application form: prefills the
   * native language of the profile. Optional: an older dashboard does not send it; null when the
   * contributor applied before the form asked.
   */
  first_language?: { code: string | null; name: string } | null;
  /**
   * The sex the applicant gave on the application form, the profile's values: prefills the
   * profile's gender when none is stored (the field stays visible and editable). Optional: an
   * older dashboard does not send it; null when the form did not ask or the applicant did not say.
   */
  gender?: "female" | "male" | null;
  /**
   * The global track's country lock (2 Dec): the ISO 3166-1 alpha-2 country of the locale the
   * contributor signed up for. Always null since dashboard 0119 (3 Dec): a locale's country is
   * where they grew up, and the country they live in is free. When set (an older dashboard), the
   * profile's country is that one, shown read-only. Optional.
   */
  locked_country?: string | null;
  /**
   * Global track (dashboard 0119): ISO 3166-1 alpha-2 of where they grew up speaking their
   * locale, the accent's origin (en-GH: Ghana), wherever they live now. Optional; null on the
   * African track. Display only.
   */
  origin_country?: string | null;
  /**
   * Global track: whole years lived outside origin_country, null when they live there or it is
   * not known. Goes into each take's metadata (speaker.years_abroad). Optional.
   */
  years_abroad?: number | null;
};

/**
 * How work reaches the speaker. "planned": every mission is assigned up front. "pool": the speaker
 * draws small leased batches (missions/draw). A card from a dashboard older than pool dispatch has
 * no `dispatch`: it is planned.
 */
export type Dispatch = "planned" | "pool";

/**
 * Pay per hour of accepted audio. `accepted`: count of accepted takes (kept for compatibility);
 * `accepted_s`: their payable seconds; `pending_s`: seconds submitted but not reviewed yet.
 */
export type Rewards = { accepted: number; accepted_s?: number; pending_s?: number };

/**
 * `text_url`: the text in the contributor's language as the dashboard stores it. `text_urls`: the
 * text in every language it exists in (newer dashboards), so the app opens the one the speaker
 * reads the app in, the locale it records with the signature (M-16).
 */
/** The card's `qc_limits`, as the dashboard sends them (Sayari's GET /api/campaign-audio/qc-limits). */
export type QcLimitsView = { min_snr_db: number; max_background_noise_db: number; max_clipping_ratio: number; max_silence_ratio: number };

/** `confirm_due` (account only): recorded by notice (owner 2026-12-07); the app asks once to confirm. */
export type ConsentView = { required_version: string | null; signed: boolean; signed_version: string | null; text_url: string | null; text_urls?: Record<string, string> | null; confirm_due?: boolean | null };

export type CampaignCard = {
  assignment_id: string;
  campaign_id: string;
  code: string;
  title: string;
  status: string;
  /**
   * `varieties`: the varieties the campaign is for (a declared variety outside them pauses the
   * campaign until the team checks; none: any). A qualification test accepts any variety.
   * `known_varieties`: every variety of the language the dashboard knows, the form's suggestions.
   * Optional: an older dashboard does not send it (the form then suggests `varieties`).
   * `standard_variety`: the language's standard, offered first as "Standard / I don't know"
   * (the variety referential). Null or absent: none set, or an older dashboard.
   */
  language: { code: string; name: string; varieties: string[]; known_varieties?: string[]; standard_variety?: string | null };
  topic: { domain: string; sub_domain: string | null };
  deadline: string | null;
  dispatch?: Dispatch;
  /** Pool campaigns: draw again when the speaker holds fewer open missions than this. */
  refill_below?: number | null;
  /** Pool campaigns: `total` is what the speaker has drawn so far, not a fixed plan. */
  progress: { total: number; todo: number; submitted: number; accepted: number; rejected: number };
  rewards?: Rewards;
  next_step: NextStep;
  blocked_reason: string | null;
  consents: { account: ConsentView; campaign: ConsentView };
  instructions: {
    /**
     * `mic_distance_cm`: the campaign spec's distances as the dashboard sends them, `[from, to]` cm
     * for reading (speaking freely follows it) and for conversations. Optional; read it through
     * `micDistance` / `campaignMicDistance` (view.ts).
     */
    recording: { min_level_dbfs: number; silence_margin_s: number; background?: string; mic_distance_cm?: { read?: [number, number]; conversational?: [number, number] } | null; [k: string]: unknown };
    speech_types: { type: SpeechType; duration_min_s: number; duration_max_s: number; missions_per_session?: { min: number; max: number } | null }[];
  };
  partner: { speaker_id: string | null; ready: boolean } | null;
  /**
   * Sayari's live QC limits, through the dashboard (decision B). Optional: an older dashboard does
   * not send them, and the app then uses its own copy of Sayari's defaults (SAYARI_QC).
   */
  qc_limits?: QcLimitsView | null;
  /**
   * The optional consent to play the speaker's recordings as samples to prospective customers
   * (decision A). Present only when the dashboard has an active version; never required, never
   * blocks recording. `signed`: this speaker has a live signature of that version.
   * `part_of_joining` (owner 2026-12-07, contributor notice v4): test recordings as samples come with the
   * account consent; no separate box, the account menu toggle stays.
   */
  samples_consent?: { version: string; text_url: string | null; signed: boolean; part_of_joining?: boolean } | null;
  /** "qualification": the speaker's qualification test in this language (not paid; no redo once sent). Absent from older dashboards: a collection campaign. */
  kind?: "collection" | "qualification";
  /** Qualification campaigns only: the current attempt. */
  qualification?: QualificationView | null;
};

/**
 * A qualification test attempt. `stage`: recording (record the prompts; a take refused by the
 * automatic checks comes back to record again), in_review (everything sent, being listened to),
 * decided, cancelled. `retry_after` (YYYY-MM-DD) after "not_eligible".
 */
export type QualificationView = {
  attempt_no: number;
  stage: "recording" | "in_review" | "decided" | "cancelled";
  decision: "eligible" | "retry" | "not_eligible" | null;
  accepted: number | null;
  total: number;
  retry_after: string | null;
  /** The variety the test is for (the attempt's): labels the test audio. Optional: an older dashboard does not send it. */
  variety?: string | null;
};

export const isQualification = (c: Pick<CampaignCard, "kind">) => c.kind === "qualification";

export type Mission = {
  mission_id: string;
  code: string;
  type: SpeechType;
  position: number;
  status: "todo" | "submitted" | "accepted" | "rejected";
  rejection_reason: string | null;
  /** What the automatic check measured when it refused the last take (A12). Optional: an older dashboard does not send it; null for a reviewer's own decision. */
  rejection_detail?: RejectDetail | null;
  prompt: { id: string; text_or_topic: string; category: string | null };
  duration_s: { min: number | null; max: number | null };
  partner_speaker_id: string | null;
  partner_ready: boolean;
  recording: { status: "uploaded" | "pre_annotated" | "accepted" | "rejected"; rejection_reason: string | null; rejection_detail?: RejectDetail | null } | null;
  /** Pool missions: record and submit before then, or the mission goes back to the pool. Null (or absent) when planned. */
  lease_until?: string | null;
};

/** Why a draw added nothing: not an error, a state to show. */
export type PoolStatus = "ok" | "cell_full" | "campaign_full" | "speaker_cap" | "quality_hold";

export type PoolView = {
  status: PoolStatus;
  /** Open missions the speaker now holds. */
  open: number;
  refill_below: number;
  /** When the earliest open lease ends; null with nothing open. */
  lease_until: string | null;
  /** cell_full / campaign_full: the speaker's other campaigns where a draw would succeed now. */
  elsewhere?: { campaign_id: string; title: string; code: string | null }[];
};

export type ProfileInput = {
  native_language: string;
  variety: string;
  country: string;
  region: string;
  gender: string;
  age_band: string;
  device: string;
};

/** The metadata of a take, sent after its audio was uploaded. */
export type RecordingMetadata = {
  format: "wav";
  sample_rate: number;
  channels: number;
  duration_s: number;
  level_dbfs: number;
  source_sha256: string;
  peak_dbfs?: number;
  silence_before_s?: number;
  silence_after_s?: number;
  device?: string;
  sayari_recording_id?: string;
};

export type CampaignErrorCode =
  | "invalid_input"
  | "not_linked"
  | "not_assigned"
  | "invalid_link"
  | "link_expired"
  | "campaign_closed"
  | "email_unverified"
  | "email_mismatch"
  | "account_conflict"
  | "consent_version_changed"
  | "already_submitted"
  | "recording_rejected"
  | "profile_incomplete"
  | "blocked"
  | "account_consent"
  | "campaign_consent"
  | "partner_consent"
  | "campaign_paused"
  | "campaign_not_open"
  /** The same file was already sent for another prompt: record this one again. */
  | "duplicate_audio"
  /** A qualification test no longer takes recordings (being reviewed, decided or cancelled). */
  | "test_closed"
  | "server_error"
  // from the Edge Function / network
  | "unauthorized"
  | "bridge_unreachable"
  | "bridge_error"
  | "network"
  | "offline"
  | "timeout"
  | "misconfigured"
  | "conflict"
  | "rate_limited"
  /** The backend has no such call yet (an Edge Function or a dashboard older than the app). */
  | "unsupported"
  | "unknown";

/** The dashboard's rejection reasons (REJECTION_REASONS there). */
export const REJECTION_REASONS = ["level", "duration", "silence", "variety", "banned_topic", "reading_gap", "speaker_balance", "other"] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

// Mirror of the dashboard's src/lib/qualification/reject-detail.ts; keep in sync (auto-recruitment plan, 03 §7).
export const REJECT_CHECKS = [
  "too_short", // duration below the limit (s)
  "too_long", // duration above the limit (s)
  "low_snr", // voice not loud enough above the background (dB)
  "background_noise", // background noise level too high (dBFS)
  "clipping", // share of saturated samples (ratio 0–1)
  "long_silence", // share of silence between first and last word (ratio 0–1)
  "wrong_format", // not 16 kHz mono 16-bit PCM, or more than one channel (dashboard submit check)
  "processing_failed", // Sayari could not process the file
] as const;
export type RejectCheck = (typeof REJECT_CHECKS)[number];
/** What an automatic check measured when it refused a take, and the limit in force at that moment. */
export type RejectDetail = {
  check: RejectCheck;
  measured: number | null; // in `unit`; null for wrong_format / processing_failed
  limit: number | null; // the limit in force when the check ran
  unit: "s" | "dB" | "dBFS" | "ratio" | null;
  bound: "min" | "max" | null; // measured must be >= limit (min) or <= limit (max)
};

export type CampaignFailure = {
  ok: false;
  status: number;
  code: CampaignErrorCode;
  message: string;
  nextStep?: NextStep;
  reason?: RejectionReason;
  /** `recording_rejected` only: what the submit check measured (A15). Absent from an older dashboard. */
  detail?: RejectDetail;
  retryAfterS?: number;
  /** Per-field problems of a 400 (Edge Function or dashboard), keyed by the body field name, e.g. "variety" or "recording.duration_s". */
  fieldErrors?: Record<string, string>;
};
export type CampaignResult<T> = { ok: true; data: T } | CampaignFailure;

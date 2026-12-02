import { describe, expect, it } from "vitest";
import { AFRICAN_COUNTRIES, ALL_COUNTRIES, canAddVarieties, isStandardVariety, countryOptions, firstLanguageChoices, formNativeLanguage, guessDevice, initialValues, languageCodeOf, languageDisplayName, lockedCountryOf, matchVariety, nativeLanguageFallback, outsideTargets, profileErrorsFromServer, suggestVarieties, validateProfile, varietyChoices, varietyKey, type ProfileValues } from "./profile-form";

const ok: ProfileValues = { native_language: "wol", variety: "Baol-Baol", country: "SN", region: " Thiès ", gender: "female", age_band: "30-44", device: "Android" };
const varieties = ["Baol-Baol", "Saloum-Saloum"];

describe("validateProfile", () => {
  it("trims and accepts a complete profile", () => {
    const r = validateProfile(ok, varieties);
    expect(r.errors).toEqual({});
    expect(r.input?.region).toBe("Thiès");
  });
  it("flags empty and unknown values per field", () => {
    const r = validateProfile({ ...ok, variety: "  ", country: "", region: "  ", gender: "undisclosed", age_band: "10-17" }, varieties);
    expect(r.input).toBeNull();
    expect(r.errors).toEqual({ variety: "required", country: "required", region: "required", gender: "invalid", age_band: "invalid" });
  });
  it("limits free text", () => {
    expect(validateProfile({ ...ok, device: "x".repeat(81) }, varieties).errors.device).toBe("tooLong");
    expect(validateProfile({ ...ok, device: "x".repeat(80) }, varieties).errors.device).toBeUndefined();
  });
});

describe("variety", () => {
  it("accepts a variety no list has yet, tidied", () => {
    const r = validateProfile({ ...ok, variety: "  Ndiambour   Wolof " }, varieties);
    expect(r.errors).toEqual({});
    expect(r.input?.variety).toBe("Ndiambour Wolof");
  });
  it("sends a known variety under the list's spelling", () => {
    expect(validateProfile({ ...ok, variety: "baol baol" }, varieties).input?.variety).toBe("Baol-Baol");
    expect(validateProfile({ ...ok, variety: "SALOUM-saloum" }, varieties).input?.variety).toBe("Saloum-Saloum");
  });
  it("wants letters, one line and at most 80 characters", () => {
    expect(validateProfile({ ...ok, variety: "123" }, varieties).errors.variety).toBe("noLetters");
    expect(validateProfile({ ...ok, variety: "Baol\nBaol" }, varieties).errors.variety).toBeUndefined(); // newline is whitespace: tidied to one space
    expect(validateProfile({ ...ok, variety: "Baol\u0007" }, varieties).errors.variety).toBe("control");
    expect(validateProfile({ ...ok, variety: "x".repeat(81) }, varieties).errors.variety).toBe("tooLong");
  });
  it("asks for one variety when several are typed at once", () => {
    expect(validateProfile({ ...ok, variety: "Zezuru ,Ndau ,Manyika Karanga" }, varieties).errors.variety).toBe("oneVariety");
    expect(validateProfile({ ...ok, variety: "Baol-Baol / Lebou" }, varieties).errors.variety).toBe("oneVariety");
    expect(validateProfile({ ...ok, variety: "Manyika Karanga" }, varieties).errors.variety).toBeUndefined();
  });
  it("against a dashboard that cannot add varieties, only a listed one is sent", () => {
    expect(canAddVarieties({ language: { code: "sna", name: "Shona", varieties: [] } }, "sna")).toBe(false);
    expect(canAddVarieties({ language: { code: "sna", name: "Shona", varieties: [], known_varieties: [] } }, "sna")).toBe(true);
    expect(validateProfile({ ...ok, variety: "Zezuru" }, varieties, false).errors.variety).toBe("notListed");
    expect(validateProfile({ ...ok, variety: "baol baol" }, varieties, false).input?.variety).toBe("Baol-Baol");
  });
  it("compares without case, accents or punctuation between words", () => {
    expect(varietyKey("  Baol-Baol ")).toBe("baol baol");
    expect(varietyKey("Lébou")).toBe(varietyKey("lebou"));
    expect(matchVariety("lebou", ["Lébou"])).toBe("Lébou");
    expect(matchVariety("Lebu", ["Lébou"])).toBeNull();
  });
  it("suggests the campaign's varieties first, then the language's others, once each", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties: ["Saloum-Saloum"], known_varieties: ["Baol-Baol", "saloum saloum", "Lebou"] } };
    expect(varietyChoices(card, "wol")).toEqual(["Saloum-Saloum", "Baol-Baol", "Lebou"]);
    expect(varietyChoices({ language: { code: "wol", name: "Wolof", varieties } }, "wol")).toEqual(varieties);
  });
  it("puts the language's standard first, once, when the card takes it, and marks it (the variety referential)", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties: ["Saloum-Saloum"], known_varieties: ["Dakar Wolof", "Saloum-Saloum"], standard_variety: "Dakar Wolof" } };
    // A campaign that does not target the standard: the targets lead, the standard keeps its place.
    expect(varietyChoices(card, "wol")).toEqual(["Saloum-Saloum", "Dakar Wolof"]);
    // A qualification test, no targets, or a target standard: the standard leads.
    expect(varietyChoices({ ...card, kind: "qualification" as const }, "wol")).toEqual(["Dakar Wolof", "Saloum-Saloum"]);
    expect(varietyChoices({ language: { ...card.language, varieties: [] } }, "wol")).toEqual(["Dakar Wolof", "Saloum-Saloum"]);
    expect(varietyChoices({ language: { ...card.language, varieties: ["Saloum-Saloum", "dakar wolof"] } }, "wol")).toEqual(["Dakar Wolof", "Saloum-Saloum"]);
    expect(isStandardVariety(card, "dakar wolof")).toBe(true);
    expect(isStandardVariety(card, "Saloum-Saloum")).toBe(false);
    expect(isStandardVariety({ language: { ...card.language, standard_variety: null } }, "Dakar Wolof")).toBe(false);
  });
  it("on a card in another language than the native one, offers no chips and refuses nothing as unlisted (A5)", () => {
    const fuc = { language: { code: "fuc", name: "Pulaar", varieties: ["Fuuta Tooro"], known_varieties: ["Fuuta Tooro", "Fuuta Jalon"] } };
    expect(varietyChoices(fuc, "wol")).toEqual([]);
    expect(canAddVarieties(fuc, "wol")).toBe(true);
    // Even against an older dashboard without `known_varieties`: there is no list to pick from.
    expect(canAddVarieties({ language: { code: "fuc", name: "Pulaar", varieties: ["Fuuta Tooro"] } }, "wol")).toBe(true);
    const choices = varietyChoices(fuc, "wol");
    const r = validateProfile({ ...ok, variety: "Lebou" }, choices, canAddVarieties(fuc, "wol"));
    expect(r.errors).toEqual({});
    expect(r.input?.variety).toBe("Lebou");
    // The same language: today's behaviour.
    expect(varietyChoices(fuc, "fuc")).toEqual(["Fuuta Tooro", "Fuuta Jalon"]);
    expect(canAddVarieties(fuc, "fuc")).toBe(true);
  });
  it("suggests names starting with the text first, hides the list on an exact match", () => {
    const choices = ["Dakar urban", "Baol-Baol", "Lebou", "Bao"];
    expect(suggestVarieties("", choices, 2)).toEqual(["Dakar urban", "Baol-Baol"]);
    expect(suggestVarieties("ba", choices)).toEqual(["Baol-Baol", "Bao"]);
    expect(suggestVarieties("urb", choices)).toEqual(["Dakar urban"]);
    expect(suggestVarieties("lebou", choices)).toEqual([]);
    expect(suggestVarieties("zz", choices)).toEqual([]);
  });
  it("warns when a collection campaign targets other varieties, never for a qualification test", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties }, kind: "collection" as const };
    expect(outsideTargets("Lebou", card)).toEqual(varieties);
    expect(outsideTargets("baol baol", card)).toBeNull();
    expect(outsideTargets("", card)).toBeNull();
    expect(outsideTargets("Lebou", { ...card, kind: "qualification" })).toBeNull();
    expect(outsideTargets("Lebou", { ...card, language: { ...card.language, varieties: [] } })).toBeNull();
  });
});

describe("free text and server answers", () => {
  it("wants letters or digits and no control characters", () => {
    expect(validateProfile({ ...ok, region: "--- ..." }, varieties).errors.region).toBe("noLetters");
    expect(validateProfile({ ...ok, device: "Tecno\nSpark" }, varieties).errors.device).toBe("control");
    expect(validateProfile({ ...ok, region: "Saint-Louis 2" }, varieties).errors).toEqual({});
  });
  it("marks the fields a 400 named, in either naming style, and ignores the rest", () => {
    expect(profileErrorsFromServer({ variety: "unknown", ageBand: "bad", "recording.duration_s": "x", user_id: "x" })).toEqual({ variety: "server", age_band: "server" });
    expect(profileErrorsFromServer(undefined)).toEqual({});
    // The native language has no field on the form: its error is named as its own, and shown by the variety.
    expect(profileErrorsFromServer({ nativeLanguage: "unknown" })).toEqual({ native_language: "server" });
    expect(profileErrorsFromServer({ native_language: "unknown", variety: "x" })).toEqual({ native_language: "server", variety: "server" });
  });
  it("falls back to the card's language once when the dashboard does not know the native language, unless one is stored (A5)", () => {
    const fuc = { language: { code: "fuc", name: "Pulaar", varieties: [] } };
    const input = { native_language: "wol", variety: "Dakar", country: "SN", region: "Thiès", gender: "female", age_band: "30-44", device: "Android" };
    const refused = { native_language: "Native language must be one of the known languages." };
    // The code came from the application form or the card, nothing is stored yet: this card's language stands in.
    expect(nativeLanguageFallback(input, refused, fuc, null)).toEqual({ ...input, native_language: "fuc" });
    expect(nativeLanguageFallback(input, { nativeLanguage: "unknown" }, fuc, null)).toEqual({ ...input, native_language: "fuc" });
    // A stored native language is never overwritten by the app (A5): the speaker reads the server's words instead.
    expect(nativeLanguageFallback(input, refused, fuc, "wol")).toBeNull();
    // Already the card's language, so nothing else to try; or another field refused: no retry.
    expect(nativeLanguageFallback({ ...input, native_language: "fuc" }, refused, fuc, null)).toBeNull();
    expect(nativeLanguageFallback(input, { variety: "unknown" }, fuc, null)).toBeNull();
    expect(nativeLanguageFallback(input, undefined, fuc, null)).toBeNull();
  });
});

describe("countries", () => {
  it("lists African countries first and has no duplicates", () => {
    const opts = countryOptions((c) => c, "en");
    expect(opts.slice(0, AFRICAN_COUNTRIES.length).map((o) => o.value).sort()).toEqual([...AFRICAN_COUNTRIES].sort());
    expect(new Set(opts.map((o) => o.value)).size).toBe(opts.length);
    expect(ALL_COUNTRIES.size).toBe(opts.length);
    expect(AFRICAN_COUNTRIES).toHaveLength(54);
  });
});

describe("country lock (global track)", () => {
  const card = { language: { code: "eng", name: "English", varieties: [], known_varieties: [], standard_variety: null } } as unknown as Parameters<typeof initialValues>[0];
  const none = { complete: false, missing: [], values: null };
  const storedFr = { complete: true, missing: [], values: { nativeLanguage: "eng", variety: "British English", country: "FR", region: null, gender: null, ageBand: null, device: null } };

  it("reads only a two-letter code the form knows", () => {
    expect(lockedCountryOf({ locked_country: "GB" })).toBe("GB");
    expect(lockedCountryOf({ locked_country: " gb " })).toBe("GB");
    expect(lockedCountryOf({ locked_country: null })).toBeNull();
    expect(lockedCountryOf({})).toBeNull();
    expect(lockedCountryOf({ locked_country: "GBR" })).toBeNull();
    expect(lockedCountryOf({ locked_country: "ZZ" })).toBeNull();
    expect(lockedCountryOf({ locked_country: 7 as unknown as string })).toBeNull();
  });

  it("prefills the locked country, over a stored one", () => {
    expect(initialValues(card, { profile: none, locked_country: "GB" }, "").country).toBe("GB");
    expect(initialValues(card, { profile: storedFr, locked_country: "GB" }, "").country).toBe("GB");
    expect(initialValues(card, { profile: storedFr }, "").country).toBe("FR");
    expect(initialValues(card, { profile: storedFr, locked_country: null }, "").country).toBe("FR");
  });

  it("always sends the locked country", () => {
    expect(validateProfile({ ...ok, country: "FR" }, varieties, true, null, "GB").input?.country).toBe("GB");
    expect(validateProfile({ ...ok, country: "" }, varieties, true, null, "GB").errors.country).toBeUndefined();
    expect(validateProfile({ ...ok, country: "FR" }, varieties).input?.country).toBe("FR");
  });
});

describe("defaults", () => {
  it("guesses the device", () => {
    expect(guessDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe("Android");
    expect(guessDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17)")).toBe("iPhone");
    expect(guessDevice("")).toBe("");
  });
  it("prefers stored values", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties } };
    const none = initialValues(card, { profile: { complete: false, missing: [], values: null } }, "Android");
    expect(none.device).toBe("Android");
    const stored = initialValues(card, { profile: { complete: false, missing: [], values: { nativeLanguage: "wol", variety: null, country: "SN", region: null, gender: null, ageBand: null, device: "Tecno" } } }, "Android");
    expect(stored.device).toBe("Tecno");
  });
  it("never overwrites the native language from a test card: stored, then the form's first language, then the card (A5)", () => {
    const fuc = { language: { code: "fuc", name: "Pulaar", varieties: ["Fuuta Tooro"] } };
    const values = (nativeLanguage: string | null) => ({ nativeLanguage, variety: null, country: null, region: null, gender: null, ageBand: null, device: null });
    expect(initialValues(fuc, { profile: { complete: true, missing: [], values: values("wol") } }, "").native_language).toBe("wol");
    expect(initialValues(fuc, { profile: { complete: true, missing: [], values: values("wol") }, first_language: { code: "bam", name: "Bambara" } }, "").native_language).toBe("wol");
    expect(initialValues(fuc, { profile: { complete: false, missing: [], values: null }, first_language: { code: "wol", name: "Wolof" } }, "").native_language).toBe("wol");
    expect(initialValues(fuc, { profile: { complete: false, missing: [], values: values(null) }, first_language: { code: "wol", name: "Wolof" } }, "").native_language).toBe("wol");
    // No stored value and no first language (an older dashboard, or an applicant from before the form asked): the card's.
    expect(initialValues(fuc, { profile: { complete: false, missing: [], values: null } }, "").native_language).toBe("fuc");
    expect(initialValues(fuc, { profile: { complete: false, missing: [], values: null }, first_language: null }, "").native_language).toBe("fuc");
    expect(initialValues(fuc, { profile: { complete: false, missing: [], values: null }, first_language: { code: null, name: "Unknown" } }, "").native_language).toBe("fuc");
  });
  it("trusts no language code by type: anything but three lowercase letters is treated as absent", () => {
    const fuc = { language: { code: "fuc", name: "Pulaar", varieties: [] } };
    const none = { complete: false, missing: [], values: null };
    // A bridge or a saved copy may carry a number or a malformed code: the form must not crash on it.
    const odd = (code: unknown) => initialValues(fuc, { profile: none, first_language: { code: code as string, name: "Wolof" } }, "").native_language;
    expect(odd(123)).toBe("fuc");
    expect(odd("WOL")).toBe("fuc");
    expect(odd("wo")).toBe("fuc");
    expect(odd("wol ")).toBe("fuc");
    expect(odd({})).toBe("fuc");
    expect(odd("wol")).toBe("wol");
    const stored = (nativeLanguage: unknown) => initialValues(fuc, { profile: { complete: true, missing: [], values: { nativeLanguage: nativeLanguage as string, variety: null, country: null, region: null, gender: null, ageBand: null, device: null } }, first_language: { code: "wol", name: "Wolof" } }, "");
    expect(stored(123).native_language).toBe("wol");
    expect(stored("bam").native_language).toBe("bam");
    expect(() => validateProfile(stored(123), [])).not.toThrow();
    expect(languageCodeOf("wol")).toBe("wol");
    for (const v of [123, null, undefined, "", "WOL", "wolof", "w-l", ["wol"]]) expect(languageCodeOf(v), String(v)).toBeNull();
  });
  it("names a language from its code without ever throwing", () => {
    expect(languageDisplayName("wol", "en")).toBe("Wolof");
    expect(languageDisplayName("wol", "fr").toLowerCase()).toBe("wolof");
    expect(languageDisplayName("zzz", "en")).toBe("ZZZ");
    expect(languageDisplayName(123 as unknown as string, "en")).toBe("");
    // An engine that refuses the locale tag: the fallback, never a throw.
    expect(languageDisplayName("wol", "not a locale!")).toBe("WOL");
  });
  it("asks the sex again when the stored value is not Female or Male", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties } };
    const withGender = (gender: string) => initialValues(card, { profile: { complete: true, missing: [], values: { nativeLanguage: "wol", variety: null, country: null, region: null, gender, ageBand: null, device: null } } }, "");
    expect(withGender("male").gender).toBe("male");
    expect(withGender("undisclosed").gender).toBe("");
    expect(withGender("other").gender).toBe("");
  });
  it("prefills the sex from the application form when none is stored, a stored one first", () => {
    const card = { language: { code: "wol", name: "Wolof", varieties } };
    const none = { complete: false, missing: [], values: null };
    const stored = (gender: string | null) => ({ complete: true, missing: [], values: { nativeLanguage: "wol", variety: null, country: null, region: null, gender, ageBand: null, device: null } });
    expect(initialValues(card, { profile: none, gender: "female" }, "").gender).toBe("female");
    expect(initialValues(card, { profile: none, gender: "male" }, "").gender).toBe("male");
    expect(initialValues(card, { profile: stored(null), gender: "male" }, "").gender).toBe("male");
    // The stored one wins over the application form's.
    expect(initialValues(card, { profile: stored("male"), gender: "female" }, "").gender).toBe("male");
    // A stored value the form does not offer is asked again, left empty: never replaced by the
    // application's answer, which a speaker saving without looking would send over it.
    expect(initialValues(card, { profile: stored("undisclosed"), gender: "female" }, "").gender).toBe("");
    expect(initialValues(card, { profile: stored("other"), gender: "male" }, "").gender).toBe("");
    expect(initialValues(card, { profile: stored("undisclosed"), gender: null }, "").gender).toBe("");
    // An older dashboard (no field), or the applicant did not say: empty, asked.
    expect(initialValues(card, { profile: none }, "").gender).toBe("");
    expect(initialValues(card, { profile: none, gender: null }, "").gender).toBe("");
    // Not trusted by type: anything but a value the form offers is ignored.
    for (const odd of ["other", "undisclosed", "Female", " male", 1, {}, ""]) {
      expect(initialValues(card, { profile: none, gender: odd as "female" }, "").gender, String(odd)).toBe("");
    }
  });
});

describe("first language question", () => {
  const test = (code: string, name: string) => ({ kind: "qualification" as const, language: { code, name, varieties: [] } });
  const collection = (code: string, name: string) => ({ kind: "collection" as const, language: { code, name, varieties: [] } });
  const none = { complete: false, missing: [], values: null };
  const stored = (nativeLanguage: string | null) => ({ complete: false, missing: [], values: { nativeLanguage, variety: null, country: null, region: null, gender: null, ageBand: null, device: null } });
  const wolFuc = [test("wol", "Wolof"), test("fuc", "Pulaar")];

  it("asks among the tests' languages, by name, when nothing says which is first", () => {
    expect(firstLanguageChoices(wolFuc, { profile: none, first_language: null }, "en")).toEqual([{ code: "fuc", name: "Pulaar" }, { code: "wol", name: "Wolof" }]);
    // An older dashboard sends no first language at all: unknown too.
    expect(firstLanguageChoices(wolFuc, { profile: none }, "en")).toHaveLength(2);
    // A profile saved without a native language (or with a malformed one) does not know it either.
    expect(firstLanguageChoices(wolFuc, { profile: stored(null), first_language: null }, "en")).toHaveLength(2);
    expect(firstLanguageChoices(wolFuc, { profile: stored("WOL"), first_language: null }, "en")).toHaveLength(2);
  });
  it("does not ask when the native language is stored or the application form named a first language", () => {
    expect(firstLanguageChoices(wolFuc, { profile: stored("wol"), first_language: null }, "en")).toBeNull();
    expect(firstLanguageChoices(wolFuc, { profile: none, first_language: { code: "fuc", name: "Pulaar" } }, "en")).toBeNull();
    // Known by name only (no code yet): the tests' languages are not the first one, so no question.
    expect(firstLanguageChoices(wolFuc, { profile: none, first_language: { code: null, name: "Seereer" } }, "en")).toBeNull();
  });
  it("counts languages, not cards, and only qualification tests", () => {
    // One language: nothing to ask, the card's language stands in as before.
    expect(firstLanguageChoices([test("wol", "Wolof")], { profile: none, first_language: null }, "en")).toBeNull();
    // A second attempt of the same test is the same language.
    expect(firstLanguageChoices([test("wol", "Wolof"), test("wol", "Wolof")], { profile: none, first_language: null }, "en")).toBeNull();
    // A collection campaign is not a test.
    expect(firstLanguageChoices([test("wol", "Wolof"), collection("fuc", "Pulaar")], { profile: none, first_language: null }, "en")).toBeNull();
    expect(firstLanguageChoices([], { profile: none, first_language: null }, "en")).toBeNull();
    // A card whose code is not a language code cannot be sent as one: left out.
    expect(firstLanguageChoices([test("wol", "Wolof"), test("FUC", "Pulaar")], { profile: none, first_language: null }, "en")).toBeNull();
    expect(firstLanguageChoices([test("wol", "Wolof"), test("fuc", "Pulaar"), test("bam", "Bambara"), collection("srr", "Seereer")], { profile: none, first_language: null }, "fr").map((c) => c.code)).toEqual(["bam", "fuc", "wol"]);
  });
  it("names a card without a name from its code", () => {
    expect(firstLanguageChoices([test("wol", ""), test("fuc", "Pulaar")], { profile: none, first_language: null }, "en")).toEqual([{ code: "fuc", name: "Pulaar" }, { code: "wol", name: "Wolof" }]);
  });
  it("follows the refreshed contributor once the question is gone, not the stale first copy's card language", () => {
    const fuc = { language: { code: "fuc", name: "Pulaar", varieties: [] } };
    // The hub's first copy: no first language, two tests: asked; values filled with the card's language.
    const stale = { profile: none, first_language: null };
    const filled = initialValues(fuc, stale, "").native_language;
    expect(filled).toBe("fuc");
    const asked = firstLanguageChoices(wolFuc, stale, "en");
    expect(formNativeLanguage(stale, asked, "", filled)).toBe("");
    expect(formNativeLanguage(stale, asked, "wol", filled)).toBe("wol");
    expect(formNativeLanguage(stale, asked, "bam", filled)).toBe("");
    // The refresh brings a first language, or a native language stored meanwhile: no question, and that one wins.
    const withFirst = { profile: none, first_language: { code: "wol", name: "Wolof" } };
    expect(firstLanguageChoices(wolFuc, withFirst, "en")).toBeNull();
    expect(formNativeLanguage(withFirst, null, "fuc", filled)).toBe("wol");
    const withStored = { profile: stored("wol"), first_language: null };
    expect(formNativeLanguage(withStored, null, "", filled)).toBe("wol");
    // Nothing known either way: what the form filled (or the card's language a refused save fell back to).
    expect(formNativeLanguage({ profile: none, first_language: null }, null, "", filled)).toBe("fuc");
    expect(formNativeLanguage({ profile: none, first_language: { code: null, name: "Seereer" } }, null, "", "fuc")).toBe("fuc");
  });
  it("requires an answer among the choices", () => {
    const codes = ["fuc", "wol"];
    expect(validateProfile({ ...ok, native_language: "" }, varieties, true, codes).errors.native_language).toBe("required");
    expect(validateProfile({ ...ok, native_language: "bam" }, varieties, true, codes).errors.native_language).toBe("invalid");
    const r = validateProfile({ ...ok, native_language: "fuc" }, varieties, true, codes);
    expect(r.errors).toEqual({});
    expect(r.input?.native_language).toBe("fuc");
    // Not asked: any filled value passes here (the server checks it).
    expect(validateProfile({ ...ok, native_language: "bam" }, varieties).errors).toEqual({});
  });
});

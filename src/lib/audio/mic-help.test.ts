import { describe, expect, it } from "vitest";
import { isGoogleAppOnIos, micHelpFor } from "./mic-help";

describe("micHelpFor", () => {
  it("sends in-app browsers to Chrome or Safari, whatever the phone", () => {
    expect(micHelpFor("Mozilla/5.0 (Linux; Android 12; SM-A125F; wv) AppleWebKit/537.36 Chrome/119.0 Mobile Safari/537.36 WhatsApp")).toBe("inApp");
    expect(micHelpFor("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]")).toBe("inApp");
  });
  it("tells Android, iPhone and computers apart", () => {
    expect(micHelpFor("Mozilla/5.0 (Linux; Android 13; Infinix X6833B) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36")).toBe("android");
    expect(micHelpFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1")).toBe("ios");
    expect(micHelpFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36")).toBe("desktop");
    expect(micHelpFor(undefined)).toBe("desktop");
  });
});

describe("isGoogleAppOnIos", () => {
  const gsa = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/450.3.766129573 Mobile/15E148 Safari/604.1";
  it("spots the Google app's browser on iPhone, which isInAppBrowser does not count", () => {
    expect(isGoogleAppOnIos(gsa)).toBe(true);
    expect(micHelpFor(gsa)).toBe("ios");
  });
  it("leaves Safari, Chrome on iPhone and Android alone", () => {
    expect(isGoogleAppOnIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isGoogleAppOnIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isGoogleAppOnIos("Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 GSA/15.1")).toBe(false);
    expect(isGoogleAppOnIos(undefined)).toBe(false);
  });
  it("has the Safari message in English and French", async () => {
    for (const locale of ["en", "fr"]) {
      const mic = (await import(`../../messages/campaign/studio.${locale}.json`)).default.mic;
      expect(mic.googleApp, locale).toMatch(/Safari/);
    }
  });
});

describe("MIC_BLOCKED_STEPS", () => {
  it("has every step and the panel's words in English and French", async () => {
    const { MIC_BLOCKED_STEPS } = await import("./mic-help");
    for (const locale of ["en", "fr"]) {
      const mic = (await import(`../../messages/campaign/studio.${locale}.json`)).default.mic;
      for (const key of ["title", "lead", "retry", "still", "reload"]) expect(mic.blocked[key], `${locale} blocked.${key}`).toBeTruthy();
      for (const [help, n] of Object.entries(MIC_BLOCKED_STEPS)) {
        const steps = mic.steps[help];
        expect(Object.keys(steps), `${locale} ${help}`).toEqual(Array.from({ length: n }, (_, i) => `s${i + 1}`));
      }
    }
  });
});

import { describe, expect, it } from "vitest";
import { clearSamplesOffPending, markSamplesOffPending, pendingSamplesAction, samplesOffPending } from "./samples-off-pending";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("Accept without samples kept until samples are off", () => {
  it("is kept per user and cleared", () => {
    const s = memory();
    markSamplesOffPending("u1", s);
    markSamplesOffPending("u1", s);
    expect(samplesOffPending("u1", s)).toBe(true);
    expect(samplesOffPending("u2", s)).toBe(false);
    clearSamplesOffPending("u1", s);
    expect(samplesOffPending("u1", s)).toBe(false);
  });

  it("survives a broken store as nothing pending", () => {
    const s = { getItem: () => "{not json", setItem: () => { throw new Error("full"); } };
    expect(samplesOffPending("u1", s)).toBe(false);
    expect(() => markSamplesOffPending("u1", s)).not.toThrow();
  });

  it("the shell sends off again only while samples are still on", () => {
    expect(pendingSamplesAction(false, true)).toBe("none");
    expect(pendingSamplesAction(true, true)).toBe("withdraw");
    expect(pendingSamplesAction(true, false)).toBe("clear");
  });
});

import { describe, expect, it } from "vitest";
import { fullLoadTarget, isStaleBuild, type LinkClick } from "./stale-build";

const here = "https://collect.afriklang.com/campaign";
const click = (over: Partial<LinkClick> = {}): LinkClick => ({ button: 0, modifier: false, href: "/campaign/c1", target: null, download: false, ...over });

describe("stale build", () => {
  it("is stale only when both builds are known and differ", () => {
    expect(isStaleBuild("a8834adfb9c2", "e03633f7dba9")).toBe(true);
    expect(isStaleBuild("e03633f7dba9", "e03633f7dba9")).toBe(false);
    expect(isStaleBuild("", "e03633f7dba9")).toBe(false);
    expect(isStaleBuild("a8834adfb9c2", "")).toBe(false);
    expect(isStaleBuild("a8834adfb9c2", null)).toBe(false);
  });

  it("loads another page of the app in full", () => {
    expect(fullLoadTarget(click(), here)).toBe("https://collect.afriklang.com/campaign/c1");
    expect(fullLoadTarget(click({ href: "/campaign/history" }), "https://collect.afriklang.com/campaign/c1/studio?m=x")).toBe("https://collect.afriklang.com/campaign/history");
    expect(fullLoadTarget(click({ target: "_self" }), here)).toBe("https://collect.afriklang.com/campaign/c1");
  });

  it("leaves other clicks to the app", () => {
    expect(fullLoadTarget(click({ href: "https://afriklang.com/" }), here)).toBeNull();
    expect(fullLoadTarget(click({ target: "_blank" }), here)).toBeNull();
    expect(fullLoadTarget(click({ download: true }), here)).toBeNull();
    expect(fullLoadTarget(click({ modifier: true }), here)).toBeNull();
    expect(fullLoadTarget(click({ button: 1 }), here)).toBeNull();
    expect(fullLoadTarget(click({ href: null }), here)).toBeNull();
    expect(fullLoadTarget(click({ href: "#top" }), here)).toBeNull();
    expect(fullLoadTarget(click({ href: "/campaign" }), here)).toBeNull();
  });
});

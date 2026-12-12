import { describe, expect, it, vi } from "vitest";
import { isChunkLoadError, reloadOnceForChunkError, retryAction } from "./error-recovery";

describe("retryAction (error screens' Retry button)", () => {
  it("calls retry, the prop Next 16.3+ passes", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    const reload = vi.fn();
    retryAction({ retry, reset }, reload)();
    expect(retry).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("works with the props Next 16.4 really passes (no unstable_retry)", () => {
    // What node_modules/next/dist/client/components/error-boundary.js hands the component.
    const props: Record<string, unknown> = { error: new Error("x"), reset: vi.fn(), retry: vi.fn() };
    expect(() => retryAction(props)()).not.toThrow();
    expect(props.retry).toHaveBeenCalledOnce();
  });

  it("falls back to unstable_retry, then reset", () => {
    const unstable_retry = vi.fn();
    retryAction({ unstable_retry }, vi.fn())();
    expect(unstable_retry).toHaveBeenCalledOnce();
    const reset = vi.fn();
    retryAction({ reset }, vi.fn())();
    expect(reset).toHaveBeenCalledOnce();
  });

  it("reloads the page when Next passed nothing usable", () => {
    const reload = vi.fn();
    retryAction({ retry: undefined, reset: "not a function" }, reload)();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("never throws, even when the reload throws too", () => {
    const boom = () => {
      throw new Error("boom");
    };
    expect(() => retryAction({ retry: boom }, boom)()).not.toThrow();
    expect(() => retryAction({}, boom)()).not.toThrow();
  });

  it("reloads the page when the retry itself throws", () => {
    const reload = vi.fn();
    retryAction(
      {
        retry: () => {
          throw new Error("boom");
        },
      },
      reload,
    )();
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("ChunkLoadError reload", () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it("knows a missing script file", () => {
    expect(isChunkLoadError(Object.assign(new Error("x"), { name: "ChunkLoadError" }))).toBe(true);
    expect(isChunkLoadError(new Error("Loading chunk 826 failed.\n(error: https://collect.afriklang.com/_next/static/chunks/826-41124b63650f8b70.js)"))).toBe(true);
    expect(isChunkLoadError(new Error("Loading CSS chunk app-layout failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("l[e] is not a function"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
  it("reloads once a minute at most", () => {
    const s = store();
    const reload = vi.fn();
    const err = Object.assign(new Error("x"), { name: "ChunkLoadError" });
    expect(reloadOnceForChunkError(err, { storage: s, reload, now: 1_000_000 })).toBe(true);
    expect(reloadOnceForChunkError(err, { storage: s, reload, now: 1_030_000 })).toBe(false);
    expect(reloadOnceForChunkError(err, { storage: s, reload, now: 1_070_000 })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("leaves other errors and blocked storage to the error screen", () => {
    const reload = vi.fn();
    expect(reloadOnceForChunkError(new Error("other"), { storage: store(), reload })).toBe(false);
    expect(reloadOnceForChunkError(Object.assign(new Error("x"), { name: "ChunkLoadError" }), { storage: null, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

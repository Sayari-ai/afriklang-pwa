import { describe, expect, it, vi } from "vitest";
import { loadWorklet } from "./recorder";

const ctxWith = (addModule: (url: string) => Promise<void>) => ({ audioWorklet: { addModule: vi.fn(addModule) } }) as unknown as Pick<AudioContext, "audioWorklet"> & { audioWorklet: { addModule: ReturnType<typeof vi.fn> } };

describe("loadWorklet", () => {
  it("loads the worklet by its address when the browser can", async () => {
    const ctx = ctxWith(async () => undefined);
    const fetchText = vi.fn();
    await loadWorklet(ctx, { fetchText });
    expect(ctx.audioWorklet.addModule).toHaveBeenCalledTimes(1);
    expect(fetchText).not.toHaveBeenCalled();
  });

  it("falls back to the script loaded from memory when the address fails", async () => {
    const ctx = ctxWith(async (url) => {
      if (!url.startsWith("blob:")) throw new Error("Importing a module script failed.");
    });
    const revoke = vi.fn();
    await loadWorklet(ctx, { fetchText: async () => "registerProcessor()", blobUrl: () => ({ url: "blob:x", revoke }) });
    expect(ctx.audioWorklet.addModule).toHaveBeenLastCalledWith("blob:x");
    expect(revoke).toHaveBeenCalledTimes(1);
  });

  it("throws the first error when the fallback fails too", async () => {
    const first = new Error("Importing a module script failed.");
    const ctx = ctxWith(async (url) => {
      throw url.startsWith("blob:") ? new Error("other") : first;
    });
    await expect(loadWorklet(ctx, { fetchText: async () => "x", blobUrl: () => ({ url: "blob:x", revoke: () => undefined }) })).rejects.toBe(first);
    await expect(loadWorklet(ctxWith(async () => { throw first; }), { fetchText: async () => { throw new Error("offline"); } })).rejects.toBe(first);
  });
});

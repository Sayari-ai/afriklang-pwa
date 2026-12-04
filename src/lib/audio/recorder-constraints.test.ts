// Raw capture (linguistic audit, 4 Dec 2026): the microphone is opened with the browser's echo
// cancellation, noise suppression and automatic gain control all off.
import { afterEach, describe, expect, it, vi } from "vitest";
import { acquireMicStream } from "./recorder";

describe("acquireMicStream", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks for the raw microphone signal, mono", async () => {
    const getUserMedia = vi.fn(async () => ({}) as MediaStream);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal("window", { AudioContext: class {}, AudioWorkletNode: class {} });
    await acquireMicStream();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({ channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }),
      video: false,
    });
  });
});

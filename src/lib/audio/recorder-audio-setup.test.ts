// The Google app's browser on iPhone (PostHog, Dec 2026): the microphone is granted but the
// recorder worklet never loads, by address or from memory. start() marks that failure so the
// studio can send the speaker to Safari, and turns the microphone off again.
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecorderError, WavRecorder } from "./recorder";

describe("WavRecorder.start when the audio engine cannot start", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("throws an internal RecorderError marked audioSetup and stops the microphone", async () => {
    const addModule = vi.fn(async () => {
      throw new Error("Importing a module script failed.");
    });
    class FakeContext {
      audioWorklet = { addModule };
      sampleRate = 48000;
      close = vi.fn(async () => undefined);
    }
    vi.stubGlobal("window", { AudioContext: FakeContext, AudioWorkletNode: class {} });
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("registerProcessor('pcm-recorder', class {})")));
    // Spies on the real URL, restored after the test (stubbing a mutated URL would leak).
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:worklet");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;

    const err = await new WavRecorder().start(stream).catch((e) => e);
    expect(err).toBeInstanceOf(RecorderError);
    expect(err.code).toBe("internal");
    expect(err.stage).toBe("audioSetup");
    expect(err.message).toBe("AudioContext setup failed: Importing a module script failed.");
    expect(addModule).toHaveBeenCalledTimes(2); // by address, then from memory
    expect(stop).toHaveBeenCalled();
  });
});

describe("after the audio setup test", () => {
  it("leaves the real URL.createObjectURL in place", () => {
    const url = URL.createObjectURL(new Blob(["x"]));
    expect(url).not.toBe("blob:worklet");
    URL.revokeObjectURL(url);
  });
});

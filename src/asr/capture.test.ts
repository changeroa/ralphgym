import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AudioInputSource,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";
import { Capture } from "./capture";
import { LocalWhisper } from "./stt";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("glasses microphone", () => {
  it("delivers only the current recording and calls close even on a fast release", async () => {
    vi.stubGlobal("window", globalThis);
    const audioControl = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const capture = new Capture(
      { audioControl } as unknown as EvenAppBridge,
      vi.fn(),
    );
    capture.push(Uint8Array.of(9, 9));
    const opening = capture.start();
    capture.push(Uint8Array.of(1, 2));
    capture.push(Uint8Array.of(3, 4));
    const finished = capture.finish();
    capture.push(Uint8Array.of(8, 8));
    expect(await opening).toBe(true);
    expect(await finished).toEqual(Uint8Array.of(1, 2, 3, 4));
    expect(audioControl.mock.calls).toEqual([
      [true, AudioInputSource.Glasses],
      [false],
    ]);
  });
  it("caps audio at 8 seconds", async () => {
    vi.stubGlobal("window", globalThis);
    vi.useFakeTimers();
    const stop = vi.fn();
    const capture = new Capture(
      { audioControl: async () => true } as unknown as EvenAppBridge,
      stop,
    );
    await capture.start();
    vi.advanceTimersByTime(8000);
    expect(stop).toHaveBeenCalledOnce();
    await capture.finish();
  });
  it("rejects unavailable STT and short audio without substituting a sample", async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 503, ok: false });
    vi.stubGlobal("fetch", fetch);
    const stt = new LocalWhisper(),
      options = { sampleRate: 16000, lang: "ko" } as const;
    await expect(stt.transcribe(new Uint8Array(10), options)).rejects.toThrow(
      "짧",
    );
    await expect(
      stt.transcribe(new Uint8Array(32000), options),
    ).rejects.toThrow("서버");
    expect(fetch).toHaveBeenCalledOnce();
  });
});

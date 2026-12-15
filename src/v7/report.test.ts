import { it, expect, vi } from "vitest";
import { create, act, recognize, pulse } from "./session";
import { groups } from "./catalog";
import { sections, reportPdf } from "./report";
import { createCanvas } from "@napi-rs/canvas";
it("only searches after finishing, with the set topic, never the raw memo", async () => {
  const w = create(20, groups[1].ids, 1000, true);
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [["영상", "AF8x6sPS7Ug"]],
  });
  vi.stubGlobal("fetch", fetch);
  try {
    act(w, 3, 2000);
    act(w, 0, 4000);
    pulse(w, 110, 5000);
    pulse(w, 130, 6000);
    recognize(w, "등 아래쪽에 자극이 잘 안 와.", 0.9, 46000);
    expect(sections(w.s)[0].tags).toEqual(["lower"]);
    await expect(reportPdf(w.s)).rejects.toThrow("종료");
    expect(fetch).not.toHaveBeenCalled();
    act(w, 14, 51000);
    expect(w.s).toMatchObject({ hrAvg: 120, hrMax: 130, elapsedSec: 50 });
    const bytes = await reportPdf(
      w.s,
      () => createCanvas(1190, 1684) as unknown as HTMLCanvasElement,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/videos/lat/lower");
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("%PDF");
  } finally {
    vi.unstubAllGlobals();
  }
});

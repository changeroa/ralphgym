import { createCanvas } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import { groups } from "./catalog";
import * as current from "./session";
import * as previous from "../v11/session";
import { paint } from "./hud";
import { paint as paintPrevious } from "../v11/hud";

for (const version of ["v11", "v12"]) {
  it(version + " keeps the entire 01:00 → 00:59 change in one G2 tile", () => {
    const session = version === "v11" ? previous : current;
    const w = session.create(20, groups[1].ids, 1000, true);
    w.phase = "rest";
    w.at = 1000;
    const canvas = createCanvas(576, 288);
    const context = canvas.getContext("2d");
    function frame(now: number) {
      const target = canvas as unknown as HTMLCanvasElement;
      if ("recovery" in w) paint(target, w, now, "", "");
      else paintPrevious(target, w, now, "", "");
      // Exclude the header's independent session clock.
      return context.getImageData(0, 48, 576, 240).data;
    }
    const before = frame(31000);
    const after = frame(32000);
    const changed = new Set<number>();
    for (let i = 1; i < before.length; i += 4) {
      if (before[i] === after[i]) continue;
      const pixel = (i - 1) / 4;
      const y = 48 + Math.floor(pixel / 576);
      changed.add(Math.floor(y / 144) * 2 + Math.floor((pixel % 576) / 288));
    }
    expect([...changed]).toEqual([2]);
  });
}

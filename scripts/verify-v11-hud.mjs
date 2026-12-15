import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { paint } from "../src/v7/hud";
import { act, create, pulse } from "../src/v7/session";
import { groups } from "../src/v7/catalog";
const c = createCanvas(576, 288),
  t = Date.now() - 1200000,
  w = create(20, groups[1].ids, t, true);
function shot(name, seconds, signal) {
  paint(c, w, t + seconds * 1000, "", "", 1, signal);
  writeFileSync("evidence/v11-" + name + ".png", c.toBuffer("image/png"));
}
act(w, 3, t + 300000);
act(w, 0, t + 320000);
pulse(w, 127, t + 339000);
shot("set", 339, { bpm: 127, tag: "V3" });
pulse(w, 0, t + 342000);
shot("gap", 342, { bpm: 127, tag: "3초 전" });
shot("wait", 349, { bpm: 0, tag: "V3 연결 대기" });
act(w, 3, t + 362000);
act(w, 3, t + 452000);
act(w, 0, t + 470000);
pulse(w, 151, t + 480000);
act(w, 3, t + 516000);
act(w, 14, t + 540000);
shot("summary", 545);

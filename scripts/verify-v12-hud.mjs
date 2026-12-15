import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { paint } from "../src/v7/hud";
import { act, create, pulse, stopSet, recognize } from "../src/v7/session";
import { groups } from "../src/v7/catalog";
const c = createCanvas(576, 288),
  t = Date.now() - 90000,
  w = create(20, groups[1].ids, t, true);
function shot(name, seconds, signal) {
  paint(c, w, t + seconds * 1000, "", "", 1, signal);
  writeFileSync("evidence/v12-" + name + ".png", c.toBuffer("image/png"));
}
act(w, 3, t);
act(w, 0, t);
stopSet(w, t + 20000);
pulse(w, 150, t + 21000);
pulse(w, 146, t + 22000);
recognize(w, "여덟 개", 0.9, t + 23000, { reps: 8 });
for (let i = 24; i <= 40; i++) pulse(w, 146 - (i - 24), t + i * 1000);
shot("rest", 40, { bpm: 130, tag: "V3" });
pulse(w, 0, t + 43000);
shot("gap", 43, { bpm: 130, tag: "3초 전" });
shot("wait", 49, { bpm: 0, tag: "V3 연결 대기" });

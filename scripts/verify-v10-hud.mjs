import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { paint } from "../src/v7/hud";
import { act, create, recognize } from "../src/v7/session";
import { groups } from "../src/v7/catalog";
const t = Date.now(),
  w = create(20, groups[1].ids, t, false);
act(w, 3, t);
act(w, 0, t);
const c = createCanvas(576, 288);
function shot(name, notice, offset) {
  paint(c, w, t + offset, "", notice);
  writeFileSync("evidence/v10-" + name + ".png", c.toBuffer("image/png"));
}
shot("prompt", "듣고 있어요 · 놓으면 인식", 42000);
recognize(w, "여덟 개 했어요. 등 아래쪽에 자극이 잘 안 와.", 0.9, t + 42000, {
  reps: 8,
  memo: "등 아래쪽에 자극이 잘 안 와.",
});
shot("result", "", 42500);

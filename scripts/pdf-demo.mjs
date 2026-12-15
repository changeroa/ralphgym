import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { reportPdf } from "../src/v7/report";
import { groups } from "../src/v7/catalog";
import { create, act, recognize } from "../src/v7/session";
const t = Date.now();
const w = create(20, groups[1].ids, t, false);
act(w, 3, t);
act(w, 0, t);
recognize(
  w,
  "여덟 개 했어요. 아 뭔가 랫풀다운 했는데 등 아래쪽에 자극이 잘 안 와.",
  0.95,
  t + 42000,
  { reps: 8, memo: "아 뭔가 랫풀다운 했는데 등 아래쪽에 자극이 잘 안 와." },
  true,
);
act(w, 14, t + 49000);
writeFileSync(
  "evidence/lat-pulldown.pdf",
  Buffer.from(
    await reportPdf(
      w.s,
      () => createCanvas(1190, 1684),
      "http://localhost:5173",
    ),
  ),
);

import { describe, it, expect } from "vitest";
import { begin, transition, sets, current, advice } from "./machine";
import { items } from "../sample/routine";
import { phrase } from "../sample/utterances";
import { summarize } from "../rules";
import { lines } from "../glasses/pages";
import { value } from "../hr";
function setup() {
  let time = 100000;
  let x = begin(items, time);
  function step(key?: number, text?: string, dt = 0, bpm?: number) {
    time += dt;
    const result = transition(x, { key, text, now: time, bpm, speed: 1 });
    x = result.x;
    const rows = lines(x, time, 1, false, "");
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.length < 50)).toBe(true);
    return result.effects;
  }
  for (let i = 0; i < 3; i++) step(0, undefined, 1000, 105);
  expect(lines(x, time, 1, false, "")).toContain("본세트 시작");
  step(0);
  return {
    step,
    get x() {
      return x;
    },
  };
}
describe("G2", () => {
  it("records all 13 samples from warmup through summary", () => {
    const t = setup();
    for (let i = 0; i < 13; i++) {
      expect(t.x.page).toBe("set");
      const a = current(t.x),
        n = sets(t.x).length;
      t.step(undefined, phrase(a, n), 1000, 158);
      expect(t.x.page).toBe("logging");
      t.step(undefined, undefined, 1999);
      expect(t.x.s.logs).toHaveLength(i);
      t.step(undefined, undefined, 1);
      expect(t.x.page).toBe("feedback");
      if (i === 2) expect(advice(t.x)).toContain("무게 유지");
      if (i === 7) expect(advice(t.x)).toContain("+1칸");
      t.step(undefined, undefined, 2000);
      if (i !== 12) t.step(0);
    }
    expect(t.x.page).toBe("summary");
    const z = summarize(t.x.s);
    expect(z.prs).toContain("PR: 벤치 80kg × 8");
    expect(z.volume).toBe(2320 + 840 + 540 + 900);
    expect(t.step(3)).toContain("exit");
  });
  it("cancels, edits and confirms low confidence only manually", () => {
    const t = setup();
    t.step(undefined, "80에 8개");
    t.step(2);
    expect(t.x.s.logs).toHaveLength(0);
    t.step(undefined, "80에 8개");
    t.step(1);
    t.step(0);
    t.step(1);
    expect(t.x.s.logs[0].reps).toBe(7);
    t.step(undefined, undefined, 2000);
    t.step(0);
    t.step(undefined, "40에 8개");
    t.step(undefined, undefined, 5000);
    expect(t.x.page).toBe("logging");
    t.step(0);
    expect(t.x.s.logs).toHaveLength(2);
  });
  it("changes order without losing sets", () => {
    const t = setup();
    t.step(undefined, "세트 끝");
    t.step(undefined, "순서 바꿔");
    t.step(0);
    expect(current(t.x).id).toBe("fly");
  });
  it("emits the recovery alert once after minimum plus five seconds", () => {
    const t = setup();
    t.step(undefined, "80에 8개", 1000, 150);
    t.step(0);
    for (let i = 1; i <= 98; i++) {
      const fx = t.step(undefined, undefined, 1000, 100);
      expect(fx.includes("notify")).toBe(i === 95);
    }
    expect(t.x.ok).toBe("hr");
  });
  it("uses custom rest maximum and allows early recording", () => {
    const t = setup();
    t.step(undefined, "80에 8개");
    t.step(0);
    t.step(undefined, undefined, 2000);
    t.step(undefined, "휴식 2분");
    expect(t.x.max).toBe(120);
    t.step(undefined, "80에 8개");
    t.step(0);
    expect(t.x.s.logs.length).toBe(2);
    expect(t.x.max).toBeUndefined();
  });
  it("samples at different deterministic recovery rates", () => {
    const p = {
      kind: "rest" as const,
      start: 0,
      peak: 160,
      compound: true,
      speed: 1,
    };
    expect(value({ ...p, tau: 80 }, 60000)).toBeGreaterThan(
      value({ ...p, tau: 30 }, 60000) + 10,
    );
  });
});

import { it, expect } from "vitest";
import { begin, transition } from "./session/machine";
import { items } from "./sample/routine";
import { lines } from "./glasses/pages";
function rest() {
  let x = begin(items, 0);
  x.hrSource = "polar";
  x.s.hrSource = "polar";
  for (let i = 0; i < 4; i++)
    x = transition(x, { now: 0, speed: 1, key: 0, bpm: 140 }).x;
  x = transition(x, {
    now: 0,
    speed: 1,
    text: "80에 8개 괜찮았어",
    bpm: 155,
  }).x;
  x = transition(x, { now: 2000, speed: 1 }).x;
  expect(x.s.logs[0].hrSource).toBe("polar");
  return x;
}
it("keeps Polar gaps out of the recovery interval and history", () => {
  let x = rest();
  for (let i = 90; i <= 101; i++) {
    const now = 2000 + i * 1000;
    x = transition(x, { now, speed: 1, bpm: i === 95 ? 0 : 110 }).x;
    expect(x.ok).toBe(i < 101 ? undefined : "hr");
    if (i === 95) {
      const text = lines(x, now, 1, true, "").join(" ");
      expect(text).toContain("연결 대기");
      expect(text).not.toMatch(/샘플|다음 세트 OK/);
    }
  }
  expect(x.s.hr.every(([, v]) => v > 0)).toBe(true);
});
it("does not infer recovery from a lost signal", () => {
  let x = rest();
  for (const i of [60, 90, 99, 230, 240]) {
    x = transition(x, { now: 2000 + i * 1000, speed: 1, bpm: 0 }).x;
    expect(x.ok).toBe(i < 240 ? undefined : "time");
    expect(x.s.logs[0].drop).toBeUndefined();
  }
});

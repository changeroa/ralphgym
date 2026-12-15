import { it, expect } from "vitest";
import {
  act,
  create,
  defaults,
  recognize,
  pulse,
  tick,
  elapsed,
  average,
  remaining,
  item,
} from "./session";
const start = 100000;
it("walks the 20-minute board through six automatically saved memo sets and records actual set durations", () => {
  const w = create(20, defaults, start, true);
  let t = start;
  act(w, 0, (t += 3000));
  expect(elapsed(w, t + 9000)).toBe(3000);
  act(w, 0, (t += 9000));
  expect(tick(w, (t += 297000))).toBe(true);
  for (let i = 0; i < 3; i++) {
    expect(w.phase).toBe("setup");
    for (let j = 0; j < 2; j++) {
      act(w, 0, t);
      expect(w.phase).toBe("set");
      for (const bpm of [120, 135, 150]) pulse(w, bpm, (t += 1000));
      expect(w.bpm).toBe(135);
      w.stopAt = t += 39000;
      recognize(w, "10킬로 8개, 마지막 좀 힘들었어.", 0.91, (t += 1300), {
        reps: 8,
        memo: "10킬로 마지막 좀 힘들었어.",
      });
      expect(w.s.logs).toHaveLength(i * 2 + j + 1);
      expect(w.s.logs.at(-1)).toMatchObject({
        durationSec: 42,
        weightKg: 0,
        reps: 8,
        memo: "10킬로 마지막 좀 힘들었어.",
        utterance: "10킬로 8개, 마지막 좀 힘들었어.",
      });
      expect(Reflect.get(w, "pending")).toBeUndefined();
      expect(w.transitionDetail).toBe("42초 동안 수행했어요.");
      expect(w.transitionText).toBe(j + 1 + "세트 완료!");
      if (j === 0) {
        expect(w.phase).toBe("rest");
        act(w, 0, t);
        expect(remaining(w, t)).toBe(120000);
        tick(w, (t += 120000));
        expect(w.phase).toBe("adjust");
        act(w, 1, t);
        expect(w.reps).toBe(10);
      }
    }
    if (i < 2) {
      expect(w.phase).toBe("move");
      act(w, 0, t);
    }
    if (i < 2) expect(item(w).id).toBe(defaults[i + 1]);
  }
  expect(w.phase).toBe("done");
  expect(w.s.logs).toHaveLength(6);
  expect(average(w)).toBe(42);
  expect(act(w, 3, t)).toBe("exit");
});
it.each([
  "오늘은 어깨가 가볍고 자세도 편했어.",
  "안녕하세요",
  "다음에 8개 할까?",
  "2개 더 할 수 있었어.",
  "운동 끝",
])(
  "immediately saves the free memo %s without parsing numbers or commands",
  (memo) => {
    const w = create(10, defaults, start, false);
    act(w, 3, start);
    act(w, 0, start);

    recognize(w, memo, 0.8, start + 60000);

    expect(w.s.logs).toHaveLength(1);
    expect(w.s.logs[0]).toMatchObject({
      weightKg: 0,
      reps: 0,
      durationSec: 60,
      memo,
      utterance: memo,
      confidence: 0.8,
    });
    expect(w.s.logs[0].timeOnly).not.toBe(true);
    expect(Reflect.get(w, "pending")).toBeUndefined();
    expect(w.transitionText).toBe("1세트 완료!");
    expect(w.transitionDetail).toBe("1분 동안 수행했어요.");
    expect(w.phase).toBe("move");
    expect(item(w).id).toBe(defaults[1]);
  },
);
it.each(["", "   ", "\t\n "])(
  "keeps empty speech %j in the current set without a log",
  (text) => {
    const w = create(30, defaults, start, true);
    act(w, 3, start);
    act(w, 0, start);

    recognize(w, text, 0.9, start + 1000);

    expect(w.s.logs).toHaveLength(0);
    expect(w.phase).toBe("set");
    expect(Reflect.get(w, "pending")).toBeUndefined();
  },
);

import { groups, moveGroup } from "./catalog";
it("cycles all six groups with fixed presets and five minutes of free warmup", () => {
  expect(groups.map((g) => g.part)).toEqual([
    "가슴",
    "등",
    "어깨",
    "삼두",
    "이두",
    "하체",
  ]);
  expect(moveGroup(0, 1)).toBe(5);
  expect(moveGroup(5, 2)).toBe(0);
  for (const group of groups) {
    const w = create(20, group.ids, start, true);
    expect(w.s.items.map((i) => i.part)).toEqual(Array(3).fill(group.part));
    expect(tick(w, start + 299999)).toBe(false);
    expect(tick(w, start + 300000)).toBe(true);
    for (const exercise of w.s.items) {
      if (w.phase === "move") act(w, 0, start + 300000);
      for (let j = 0; j < 2; j++) {
        act(w, 0, start + 300001);
        recognize(
          w,
          exercise.name + " 10킬로 8개 했어요.",
          0.8,
          start + 342001,
          { reps: 8, memo: exercise.name + " 10킬로" },
        );
        expect(w.s.logs.at(-1)).toMatchObject({
          weightKg: 0,
          reps: 8,
          id: exercise.id,
          memo: exercise.name + " 10킬로",
          utterance: exercise.name + " 10킬로 8개 했어요.",
        });
        expect(w.phase).toBe(
          j === 0 ? "rest" : exercise === w.s.items.at(-1) ? "done" : "move",
        );
        if (j === 0) act(w, 3, start + 342003);
      }
    }
    expect(w.phase).toBe("done");
  }
});
it("excludes pause and empty recognition time, preserves double-click timeOnly steps and starts counting at one", () => {
  const w = create(20, defaults, start, true);
  act(w, 0, start + 4000);
  act(w, 3, start + 21000);
  act(w, 3, start + 24000);
  w.stopAt = start + 89000;
  recognize(w, "   ", 0.8, start + 92000);
  act(w, 3, start + 98000);
  expect(w.s.steps?.map((x) => x.durationSec)).toEqual([4, 3, 65]);
  expect(w.transitionText).toBe("1세트 완료!");
  expect(w.transitionDetail).toBe("1분 5초 동안 수행했어요.");
  expect(w.s.logs[0]).toMatchObject({ durationSec: 65, timeOnly: true });
  expect(w.phase).toBe("rest");
  act(w, 3, start + 105000);
  expect(w.s.logs[0].restSec).toBe(7);
  act(w, 3, start + 106000);
  recognize(w, "열 개 했어.", 0.8, start + 130000, { reps: 10 });
  expect(w.s.logs[1]).toMatchObject({
    durationSec: 24,
    weightKg: 0,
    reps: 10,
    memo: undefined,
    utterance: "열 개 했어.",
  });
  expect(w.phase).toBe("move");
  act(w, 14, start + 132000);
  expect(w.s.logs).toHaveLength(2);
  expect(w.phase).toBe("done");
});
it("shows the goal for five seconds and adds a rest memo without losing the timer", () => {
  const w = create(20, defaults, start, true);
  act(w, 3, start);
  act(w, 0, start);
  act(w, 0, start + 4000);
  expect(w.goalUntil).toBe(start + 9000);
  recognize(w, "오늘은 가벼워", 0.9, start + 30000);
  recognize(w, "가슴에도 자극이 왔어", 0.8, start + 40000);
  expect(w.message).toBe("");
  expect(w.s.logs).toHaveLength(1);
  expect(w.s.logs[0].memo).toBe("오늘은 가벼워\n가슴에도 자극이 왔어");
  expect(remaining(w, start + 40000)).toBe(80000);
  act(w, 14, start + 41000);
  expect(w.s.elapsedSec).toBe(41);
});
it("shows only the model count while preserving the original remark and question", () => {
  const w = create(20, defaults, start, true);
  act(w, 3, start);
  act(w, 0, start);
  const memo = "가슴보다 팔에 힘이 들어가. 왜 그럴까?";
  const speech = "여덟 개 했어. " + memo;
  recognize(w, speech, 0.91, start + 41000, { reps: 8, memo });
  expect(w.repLabel).toBe("8회");
  expect(w.s.logs[0]).toMatchObject({ reps: 8, memo, utterance: speech });
  expect(w.phase).toBe("rest");
  recognize(w, "다음엔 12개 할까?", 0.9, start + 42000, {
    memo: "다음엔 12개 할까?",
  });
  expect(w.s.logs[0].reps).toBe(8);
  expect(w.s.logs[0].memo).toContain("12개 할까?");
});

import { stopSet } from "./session";
import { comparison } from "./recovery";
it("locks the pre-recording average through STT, dropped packets, restore and graph rollover", () => {
  const w = create(20, defaults, start, true);
  act(w, 3, start);
  act(w, 0, start);
  const end = start + 20000;
  [148, 151, 153, 0, 152, 0].forEach((n, i) =>
    pulse(w, n, end - 5000 + i * 1000),
  );
  stopSet(w, end);
  for (const [i, v] of [144, 142, 139, 136, 133, 130].entries())
    pulse(w, v, end + 1000 * (i + 1));
  stopSet(w, end + 6000);
  recognize(w, "여덟 개", 0.95, end + 6500, { reps: 8 });
  expect(w.s.logs[0]).toMatchObject({
    durationSec: 20,
    recoveryBase: { bpm: 151, estimated: false },
  });
  expect(w.bpm).toBe(133);
  expect(comparison(w.recovery, end + 6500, true)).toEqual({
    value: "-18 bpm",
    note: "",
  });
  pulse(w, 0, end + 7000);
  expect(comparison(w.recovery, end + 8000, false)).toEqual({
    value: "-18 bpm",
    note: "2초 전",
  });
  expect(comparison(w.recovery, end + 14000, false).value).toBe("연결 대기");
  const restored = JSON.parse(JSON.stringify(w));
  act(restored, 0, end + 14000);
  act(restored, 0, end + 15000);
  for (let i = 15; i < 142; i++) pulse(restored, 110, end + i * 1000);
  expect(restored.series).toHaveLength(120);
  expect(comparison(restored.recovery, end + 141000, true).value).toBe(
    "-41 bpm",
  );
  act(restored, 3, end + 142000);
  act(restored, 0, end + 143000);
  expect(restored.recovery.base).toBeUndefined();
});
it("captures the first eligible reading in the initial gap even if recognition takes longer", () => {
  const w = create(20, defaults, start, true);
  act(w, 3, start);
  act(w, 0, start);
  stopSet(w, start + 20000);
  pulse(w, 0, start + 21000);
  pulse(w, 145, start + 24000);
  pulse(w, 130, start + 28000);
  recognize(w, "열 개", 0.9, start + 32000, { reps: 10 });
  expect(w.recovery.base).toEqual({ bpm: 145, estimated: true });
  expect(comparison(w.recovery, start + 32000, false)).toEqual({
    value: "-15 bpm",
    note: "기준 추정 · 4초 전",
  });
});
it("uses the first early rest reading on skip, never late readings, and ignores a missing first graph point", () => {
  for (const offset of [5000, 5001]) {
    const w = create(20, defaults, start, true);
    act(w, 3, start);
    act(w, 0, start);
    act(w, 3, start + 20000);
    pulse(w, 0, start + 21000);
    pulse(w, 140, start + 26000, start + 20000 + offset);
    pulse(w, 115, start + 30000);
    const result = comparison(w.recovery, start + 30000, true);
    expect(result.value).toBe(offset === 5000 ? "-25 bpm" : "기준 없음");
    expect(w.s.logs[0].recoveryBase?.estimated).toBe(
      offset === 5000 ? true : undefined,
    );
  }
});

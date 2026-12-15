import { describe, expect, it } from "vitest";
import type { Item, Log, Session } from "./model";
import { intensityAdvice, recovery, restTick, summarize } from "./rules";
import { suggestTarget } from "./progression";
import { items } from "./sample/routine";

const bench = items[0];
function log(overrides: Partial<Log> = {}): Log {
  return {
    id: "bench",
    weightKg: 80,
    reps: 8,
    rpe: 8,
    peak: 150,
    at: 0,
    utterance: "",
    confidence: 1,
    ...overrides,
  };
}
function advice(
  logs: Log[],
  item: Item = bench,
  speed?: "fast" | "normal" | "slow",
) {
  return intensityAdvice(item, logs, speed);
}

describe("intensity advice priority and rounding", () => {
  it("reduces a nonfinal set when three repetitions are missing, before considering slow recovery", () => {
    expect(advice([log({ reps: 5, rpe: 9 })], bench, "slow")).toBe(
      "다음 세트 −5% · 75kg",
    );
  });
  it("reduces after two consecutive maximal sets", () => {
    expect(advice([log({ rpe: 10 }), log({ rpe: 10 })])).toBe(
      "다음 세트 −5% · 75kg",
    );
  });
  it("does not reduce after only one maximal set", () => {
    expect(advice([log({ rpe: 9 }), log({ rpe: 10 })])).toBe(
      "그대로 · 80kg × 8",
    );
  });
  it.each([{ reps: 5 }, { reps: 7 }, { rpe: 10 }])(
    "recommends a drop on a final failed set: %j",
    (override) => {
      expect(advice([log(), log(), log(), log(override)])).toBe(
        "드롭세트 추천 · 60kg × 최대",
      );
    },
  );
  it.each([6, 7])(
    "keeps weight when %i of eight repetitions are achieved",
    (reps) => {
      expect(advice([log({ reps })])).toBe("무게 유지 · 80kg");
    },
  );
  it("keeps weight when high RPE accompanies slow recovery", () => {
    expect(advice([log({ rpe: 9 })], bench, "slow")).toBe("무게 유지 · 80kg");
  });
  it.each(["normal", "fast"] as const)(
    "increases at the two-RIR margin with %s recovery",
    (speed) => {
      expect(advice([log({ rpe: 6 })], bench, speed)).toBe(
        "다음 세트 +2.5kg · 82.5kg",
      );
    },
  );
  it("treats unavailable recovery as normal", () => {
    expect(advice([log({ rpe: 6 })])).toBe("다음 세트 +2.5kg · 82.5kg");
  });
  it("does not increase at only one RIR above target", () => {
    expect(advice([log({ rpe: 7 })])).toBe("그대로 · 80kg × 8");
  });
  it("does not increase an easy set with slow recovery", () => {
    expect(advice([log({ rpe: 6 })], bench, "slow")).toBe("그대로 · 80kg × 8");
  });
  it("uses explicit RIR even when RPE was omitted", () => {
    expect(advice([log({ rpe: undefined, rir: 4 })])).toBe(
      "다음 세트 +2.5kg · 82.5kg",
    );
  });
  it("adds the heart rate label when effort is unavailable", () => {
    expect(advice([log({ rpe: undefined, reps: 7 })])).toBe(
      "무게 유지 · 80kg (심박 기준)",
    );
  });
  it("uses fast recovery to increase without an effort report", () => {
    expect(advice([log({ rpe: undefined })], bench, "fast")).toBe(
      "다음 세트 +2.5kg · 82.5kg (심박 기준)",
    );
  });
  it("keeps the prescription with normal recovery and no effort report", () => {
    expect(advice([log({ rpe: undefined })])).toBe(
      "그대로 · 80kg × 8 (심박 기준)",
    );
  });
  it("uses machine and dumbbell increments", () => {
    expect(
      advice([log({ id: "fly", weightKg: 15, reps: 12, rpe: 7 })], items[2]),
    ).toBe("다음 세트 +1칸 · 20kg");
    expect(
      advice(
        [log({ id: "incline", weightKg: 28, reps: 10, rpe: 6 })],
        items[1],
      ),
    ).toBe("다음 세트 +2kg · 30kg");
  });
  it("rounds drops down to the equipment step", () => {
    expect(advice([log({ id: "fly", weightKg: 15, reps: 8 })], items[2])).toBe(
      "다음 세트 −5% · 10kg",
    );
    expect(
      advice([log({ id: "incline", weightKg: 28, reps: 6 })], items[1]),
    ).toBe("다음 세트 −5% · 26kg");
  });
  it("ignores other exercises when counting sets or consecutive maximal efforts", () => {
    expect(advice([log({ id: "fly", rpe: 10 }), log({ rpe: 10 })])).toBe(
      "그대로 · 80kg × 8",
    );
  });
  it("returns the target before any set has been recorded", () => {
    expect(advice([])).toBe("그대로 · 80kg × 8");
  });
});

describe("recovery against prior mean", () => {
  it("defaults the first measurement to normal", () =>
    expect(recovery(40, [])).toBe("normal"));
  it.each([
    [35, "fast"],
    [34, "normal"],
    [26, "normal"],
    [25, "slow"],
  ] as const)(
    "classifies a %i bpm drop as %s against a 30 bpm mean",
    (drop, expected) => {
      expect(recovery(drop, [20, 40])).toBe(expected);
    },
  );
});

describe("rest readiness", () => {
  it.each([
    [true, 90, 240, 120],
    [false, 60, 150, 130],
  ] as const)(
    "requires minimum time and five seconds below target for compound=%s",
    (compound, min, max, target) => {
      expect(restTick(compound, 150, min - 1, 5)).toEqual({
        ok: false,
        target,
        min,
        max,
      });
      expect(restTick(compound, 150, min, 4)).toEqual({
        ok: false,
        target,
        min,
        max,
      });
      expect(restTick(compound, 150, min, 5)).toEqual({
        ok: true,
        reason: "hr",
        target,
        min,
        max,
      });
      expect(restTick(compound, 150, min + 1, 0).ok).toBe(false);
      expect(restTick(compound, 150, min + 5, 5).reason).toBe("hr");
    },
  );
  it.each([
    [true, 240],
    [false, 150],
  ] as const)(
    "uses the maximum regardless of heart rate: %s",
    (compound, max) => {
      expect(restTick(compound, 150, max - 1, 0).ok).toBe(false);
      expect(restTick(compound, 150, max, 0).reason).toBe("time");
    },
  );
  it("honors a per-rest maximum and prioritizes the time reason at that boundary", () => {
    expect(restTick(true, 150, 120, 5, 120)).toEqual({
      ok: true,
      reason: "time",
      target: 120,
      min: 90,
      max: 120,
    });
    expect(restTick(true, 150, 120, 0).ok).toBe(false);
  });
  it("floors the heart rate target at resting heart rate plus 25", () => {
    expect(restTick(true, 100, 90, 5).target).toBe(87);
    expect(restTick(false, 100, 60, 5).target).toBe(87);
  });
});

describe("progression and planned routine", () => {
  it("reproduces all four planned targets with short reasons", () => {
    expect(
      items.map(({ id, weightKg, reason, part }) => ({
        id,
        weightKg,
        reason,
        part,
      })),
    ).toEqual([
      { id: "bench", weightKg: 80, reason: "+2.5kg", part: "가슴" },
      { id: "incline", weightKg: 28, reason: "무게 유지", part: "가슴" },
      { id: "fly", weightKg: 15, reason: "+1칸", part: "가슴" },
      { id: "push", weightKg: 25, reason: "무게 유지", part: "삼두" },
    ]);
    expect(items[2].step).toBe(5);
  });
  it.each([
    [8, 8, 8],
    [8, 8, 7],
  ])(
    "increases for completed targets or one missing final repetition: %j",
    (...reps) => {
      expect(suggestTarget({ weightKg: 80, targetReps: 8, reps }, 2.5)).toEqual(
        { weightKg: 82.5, reps: 8, reason: "+2.5kg" },
      );
    },
  );
  it.each([[8, 7, 8], [8, 8, 6], []])(
    "keeps weight for other shortfalls or missing history: %j",
    (...reps) => {
      expect(
        suggestTarget({ weightKg: 80, targetReps: 8, reps }, 2.5).weightKg,
      ).toBe(80);
    },
  );
  it("increases when mean effort is seven even with incomplete repetitions", () => {
    expect(
      suggestTarget(
        { weightKg: 80, targetReps: 8, reps: [7, 7], rpe: [6, 8] },
        2.5,
      ).weightKg,
    ).toBe(82.5);
  });
  it("does not treat an empty RPE list as easy", () => {
    expect(
      suggestTarget({ weightKg: 80, targetReps: 8, reps: [7, 7], rpe: [] }, 2.5)
        .weightKg,
    ).toBe(80);
  });
});

describe("summary volume and personal records", () => {
  const session = (logs: Log[], orderedItems = items): Session => ({
    schemaVersion: 1,
    id: "test",
    items: orderedItems,
    logs,
    start: 0,
    end: 1,
    hr: [],
  });
  it("sums recorded sets in item order and selects the best PR per exercise", () => {
    const result = summarize(
      session([
        log({ id: "fly", weightKg: 15, reps: 12 }),
        log(),
        log({ reps: 9 }),
        log({ id: "incline", weightKg: 28, reps: 10 }),
        log({ id: "push", weightKg: 25, reps: 12 }),
      ]),
    );
    expect(result).toEqual({
      volume: 2120,
      volumes: [1360, 280, 180, 300],
      prs: ["PR: 벤치 80kg × 9", "PR: 플라이 15kg × 12"],
    });
  });
  it("counts a heavier weight as a record even with fewer repetitions", () => {
    expect(summarize(session([log({ weightKg: 82.5, reps: 1 })])).prs).toEqual([
      "PR: 벤치 82.5kg × 1",
    ]);
  });
  it("does not call equal records or lighter high-repetition sets PRs", () => {
    expect(
      summarize(session([log({ reps: 6 }), log({ weightKg: 77.5, reps: 20 })]))
        .prs,
    ).toEqual([]);
  });
  it("keeps empty exercises as zero volume and follows reordered items", () => {
    expect(summarize(session([log()], [items[2], bench]))).toEqual({
      volume: 640,
      volumes: [0, 640],
      prs: ["PR: 벤치 80kg × 8"],
    });
    expect(summarize(session([]))).toEqual({
      volume: 0,
      volumes: [0, 0, 0, 0],
      prs: [],
    });
  });
});

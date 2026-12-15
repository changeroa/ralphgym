import type { Item } from "../model";
import { suggestTarget } from "../progression";

function item(
  base: Omit<Item, "weightKg" | "reason">,
  rpe?: number[],
  initialStep = base.step,
): Item {
  const suggestion = suggestTarget(
    { weightKg: base.last, reps: base.history, targetReps: base.reps, rpe },
    {
      stepKg: initialStep,
      kind: base.compound
        ? base.step === 2
          ? "dumbbell"
          : "barbell"
        : "machine",
    },
  );
  return { ...base, weightKg: suggestion.weightKg, reason: suggestion.reason };
}

export const items: Item[] = [
  item(
    {
      id: "bench",
      name: "바벨 벤치프레스",
      short: "벤치",
      part: "가슴",
      compound: true,
      step: 2.5,
      sets: 4,
      reps: 8,
      rir: 2,
      last: 77.5,
      history: [8, 8, 8, 7],
      pr: [80, 6],
    },
    [8, 8, 9, 9],
  ),
  item({
    id: "incline",
    name: "인클라인 덤벨 프레스",
    short: "인클라인",
    part: "가슴",
    compound: true,
    step: 2,
    sets: 3,
    reps: 10,
    rir: 2,
    last: 28,
    history: [10, 9, 8],
    pr: [30, 8],
  }),
  // The plan seeds 15kg from a historical half-step; subsequent machine increments are 5kg.
  item(
    {
      id: "fly",
      name: "케이블 플라이",
      short: "플라이",
      part: "가슴",
      compound: false,
      step: 5,
      sets: 3,
      reps: 12,
      rir: 1,
      last: 12.5,
      history: [12, 12, 12],
      pr: [15, 10],
    },
    [7, 7, 7],
    2.5,
  ),
  item({
    id: "push",
    name: "케이블 푸시다운",
    short: "푸시다운",
    part: "삼두",
    compound: false,
    step: 5,
    sets: 3,
    reps: 12,
    rir: 1,
    last: 25,
    history: [12, 12, 10],
    pr: [27.5, 10],
  }),
];

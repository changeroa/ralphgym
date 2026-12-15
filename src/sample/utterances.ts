import type { Item } from "../model";
export const phrases: Record<string, string[]> = {
  bench: ["괜찮았어", "할 만했어", "마지막 좀 힘들었어", "한계"],
  incline: ["할 만했어", "좀 묵직", "힘들었어"],
  fly: ["쉬웠어", "적당해", "할 만했어"],
  push: ["괜찮았어", "좀 묵직", "한계"],
};
export function phrase(item: Item, i: number) {
  const miss = item.id === "bench" ? ([0, 0, 1, 2][i] ?? 0) : 0;
  return (
    item.weightKg +
    "에 " +
    Math.max(1, item.reps - miss) +
    "개 " +
    (phrases[item.id][i] ?? "할 만했어")
  );
}

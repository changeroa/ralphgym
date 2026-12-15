export type ExerciseHistory = {
  weightKg: number;
  reps: number[];
  targetReps: number;
  rpe?: number[];
};
export type Increment =
  | number
  | { stepKg: number; kind?: "barbell" | "dumbbell" | "machine" };

export function suggestTarget(
  last: ExerciseHistory,
  inc: Increment,
): { weightKg: number; reps: number; reason: string } {
  const step = typeof inc === "number" ? inc : inc.stepKg;
  const achieved =
    last.reps.length > 0 &&
    last.reps.every(
      (reps, i) =>
        reps >= last.targetReps ||
        (i === last.reps.length - 1 && reps === last.targetReps - 1),
    );
  const easy =
    !!last.rpe?.length &&
    last.rpe.reduce((sum, rpe) => sum + rpe, 0) / last.rpe.length <= 7;
  const increase = achieved || easy;
  return {
    weightKg: last.weightKg + (increase ? step : 0),
    reps: last.targetReps,
    reason: increase
      ? typeof inc !== "number" && inc.kind === "machine"
        ? "+1칸"
        : `+${step}kg`
      : "무게 유지",
  };
}

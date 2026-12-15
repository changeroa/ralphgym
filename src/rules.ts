import type { Item, Log, Session } from "./model";

export type Recovery = "fast" | "normal" | "slow";

export function recovery(drop: number, prior: number[]): Recovery {
  if (!prior.length) return "normal";
  const difference =
    drop - prior.reduce((sum, value) => sum + value, 0) / prior.length;
  return difference >= 5 ? "fast" : difference <= -5 ? "slow" : "normal";
}

export function restTick(
  compound: boolean,
  peak: number,
  elapsed: number,
  belowSec: number,
  max?: number,
): { ok: boolean; reason?: string; target: number; min: number; max: number } {
  const min = compound ? 90 : 60;
  const limit = max ?? (compound ? 240 : 150);
  const base = {
    target: Math.max(peak - (compound ? 30 : 20), 62 + 25),
    min,
    max: limit,
  };
  if (elapsed >= limit) return { ...base, ok: true, reason: "time" };
  if (elapsed >= min && belowSec >= 5)
    return { ...base, ok: true, reason: "hr" };
  return { ...base, ok: false };
}

export function intensityAdvice(
  item: Item,
  logs: Log[],
  recovery: Recovery = "normal",
): string {
  const sets = logs.filter((log) => log.id === item.id);
  const current = sets.at(-1);
  if (!current) return `그대로 · ${item.weightKg}kg × ${item.reps}`;
  const previous = sets.at(-2);
  const rpe =
    current.rpe ?? (current.rir === undefined ? undefined : 10 - current.rir);
  const previousRpe =
    previous?.rpe ??
    (previous?.rir === undefined ? undefined : 10 - previous.rir);
  const rir = current.rir ?? (rpe === undefined ? undefined : 10 - rpe);
  const missing = item.reps - current.reps;
  const last = sets.length >= item.sets;
  const rounded = (fraction: number) =>
    Math.floor((current.weightKg * fraction) / item.step) * item.step;
  const drop = () => `드롭세트 추천 · ${rounded(0.75)}kg × 최대`;
  let text: string;
  if (missing >= 3 || (rpe === 10 && previousRpe === 10)) {
    text = last ? drop() : `다음 세트 −5% · ${rounded(0.95)}kg`;
  } else if (last && (rpe === 10 || missing > 0)) {
    text = drop();
  } else if (
    missing > 0 ||
    (rpe !== undefined && rpe >= 9 && recovery === "slow")
  ) {
    text = `무게 유지 · ${current.weightKg}kg`;
  } else if (
    recovery !== "slow" &&
    (rir !== undefined ? rir >= item.rir + 2 : recovery === "fast")
  ) {
    text = `다음 세트 ${item.compound ? `+${item.step}kg` : "+1칸"} · ${current.weightKg + item.step}kg`;
  } else {
    text = `그대로 · ${current.weightKg}kg × ${item.reps}`;
  }
  return text + (rpe === undefined ? " (심박 기준)" : "");
}

export function summarize(s: Session): {
  volume: number;
  prs: string[];
  volumes: number[];
} {
  const volumes = s.items.map((item) =>
    s.logs
      .filter((log) => log.id === item.id)
      .reduce((sum, log) => sum + log.weightKg * log.reps, 0),
  );
  const prs = s.items.flatMap((item) => {
    const best = s.logs
      .filter(
        (log) =>
          log.id === item.id &&
          (log.weightKg > item.pr[0] ||
            (log.weightKg === item.pr[0] && log.reps > item.pr[1])),
      )
      .reduce<
        Log | undefined
      >((best, log) => (!best || log.weightKg > best.weightKg || (log.weightKg === best.weightKg && log.reps > best.reps) ? log : best), undefined);
    return best ? [`PR: ${item.short} ${best.weightKg}kg × ${best.reps}`] : [];
  });
  return {
    volume: volumes.reduce((sum, value) => sum + value, 0),
    prs,
    volumes,
  };
}

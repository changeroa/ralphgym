export type Reading = [at: number, bpm: number];
export type Baseline = { bpm: number; estimated: boolean };
export type Recovery = {
  samples: Reading[];
  stop?: number;
  base?: Baseline;
  last?: { at: number; mean: number; delta: number };
};
const valid = ([, bpm]: Reading) =>
  Number.isInteger(bpm) && bpm > 0 && bpm < 256;
function mean(samples: Reading[]) {
  return samples.length
    ? Math.round(samples.reduce((sum, [, v]) => sum + v, 0) / samples.length)
    : undefined;
}
export function baseline(
  samples: Reading[],
  stop: number,
): Baseline | undefined {
  const points = samples.filter(valid);
  const bpm = mean(points.filter(([at]) => at >= stop - 5000 && at <= stop));
  if (bpm !== undefined) return { bpm, estimated: false };
  const fallback =
    points.filter(([at]) => at >= stop - 10000 && at < stop).at(-1) ??
    points.find(([at]) => at > stop && at <= stop + 5000);
  return fallback ? { bpm: fallback[1], estimated: true } : undefined;
}
export function currentMean(samples: Reading[], now: number) {
  return mean(
    samples.filter((s) => valid(s) && s[0] > now - 3000 && s[0] <= now),
  );
}
// Freeze separately from the rolling graph, including while STT is in flight.
export function stopRecovery(r: Recovery, stop: number) {
  if (r.stop !== undefined) return;
  r.stop = stop;
  r.base = baseline(r.samples, stop);
  update(r);
}
function update(r: Recovery) {
  if (r.stop === undefined) return;
  r.base ??= baseline(r.samples, r.stop);
  const at = r.samples.at(-1)?.[0];
  if (!r.base || at === undefined) return;
  const bpm = currentMean(r.samples, at);
  if (bpm !== undefined) r.last = { at, mean: bpm, delta: bpm - r.base.bpm };
}
export function addReading(r: Recovery, at: number, bpm: number) {
  if (!valid([at, bpm]) || at <= (r.samples.at(-1)?.[0] ?? -Infinity)) return;
  r.samples = r.samples.filter(([t]) => t >= at - 10000);
  r.samples.push([at, bpm]);
  update(r);
}
export function comparison(r: Recovery, now: number, live: boolean) {
  if (!r.base)
    return {
      value: now - (r.stop ?? now) > 5000 ? "기준 없음" : "측정 대기",
      note: "",
    };
  const age = now - (r.last?.at ?? -Infinity);
  if (!r.last || age >= 8000) return { value: "연결 대기", note: "" };
  const delta = r.last.delta;
  const stale = !live || age >= 3500;
  return {
    value: (delta > 0 ? "+" : "") + delta + " bpm",
    note: [
      r.base.estimated ? "기준 추정" : "",
      stale ? Math.max(1, Math.floor(age / 1000)) + "초 전" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

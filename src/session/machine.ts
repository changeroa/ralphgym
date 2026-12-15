import type { Item, Log, Session } from "../model";
import { parse } from "../parse";
import { restTick, recovery, intensityAdvice } from "../rules";
export type Page =
  | "warmup"
  | "set"
  | "logging"
  | "feedback"
  | "rest"
  | "next"
  | "summary";
export type State = {
  s: Session;
  page: Page;
  i: number;
  warm: number;
  at: number;
  hrSource?: "polar" | "sample";
  lastHrAt?: number;
  bpm: number;
  peak: number;
  restAt: number;
  below?: number;
  max?: number;
  ok?: string;
  pending?: Log;
  returnTo?: Page;
  edit?: boolean;
  error?: string;
};
export function begin(items: Item[], now: number): State {
  return {
    s: {
      schemaVersion: 1,
      id: String(now),
      items,
      logs: [],
      start: now,
      end: 0,
      hr: [],
    },
    page: "warmup",
    i: 0,
    warm: 0,
    at: now,
    bpm: 95,
    peak: 95,
    restAt: 0,
  };
}
export const current = (x: State) => x.s.items[x.i];
export const sets = (x: State) =>
  x.s.logs.filter((l) => l.id === current(x).id);
export const resting = (x: State) =>
  ["rest", "next", "feedback"].includes(x.page);
export function advice(x: State) {
  const last = x.s.logs.at(-1);
  return intensityAdvice(
    current(x),
    x.s.logs,
    last?.drop === undefined
      ? "normal"
      : recovery(
          last.drop,
          x.s.logs
            .slice(0, -1)
            .filter(
              (l) => (l.hrSource ?? "sample") === (x.hrSource ?? "sample"),
            )
            .flatMap((l) => (l.drop === undefined ? [] : [l.drop])),
        ),
  );
}
export function restInfo(x: State, now: number, speed: number) {
  const elapsed = Math.max(0, ((now - x.restAt) * speed) / 1000);
  return {
    ...restTick(
      current(x).compound,
      x.peak,
      elapsed,
      x.below === undefined ? 0 : elapsed - x.below,
      x.max,
    ),
    elapsed,
  };
}
export type Event = {
  now: number;
  speed: number;
  key?: number;
  sample?: boolean;
  text?: string;
  confidence?: number;
  bpm?: number;
};
export function transition(
  old: State,
  { now, speed, key, text, confidence, bpm, sample }: Event,
) {
  const x: State = {
    ...old,
    s: {
      ...old.s,
      items: [...old.s.items],
      logs: old.s.logs.map((l) => ({ ...l })),
    },
  };
  const { s } = x,
    item = current(x),
    last = s.logs.at(-1);
  const effects: string[] = [];
  function summary() {
    x.page = "summary";
    s.end = now;
    x.pending = undefined;
    effects.push("archive");
  }
  function next() {
    if (!s.items[x.i + 1]) summary();
    else x.page = "next";
  }
  function start() {
    if (last && resting(x) && !last.restEnd) {
      last.restSec = Math.round(restInfo(x, now, speed).elapsed);
      last.restEnd = "manual";
    }
    if (x.page === "next") x.i++;
    x.page = "set";
    x.at = now;
    x.peak = x.bpm;
    x.ok = undefined;
    x.restAt = 0;
    x.below = x.max = undefined;
  }
  function save() {
    if (!x.pending) return;
    if (x.returnTo === "rest") {
      if (last && !last.restEnd) {
        last.restEnd = "manual";
        last.restSec = Math.floor(restInfo(x, now, speed).elapsed);
      }
      x.peak = x.bpm;
    }
    s.logs.push({ ...x.pending, peak: x.peak, at: now });
    x.pending = undefined;
    x.page = "feedback";
    x.restAt = now;
    x.ok = undefined;
    x.below = x.max = undefined;
  }
  if (x.page === "summary") {
    if (key === 3) effects.push("exit");
    return { x, effects };
  }
  if (bpm !== undefined) {
    x.bpm = bpm;
    if (bpm > 0 && now - (s.hr.at(-1)?.[0] ?? -Infinity) >= 5000)
      s.hr = [...s.hr, [now, bpm, x.hrSource === "polar" ? 1 : 0]];
    if (x.page === "set" || (x.page === "logging" && x.returnTo === "set"))
      x.peak = Math.max(bpm, x.peak);
    if (x.hrSource === "polar") {
      if (!bpm || !x.lastHrAt || now - x.lastHrAt > 2500) x.below = undefined;
      x.lastHrAt = bpm ? now : undefined;
    }
    if (resting(x) && last) {
      const r = restInfo(x, now, speed);
      if (
        bpm > 0 &&
        x.peak > 0 &&
        r.elapsed >= 60 &&
        (x.hrSource !== "polar" || r.elapsed < 65) &&
        last.drop === undefined
      )
        last.drop = x.peak - bpm;
      if (!bpm || !x.peak || bpm >= r.target || r.elapsed < r.min)
        x.below = undefined;
      else x.below ??= r.elapsed;
      if (
        !x.ok &&
        r.ok &&
        (r.reason === "time" || (bpm > 0 && x.peak > 0 && bpm < r.target))
      ) {
        x.ok = r.reason;
        last.restEnd = r.reason;
        last.restSec = Math.floor(r.elapsed);
        effects.push("notify");
      }
    }
  }
  if (key !== undefined || text !== undefined) x.error = undefined;
  if (key === 3) summary();
  else if (key === 12 && x.page !== "logging") next();
  else if (x.page === "warmup") {
    if (key === 0 || text !== undefined) {
      if (x.warm < 3) x.warm++;
      else start();
    }
  } else if (text !== undefined) {
    const p = parse(text, item, sets(x).at(-1), confidence);
    if (p.kind === "record" && x.page !== "next") {
      if (x.page !== "logging") {
        x.returnTo = x.page;
      }
      x.page = "logging";
      x.edit = false;
      x.pending = {
        ...p,
        id: item.id,
        hrSource: x.hrSource,
        peak: x.peak,
        at: now,
        sample,
        utterance: text,
      };
    } else if (p.kind === "swap" && x.page === "next") key = 1;
    else if (p.kind === "restMax" && resting(x)) x.max = p.sec;
    else if (p.kind === "endExercise") next();
    else if (p.kind === "cancel" && last) {
      s.logs.pop();
      x.pending = undefined;
      start();
    } else if (p.kind === "edit" && (x.pending || last)) {
      const l = x.pending ?? last!;
      l[p.field === "weight" ? "weightKg" : "reps"] = p.value;
      if (x.pending) {
        x.pending.at = now;
        x.edit = false;
      }
    } else x.error = "다시 말해 주세요";
  }
  if (x.page === "logging" && x.pending) {
    if (key === 2) {
      x.page = x.returnTo ?? "set";
      x.pending = undefined;
      x.edit = false;
    } else if (key === 1) {
      if (x.edit) save();
      else x.edit = true;
    } else if (x.edit && key === 0) {
      x.pending.reps = x.pending.reps === 1 ? 20 : x.pending.reps - 1;
    } else if (x.edit && key === 13) save();
    else if (
      !x.edit &&
      (key === 0 || (x.pending.confidence >= 0.7 && now - x.pending.at >= 2000))
    )
      save();
  } else if (x.page === "feedback" && now - x.restAt >= 2000) {
    if (sets(x).length >= item.sets) next();
    else x.page = "rest";
  } else if (x.page === "next" && key === 1 && s.items[x.i + 2]) {
    const i = x.i + 1;
    [s.items[i], s.items[i + 1]] = [s.items[i + 1], s.items[i]];
  } else if (
    (x.page === "next" || x.page === "rest") &&
    (key === 0 || key === 13)
  )
    start();
  return { x, effects };
}

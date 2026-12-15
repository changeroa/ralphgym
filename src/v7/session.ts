import {
  type Recovery,
  addReading,
  stopRecovery,
  currentMean,
} from "./recovery";
import type { Speech } from "./setSpeech";
import type { Item, Log, Session } from "../model";

import { groups, machine } from "./catalog";
export { machine };
export const defaults = groups[0].ids;
export const durationText = (seconds: number) =>
  (seconds >= 60 ? Math.floor(seconds / 60) + "분" : "") +
  (seconds % 60 || !seconds
    ? (seconds >= 60 ? " " : "") + (seconds % 60) + "초"
    : "");
export type Phase =
  | "warmup"
  | "move"
  | "setup"
  | "set"
  | "rest"
  | "adjust"
  | "done";
export const phases: Phase[] = [
  "warmup",
  "setup",
  "set",
  "rest",
  "adjust",
  "move",

  "done",
];
export type Workout = {
  s: Session;
  minutes: number;
  phase: Phase;
  index: number;
  at: number;
  pause?: number;
  paused: number;
  warmupMs: number;
  kg: number;
  reps: number;

  restMs: number;
  peak: number;
  recovery: Recovery;
  series: number[];
  bpm: number;
  total: number;
  count: number;
  max: number;
  goalUntil?: number;
  transitionAt: number;
  transitionText: string;
  transitionDetail: string;
  repLabel: string;
  message: string;
  stopAt?: number;
};
export function create(
  minutes: number,
  order: string[],
  now: number,
  polar: boolean,
): Workout {
  const items: Item[] = order.map((id) => {
    const a = machine(id);
    return {
      id,
      name: a.name,
      part: a.part,
      short: a.name,
      compound: true,
      weightKg: a.kg,
      sets: minutes / 10,
      reps: 10,
      rir: 2,
      step: 5,
      last: 0,
      history: [],
      reason: "",
      pr: [],
    };
  });
  return {
    s: {
      schemaVersion: 1,
      id: "v12-" + now,
      items,
      logs: [],
      start: now,
      end: 0,
      hrSource: polar ? "polar" : "sample",
      hr: [],
    },
    minutes,
    phase: "warmup",
    index: 0,
    at: now,
    paused: 0,
    warmupMs: 300000,
    kg: items[0].weightKg,
    reps: 10,

    restMs: 90000,
    peak: 0,
    recovery: { samples: [] },
    series: [],
    bpm: 0,
    total: 0,
    count: 0,
    max: 0,
    transitionAt: 0,
    transitionText: "",
    transitionDetail: "",
    repLabel: "",
    message: "",
  };
}
export const item = (w: Workout) => w.s.items[w.index];
export const logs = (w: Workout) => w.s.logs.filter((l) => l.id === item(w).id);
export const remaining = (w: Workout, now: number) =>
  Math.max(
    0,
    (w.phase === "warmup" ? w.warmupMs : w.restMs) - ((w.pause ?? now) - w.at),
  );
export const elapsed = (w: Workout, now: number) =>
  Math.max(0, (w.s.end || w.pause || now) - w.s.start - w.paused);
export const average = (w: Workout) =>
  Math.round(
    w.s.logs.reduce((a, l) => a + (l.durationSec ?? 0), 0) /
      Math.max(1, w.s.logs.length),
  );
export function stopSet(w: Workout, now: number) {
  w.stopAt ??= now;
  stopRecovery(w.recovery, w.stopAt);
}
export function pulse(w: Workout, bpm: number, now: number, measuredAt = now) {
  if (w.phase === "done") return;
  const tracking = w.phase === "set" || w.phase === "rest";
  if (w.phase === "set" && w.stopAt !== undefined) stopSet(w, w.stopAt);
  if (tracking && bpm && (w.phase === "rest" || measuredAt >= w.at)) {
    addReading(w.recovery, measuredAt, bpm);
    if (w.phase === "rest" && w.recovery.base)
      w.s.logs.at(-1)!.recoveryBase ??= w.recovery.base;
  }
  w.bpm =
    tracking && bpm
      ? (currentMean(w.recovery.samples, measuredAt) ?? bpm)
      : bpm;
  if (w.pause) return;
  if (w.phase === "rest") w.series = [...w.series.slice(-119), bpm];
  if (!bpm) return;
  w.total += bpm;
  w.count++;
  w.max = Math.max(w.max, bpm);
  if (w.phase === "set" && !w.stopAt) w.peak = Math.max(w.peak, bpm);
  if (now - (w.s.hr.at(-1)?.[0] ?? -Infinity) >= 5000)
    w.s.hr.push([now, bpm, w.s.hrSource === "polar" ? 1 : 0]);
}
function enter(w: Workout, phase: Phase, now: number) {
  w.phase = phase;
  w.goalUntil = undefined;
  w.at = now;

  w.message = "";
  w.repLabel = "";
  w.stopAt = undefined;
  w.transitionAt = 0;
  if (phase === "set") {
    w.peak = w.bpm;
    w.recovery = { samples: [] };
  }
  if (phase === "done") {
    w.s.end = now;
    w.s.elapsedSec = Math.round(elapsed(w, now) / 1000);
    if (w.count) {
      w.s.hrAvg = Math.round(w.total / w.count);
      w.s.hrMax = w.max;
    }
  }
}
function flash(w: Workout, now: number, title: string, detail: string) {
  w.transitionAt = now;
  w.transitionText = title;
  w.transitionDetail = detail;
}
function next(w: Workout, now: number) {
  if (w.index + 1 === w.s.items.length) return enter(w, "done", now);
  w.index++;
  w.kg = item(w).weightKg;
  w.reps = item(w).reps;
  enter(w, "move", now);
}
function save(w: Workout, now: number, l: Log) {
  w.s.logs.push(l);
  const n = logs(w).length;

  if (n >= item(w).sets) next(w, now);
  else {
    enter(w, "rest", now);
    w.restMs = 90000;
    w.series = w.recovery.samples
      .filter(([ts]) => ts >= l.at)
      .map(([, v]) => v);
  }
  flash(
    w,
    now,
    n + "세트 완료!",
    durationText(l.durationSec ?? 0) + " 동안 수행했어요.",
  );
}
function complete(
  w: Workout,
  now: number,
  speech = "",
  confidence = 0,
  sample = false,
  fields: Speech = {},
) {
  stopSet(w, now);
  const at = w.stopAt ?? now;
  const { reps, memo } = fields;
  save(w, now, {
    id: item(w).id,
    at,
    weightKg: 0,
    reps: reps ?? 0,
    peak: w.peak,
    recoveryBase: w.recovery.base,
    hrSource: w.s.hrSource,
    confidence,
    utterance: speech,
    memo,
    timeOnly: speech ? undefined : true,
    sample,
    durationSec: Math.max(0, Math.round((at - w.at) / 1000)),
  });
  w.repLabel = reps !== undefined ? reps + "회" : "";
}
export function recognize(
  w: Workout,
  text: string,
  confidence: number,
  now: number,
  fields: Speech = { memo: text },
  sample = false,
) {
  const speech = text.trim();
  if (!speech) {
    w.message = "음성이 들리지 않았어요";
    return;
  }
  if (w.phase === "set") complete(w, now, speech, confidence, sample, fields);
  else if (w.phase === "rest") {
    const log = w.s.logs.at(-1);
    if (!log) return;
    const { reps, memo } = fields;
    if (reps !== undefined) log.reps = reps;
    if (memo) log.memo = [log.memo, memo].filter(Boolean).join("\n");
    log.utterance = [log.utterance, speech].filter(Boolean).join("\n");
    log.timeOnly = false;
    w.repLabel = reps !== undefined ? reps + "회" : "";
    w.message = "";
  }
}
export function tick(w: Workout, now: number) {
  if (w.pause || remaining(w, now) > 0) return false;
  if (w.phase === "warmup") {
    enter(w, "setup", now);
    return true;
  }
  if (w.phase === "rest") {
    const l = w.s.logs.at(-1)!;
    l.restSec = Math.round((now - w.at) / 1000);
    l.restEnd = now - w.at >= w.restMs ? "time" : "manual";
    enter(w, "adjust", now);
    return true;
  }
  return false;
}
export function act(w: Workout, key: number, now: number) {
  if (w.phase === "done") return key === 3 ? "exit" : undefined;
  const skip = key === 3 || key === 13 || key === 14;
  if (skip) {
    if (w.pause !== undefined) {
      w.at += now - w.pause;
      w.paused += now - w.pause;
      w.pause = undefined;
    }
    const end = w.phase === "set" ? (w.stopAt ?? now) : now;
    (w.s.steps ??= []).push({
      id: item(w).id,
      phase: w.phase,
      durationSec: Math.max(0, Math.round((end - w.at) / 1000)),
      skipped: true,
    });
    if (w.phase === "set") complete(w, now);
    else if (w.phase === "rest") {
      const l = w.s.logs.at(-1)!;
      l.restSec = Math.round((now - w.at) / 1000);
      l.restEnd = "manual";
      enter(w, "adjust", now);
    } else if (w.phase === "warmup" || w.phase === "move")
      enter(w, "setup", now);
    else enter(w, "set", now);
    if (key === 14) enter(w, "done", now);
    return;
  }
  if (key !== 0) return;
  switch (w.phase) {
    case "move":
      enter(w, "setup", now);
      break;
    case "set":
      w.transitionAt = 0;
      w.goalUntil = now + 5000;
      break;
    case "warmup":
      if (w.pause !== undefined) {
        w.at += now - w.pause;
        w.paused += now - w.pause;
        w.pause = undefined;
      } else w.pause = now;
      break;
    case "rest":
      w.restMs += 30000;
      break;
    case "setup":
    case "adjust":
      enter(w, "set", now);
      flash(
        w,
        now,
        logs(w).length + 1 + "세트 시작",
        item(w).name + " · " + w.kg + "kg × " + w.reps + "회",
      );
      break;
  }
}

export type Target = {
  weightKg: number;
  reps: number;
  sets: number;
  rir: number;
};
export type Item = Target & {
  id: string;
  name: string;
  short: string;
  part: string;
  compound: boolean;
  step: number;
  last: number;
  history: number[];
  reason: string;
  pr: number[];
};
export type Log = {
  memo?: string;
  timeOnly?: boolean;
  durationSec?: number;
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  rir?: number;
  hrSource?: "polar" | "sample";
  peak: number;
  recoveryBase?: { bpm: number; estimated: boolean };
  drop?: number;
  restSec?: number;
  restEnd?: string;
  at: number;
  sample?: boolean;
  utterance: string;
  confidence: number;
};
export type Session = {
  hrAvg?: number;
  hrMax?: number;
  elapsedSec?: number;
  steps?: {
    id: string;
    phase: string;
    durationSec: number;
    skipped: boolean;
  }[];
  schemaVersion: 1;
  id: string;
  items: Item[];
  logs: Log[];
  start: number;
  end: number;
  hrSource?: "polar" | "sample";
  hr: number[][];
};

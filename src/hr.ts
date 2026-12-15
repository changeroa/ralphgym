export interface HrSource {
  readonly kind: "sample" | "real";
  subscribe(cb: (bpm: number, ts: number) => void): () => void;
  setPhase(p: Phase): void;
}
type Phase = {
  kind: "warmup" | "set" | "rest";
  start: number;
  peak: number;
  compound: boolean;
  tau: number;
  speed: number;
};
export function value(p: Phase, now: number) {
  const t = Math.max(0, (now - p.start) / 1000);
  const noise = Math.round(3 * Math.sin(Math.floor(t) * 134.23 + 17));
  const bpm =
    p.kind === "warmup"
      ? 95 + Math.min(20, t * 2)
      : p.kind === "set"
        ? 110 + (p.compound ? 50 : 32) * (1 - Math.exp(-t / 6))
        : 72 + (p.peak - 72) * Math.exp((-t * p.speed) / p.tau);
  return Math.round(bpm + noise);
}
export class SampleHrSource implements HrSource {
  readonly kind = "sample";
  private phase?: Phase;
  setPhase(p: Phase) {
    this.phase = p;
  }
  subscribe(cb: (bpm: number, ts: number) => void) {
    const id = setInterval(() => {
      const now = Date.now();
      if (this.phase) cb(value(this.phase, now), now);
    }, 1000);
    return () => clearInterval(id);
  }
}

export class PolarHrSource implements HrSource {
  readonly kind = "real";
  private last?: { bpm: number; at: number; ts: number };
  get measuredAt() {
    return this.last?.at;
  }
  private gap = "V3 연결 대기";
  // Only the display can use the previous reading. Statistics receive zero during gaps.
  display(now = Date.now()) {
    const age = this.last ? Math.max(0, now - this.last.at) : Infinity;
    if (!this.last || age >= 8000) return { bpm: 0, tag: this.gap };
    return {
      bpm: this.last.bpm,
      tag:
        this.bpm && age < 3500
          ? "V3"
          : Math.max(1, Math.floor(age / 1000)) + "초 전",
    };
  }
  get label() {
    const { bpm, tag } = this.display();
    if (!bpm) return tag === "V3 연결 대기" ? "Polar V3 연결 대기" : tag;
    return "Polar V3 · " + bpm + " bpm" + (tag === "V3" ? "" : " · " + tag);
  }
  bpm = 0;
  constructor(private key: string) {}
  setPhase(_p: Phase) {}
  subscribe(cb: (bpm: number, ts: number) => void) {
    let disposed = false,
      inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1400);
      let bpm = 0;
      const requestedAt = Date.now();
      this.gap = "맥 연결 대기";
      try {
        const r = await fetch("/api/polar", {
          headers: { "X-G2-Polar": this.key },
          cache: "no-store",
          signal: controller.signal,
        });
        if (r.status === 403) {
          this.gap = "QR 재연결";
          this.last = undefined;
        }
        if (r.ok) {
          this.gap = "V3 연결 대기";
          const result = await r.json();
          if (
            Number.isInteger(result.bpm) &&
            result.bpm > 0 &&
            result.bpm < 256 &&
            Number.isFinite(result.ts) &&
            result.ts !== this.last?.ts
          ) {
            const age = Number.isFinite(result.ageMs)
              ? Math.max(0, result.ageMs)
              : 0;
            if (age < 3500) {
              bpm = result.bpm;
              this.last = { bpm, at: requestedAt - age, ts: result.ts };
            }
          }
        }
      } catch {
      } finally {
        clearTimeout(timeout);
        inFlight = false;
      }
      if (disposed) return;
      this.bpm = bpm;

      cb(bpm, Date.now());
    };
    void poll();
    const timer = setInterval(poll, 1000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }
}

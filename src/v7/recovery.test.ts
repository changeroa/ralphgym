import { describe, expect, it } from "vitest";
import { baseline, currentMean } from "./recovery";

const now = 20_000;

describe("baseline", () => {
  it("averages the inclusive five-second window, ignoring zero readings", () => {
    expect(
      baseline(
        [
          [14_999, 200],
          [15_000, 148],
          [16_000, 151],
          [17_000, 153],
          [18_000, 0],
          [19_000, 152],
          [20_000, 0],
          [20_001, 200],
        ],
        now,
      ),
    ).toEqual({ bpm: 151, estimated: false });
  });

  it("prefers the window mean over older or future fallback samples", () => {
    expect(
      baseline(
        [
          [14_000, 180],
          [15_000, 150],
          [20_000, 151],
          [21_000, 190],
        ],
        now,
      ),
    ).toEqual({ bpm: 151, estimated: false });
  });

  it("uses the latest valid older reading before considering future readings", () => {
    expect(
      baseline(
        [
          [10_000, 130],
          [14_000, 140],
          [19_000, 0],
          [20_000, 0],
          [20_001, 160],
        ],
        now,
      ),
    ).toEqual({ bpm: 140, estimated: true });
  });

  it("includes the ten-second fallback boundary", () => {
    expect(
      baseline(
        [
          [9_999, 180],
          [10_000, 140],
        ],
        now,
      ),
    ).toEqual({ bpm: 140, estimated: true });
  });

  it("uses the first valid future reading and skips zero readings", () => {
    expect(
      baseline(
        [
          [9_999, 180],
          [20_000, 0],
          [20_001, 0],
          [21_000, 145],
          [22_000, 155],
        ],
        now,
      ),
    ).toEqual({ bpm: 145, estimated: true });
  });

  it("includes the five-second future fallback boundary", () => {
    expect(
      baseline(
        [
          [25_000, 145],
          [25_001, 180],
        ],
        now,
      ),
    ).toEqual({ bpm: 145, estimated: true });
  });

  it("returns undefined when no valid reading is in any eligible window", () => {
    expect(
      baseline(
        [
          [9_999, 140],
          [15_000, 0],
          [20_000, 0],
          [25_000, 0],
          [25_001, 150],
        ],
        now,
      ),
    ).toBeUndefined();
    expect(baseline([], now)).toBeUndefined();
  });
});

describe("currentMean", () => {
  it("averages only (now - 3000, now], ignores zeros, and rounds the result", () => {
    expect(
      currentMean(
        [
          [16_999, 200],
          [17_000, 200],
          [17_001, 148],
          [18_000, 151],
          [18_500, 153],
          [19_000, 0],
          [19_500, 152],
          [20_000, 0],
          [20_001, 200],
        ],
        now,
      ),
    ).toBe(151);
  });

  it("includes a valid sample exactly at now", () => {
    expect(currentMean([[20_000, 147]], now)).toBe(147);
  });

  it("rounds a fractional mean up at one half", () => {
    expect(
      currentMean(
        [
          [19_000, 150],
          [20_000, 151],
        ],
        now,
      ),
    ).toBe(151);
  });

  it("returns undefined without valid readings in the current window", () => {
    expect(
      currentMean(
        [
          [17_000, 150],
          [18_000, 0],
          [20_000, 0],
          [20_001, 160],
        ],
        now,
      ),
    ).toBeUndefined();
    expect(currentMean([], now)).toBeUndefined();
  });
});

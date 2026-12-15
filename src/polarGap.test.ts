import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PolarHrSource } from "./hr";

let stop: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function connect() {
  let reading: number | "offline" = 123;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (reading === "offline") throw new Error("offline");
      return {
        ok: true,
        json: async () => ({ bpm: reading, ts: Date.now(), ageMs: 0 }),
      };
    }),
  );
  const source = new PolarHrSource("test-key");
  const values: number[] = [];
  stop = source.subscribe((bpm) => values.push(bpm));
  return {
    source,
    values,
    setReading: (bpm: number | "offline") => {
      reading = bpm;
    },
  };
}

it.each([0, "offline"] as const)(
  "keeps the previous bpm only in the short-gap label for %s",
  async (missing) => {
    const { source, values, setReading } = connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(values).toEqual([123]);

    setReading(missing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(values).toEqual([123, 0]);
    expect(source.label).toContain("123");
    expect(source.label).toContain("초 전");

    await vi.advanceTimersByTimeAsync(2000);
    expect(values.slice(1)).toEqual([0, 0, 0]);
    expect(source.label).toContain("123");
    expect(source.label).toContain("초 전");
  },
);

it("expires the previous bpm after eight seconds despite successful HTTP responses with bpm zero", async () => {
  const { source, values, setReading } = connect();
  await vi.advanceTimersByTimeAsync(0);
  setReading(0);

  await vi.advanceTimersByTimeAsync(8000);

  expect(values[0]).toBe(123);
  expect(values.slice(1)).toEqual(Array(8).fill(0));
  expect(source.label).not.toContain("123");
  expect(source.label).toContain("대기");
});

it("returns to a live label and callback value when a valid reading recovers", async () => {
  const { source, values, setReading } = connect();
  await vi.advanceTimersByTimeAsync(0);
  setReading(0);
  await vi.advanceTimersByTimeAsync(2000);
  expect(source.label).toContain("초 전");

  setReading(131);
  await vi.advanceTimersByTimeAsync(1000);

  expect(values).toEqual([123, 0, 0, 131]);
  expect(source.label).toContain("131");
  expect(source.label).not.toContain("초 전");
  expect(source.label).not.toContain("대기");
});

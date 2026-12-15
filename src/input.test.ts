import { expect, it } from "vitest";
import type { EvenHubEvent } from "@evenrealities/even_hub_sdk";
import { input, templeAction } from "./input";
it.each([1, 3, undefined])(
  "supports G2 temple source %s even without eventType",
  (eventSource) => {
    const code = input({ sysEvent: { eventSource } } as EvenHubEvent)!;
    expect(code).toBe(0);
    expect(templeAction("set", code, false, false)).toBe(9);
    for (const page of ["warmup", "rest", "next", "summary"])
      expect(templeAction(page, code, false, false)).toBe(0);
  },
);
it("distinguishes swipe-up in set, confirmation and next", () => {
  expect(templeAction("set", 1, false, false)).toBe(12);
  expect(templeAction("rest", 1, false, false)).toBe(12);
  expect(templeAction("logging", 1, false, false)).toBe(1);
  expect(templeAction("next", 1, false, false)).toBe(1);
});
it("supports both optional capture paths", () => {
  expect(templeAction("set", 0, true, false)).toBe(9);
  expect(templeAction("set", 0, true, true)).toBe(10);
  for (const n of [9, 10]) expect(templeAction("set", n, false, false)).toBe(n);
});

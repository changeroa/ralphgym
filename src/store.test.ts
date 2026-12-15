import { it, expect } from "vitest";
import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import { Store } from "./store";
import { items } from "./sample/routine";
import { begin } from "./session/machine";
it("recovers a current snapshot, then preserves the edited archive after exit", async () => {
  const db = new Map<string, string>();
  const bridge = {
    getLocalStorage: async (k: string) => db.get(k),
    setLocalStorage: async (k: string, v: string) => {
      db.set(k, v);
      return true;
    },
  } as unknown as EvenAppBridge;
  const open = () =>
    new Store(bridge, (e) => {
      throw e;
    });
  const x = begin(items, 100);
  x.page = "rest";
  x.restAt = 99;
  await open().save(x);
  expect((await open().load()).active).toEqual(x);
  x.s.end = 300;
  await open().archive(x.s, [x.s]);
  await open().save(null);
  expect(await open().load()).toEqual({ active: null, history: [x.s] });
});

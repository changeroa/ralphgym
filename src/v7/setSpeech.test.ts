import { afterEach, expect, it, vi } from "vitest";
import { splitSpeech } from "./setSpeech";
afterEach(() => vi.unstubAllGlobals());
it("uses the model result, including context-sensitive counts", async () => {
  const text = "계획은 열둘인데 여덟에서 끝냈어. 다음엔 10개 가능할까?";
  const expected = { reps: 8, memo: "계획은 열둘인데 다음엔 10개 가능할까?" };
  const f = vi.fn().mockResolvedValue({ ok: true, json: async () => expected });
  vi.stubGlobal("fetch", f);
  expect(await splitSpeech(text, "test")).toEqual(expected);
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ text });
});
it.each([null, -1, 1.5, "9"])(
  "keeps the original when analysis fails %s",
  async (reps) => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({ reps, memo: null }),
    }));
    const result = await splitSpeech("여덟 번. 무게가 무거워", "test");
    expect(result.memo).toBe("여덟 번. 무게가 무거워");
    expect(result.reps).toBeUndefined();
  },
);

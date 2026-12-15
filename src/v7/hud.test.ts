import { expect, it, vi } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { paint } from "./hud";
import { act, create, pulse } from "./session";
import { groups } from "./catalog";

it("shows the exercise and set, marks old HR, and separates elapsed time from the set average", () => {
  const w = create(20, groups[1].ids, 1000, true);
  const canvas = createCanvas(576, 288);
  const drawn = vi.spyOn(canvas.getContext("2d"), "fillText");
  function frame(t: number, signal?: { bpm: number; tag: string }) {
    drawn.mockClear();
    paint(canvas as unknown as HTMLCanvasElement, w, t, "", "", 1, signal);
    return drawn.mock.calls.map((row) => row[0]);
  }
  act(w, 3, 61000);
  act(w, 0, 71000);
  pulse(w, 120, 72000);
  pulse(w, 140, 73000);
  pulse(w, 0, 74000);
  expect(frame(74000, { bpm: 140, tag: "1초 전" })).toEqual(
    expect.arrayContaining(["랫 풀다운", "1 / 2세트", "1초 전"]),
  );
  expect(frame(83000, { bpm: 0, tag: "V3 연결 대기" })).toContain(
    "V3 연결 대기",
  );
  act(w, 3, 101000);
  act(w, 3, 121000);
  act(w, 0, 131000);
  expect(frame(140000)).toContain("2 / 2세트");
  act(w, 3, 181000);
  act(w, 14, 191000);
  expect(frame(192000)).toEqual(
    expect.arrayContaining([
      "전체 운동 시간 : 03:10",
      "세트 시간 평균 : 00:40",
      "평균심박 130bpm  ·  최고 140bpm",
    ]),
  );
});

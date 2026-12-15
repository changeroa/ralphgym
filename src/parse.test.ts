import { describe, expect, it } from "vitest";
import { parse } from "./parse";

const target = { weightKg: 80, reps: 8 };

describe("Korean workout records", () => {
  it.each([
    ["80에 8개 괜찮았어", 80, 8, 7],
    ["80에 8개 할 만했어", 80, 8, 8],
    ["80에 7개 마지막 좀 힘들었어", 80, 7, 9],
    ["80에 6개 한계", 80, 6, 10],
    ["80킬로 여덟 개", 80, 8, undefined],
    ["팔십에 여덟 회", 80, 8, undefined],
    ["여덟 번 팔십 킬로", 80, 8, undefined],
    ["칠십칠 점 오 킬로 열두 개", 77.5, 12, undefined],
    ["77.5kg 12회", 77.5, 12, undefined],
    ["90 8", 90, 8, undefined],
    ["8 90", 90, 8, undefined],
    ["80에 8개.", 80, 8, undefined],
    ["팔십에 여덟개.", 80, 8, undefined],
    ["80에8개", 80, 8, undefined],
    ["팔십에여덟개", 80, 8, undefined],
    ["80 킬로, 여덟 개 했어요.", 80, 8, undefined],
    ["80 키로 여덟개", 80, 8, undefined],
    ["80 킬로그램에 8회", 80, 8, undefined],
    ["80 키로그램 8번", 80, 8, undefined],
    ["80 킬로 그램, 8개.", 80, 8, undefined],
    ["80 KG, 여덟개!", 80, 8, undefined],
    ["칠 십 칠 점 오 킬로그램, 열 두 개.", 77.5, 12, undefined],
    ["77.5kg, 12회.", 77.5, 12, undefined],
    ["８０ｋｇ，８개。", 80, 8, undefined],
    ["80에 8개, 마지막 좀 힘들었어요.", 80, 8, 9],
    ["80에 8개. 할만했어.", 80, 8, 8],
    ["80에 8개, RPE 8.", 80, 8, 8],
  ])("parses %s", (text, weightKg, reps, rpe) => {
    expect(parse(text, target)).toEqual({
      kind: "record",
      weightKg,
      reps,
      ...(rpe === undefined ? {} : { rpe, rir: 10 - rpe }),
      filled: [],
      confidence: 0.95,
    });
  });

  it.each([
    ["쉬웠어", 6],
    ["가벼워", 6],
    ["널널", 6],
    ["괜찮았어", 7],
    ["적당해", 7],
    ["좀 묵직", 8],
    ["할 만했어", 8],
    ["마지막 좀 힘들었어", 9],
    ["힘들었어", 9],
    ["한계", 10],
    ["끝까지 갔어", 10],
    ["더는 못 해", 10],
    ["실패", 10],
  ])("maps feeling %s to intensity", (text, rpe) => {
    expect(parse(text, target)).toEqual({
      kind: "record",
      ...target,
      rpe,
      rir: 10 - rpe,
      filled: ["weight", "reps"],
      confidence: 0.475,
    });
  });

  it.each([
    ["RPE 8 쉬웠어", 8, 2],
    ["RIR 2 한계", 8, 2],
    ["RPE 팔 쉬웠어", 8, 2],
  ])("prioritizes explicit intensity: %s", (text, rpe, rir) => {
    expect(parse(`80에 8개 ${text}`, target)).toMatchObject({
      kind: "record",
      ...target,
      rpe,
      rir,
      filled: [],
      confidence: 0.95,
    });
  });

  it.each([
    ["80", ["reps"]],
    ["80킬로", ["reps"]],
    ["팔십", ["reps"]],
    ["80에", ["reps"]],
    ["8개", ["weight"]],
    ["여덟 개", ["weight"]],
    ["8회", ["weight"]],
    ["8번", ["weight"]],
  ])("fills missing values for %s", (text, filled) => {
    const result = parse(text, target);
    expect(result).toMatchObject({ kind: "record", ...target, filled });
    if (result.kind === "record") expect(result.confidence).toBeCloseTo(0.76);
  });

  it("uses the previous weight without marking it as filled", () => {
    expect(parse("같은 무게 7개", target, { weightKg: 77.5, reps: 8 })).toEqual(
      { kind: "record", weightKg: 77.5, reps: 7, filled: [], confidence: 0.95 },
    );
  });

  it.each([
    "하나",
    "둘",
    "셋",
    "넷",
    "다섯",
    "여섯",
    "일곱",
    "여덟",
    "아홉",
    "열",
    "열하나",
    "열둘",
    "열셋",
    "열넷",
    "열다섯",
    "열여섯",
    "열일곱",
    "열여덟",
    "열아홉",
    "스물",
  ])("reads native Korean number %s", (word) => {
    const words = [
      "하나",
      "둘",
      "셋",
      "넷",
      "다섯",
      "여섯",
      "일곱",
      "여덟",
      "아홉",
      "열",
      "열하나",
      "열둘",
      "열셋",
      "열넷",
      "열다섯",
      "열여섯",
      "열일곱",
      "열여덟",
      "열아홉",
      "스물",
    ];
    expect(parse(`${word}개`, target)).toMatchObject({
      kind: "record",
      reps: words.indexOf(word) + 1,
    });
  });

  it("applies the 20 percent penalty only beyond the boundary", () => {
    const previous = { weightKg: 100, reps: 8 };
    expect(parse("120kg 8개", target, previous, 0.9)).toMatchObject({
      confidence: 0.9,
    });
    expect(parse("121kg 8개", target, previous, 0.9)).toMatchObject({
      confidence: 0.54,
    });
    expect(parse("79kg 8개", target, previous, 0.9)).toMatchObject({
      confidence: 0.54,
    });
  });
});

describe("commands and unsupported input", () => {
  it.each([
    ["마지막 거 7개로", { kind: "edit", field: "reps", value: 7 }],
    ["무게 77.5로", { kind: "edit", field: "weight", value: 77.5 }],
    ["무게 칠십칠 점 오로", { kind: "edit", field: "weight", value: 77.5 }],
    ["취소", { kind: "cancel" }],
    ["순서 바꿔", { kind: "swap" }],
    ["휴식 2분", { kind: "restMax", sec: 120 }],
    ["휴식 이 분 삼십 초", { kind: "restMax", sec: 150 }],
    ["세트 끝", { kind: "endExercise" }],
    ["취소!!", { kind: "cancel" }],
    ["순서, 바꿔.", { kind: "swap" }],
    ["세트 끝.", { kind: "endExercise" }],
    ["휴식, 2분 30초.", { kind: "restMax", sec: 150 }],
    ["마지막 거, 일곱 개로.", { kind: "edit", field: "reps", value: 7 }],
    [
      "무게 77.5킬로로 바꿔 줘.",
      { kind: "edit", field: "weight", value: 77.5 },
    ],
  ])("parses %s", (text, expected) =>
    expect(parse(text, target)).toEqual(expected),
  );

  it.each([
    "",
    "안녕하세요",
    "같은 무게 8개",
    "휴식",
    "8.5개",
    "-80kg 8개",
    "RPE 11",
    "0개",
    "오늘 80명이 왔어",
    "사과 여덟개 샀어",
    "오늘은 80에 만나자",
    "이 영화 괜찮았어",
    "시험 실패했어",
    "순서 바꿔 달라고 하지 마",
    "세트 끝나면 알려줘",
    "휴식 2분 뒤에 전화해",
    "80kg 80kg 8개",
    "80kg 8개 7개",
    "마지막 거 -7개로",
    "무게 -77.5로",
    "휴식 -2분",
    "80kg 8개 아닌데",
  ])("returns unknown for %s", (text) => {
    expect(parse(text, target)).toEqual({ kind: "unknown", text });
  });
});

describe("natural spoken exercise reports", () => {
  const lightTarget = { weightKg: 10, reps: 8 };
  it.each([
    "체스트 프레스 10킬로 8개 했어요",
    "10키로에 여덟 개 했어",
    "10kg 8회 완료",
    "바벨 벤치 프레스 10킬로 8개 했습니다",
    "케이블 플라이 10키로 8번 완료했어요",
  ])("records %s", (text) => {
    expect(parse(text, lightTarget)).toEqual({
      kind: "record",
      ...lightTarget,
      filled: [],
      confidence: 0.95,
    });
  });

  it.each(["2개", "두 개", "두 번"])(
    "separates remaining reps: %s",
    (remaining) => {
      expect(
        parse(`10키로 8개 했고 ${remaining} 더 할 수 있었어요`, lightTarget),
      ).toEqual({
        kind: "record",
        ...lightTarget,
        rpe: 8,
        rir: 2,
        filled: [],
        confidence: 0.95,
      });
    },
  );

  it.each([
    ["8개 했습니다", ["weight"]],
    ["십 킬로", ["reps"]],
    ["여덟 번", ["weight"]],
  ])("marks omitted values for %s", (text, filled) => {
    expect(parse(text as string, lightTarget)).toMatchObject({
      kind: "record",
      ...lightTarget,
      filled,
    });
  });

  it.each([
    "사과 10킬로 8개 했어요",
    "체스트 프레스",
    "체스트 프레스 오늘은 안 했어요",
    "체스트 프레스 10킬로 8개 할 거예요",
    "10키로 8개 했고 2개 더 샀어요",
    "10키로 8개 했고 11개 더 할 수 있었어요",
    "10키로 8개 했고 2.5개 더 할 수 있었어요",
    "10키로 8개 했고 2세트 했어요",
    "체스트 프레스 10킬로 8개 안 했어요",
  ])("keeps unrelated or ambiguous prose unknown: %s", (text) => {
    expect(parse(text, lightTarget)).toEqual({ kind: "unknown", text });
  });
});

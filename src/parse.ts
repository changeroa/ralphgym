import type { Target } from "./model";

export type Parsed =
  | {
      kind: "record";
      weightKg: number;
      reps: number;
      rpe?: number;
      rir?: number;
      filled: ("weight" | "reps")[];
      confidence: number;
    }
  | { kind: "edit"; field: "reps" | "weight"; value: number }
  | { kind: "cancel" }
  | { kind: "swap" }
  | { kind: "restMax"; sec: number }
  | { kind: "endExercise" }
  | { kind: "unknown"; text: string };

type SetValues = Pick<Target, "weightKg" | "reps">;

const native: Record<string, number> = {
  하나: 1,
  한: 1,
  둘: 2,
  두: 2,
  셋: 3,
  세: 3,
  넷: 4,
  네: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
  열: 10,
  열하나: 11,
  열한: 11,
  열둘: 12,
  열두: 12,
  열셋: 13,
  열세: 13,
  열넷: 14,
  열네: 14,
  열다섯: 15,
  열여섯: 16,
  열일곱: 17,
  열여덟: 18,
  열아홉: 19,
  스물: 20,
  스무: 20,
};
const digits: Record<string, number> = {
  영: 0,
  공: 0,
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  육: 6,
  칠: 7,
  팔: 8,
  구: 9,
};
const sino = "[영공일이삼사오육칠팔구십백]";
const integer = `(?:\\d+|${Object.keys(native)
  .sort((a, b) => b.length - a.length)
  .map((word) => [...word].join("\\s*"))
  .join("|")}|${sino}(?:\\s*${sino})*)`;
const numberPattern = `${integer}(?:\\s*[.점]\\s*(?:\\d+|[영공일이삼사오육칠팔구](?:\\s*[영공일이삼사오육칠팔구])*))?`;

function readNumber(raw: string): number {
  const value = raw.replace(/\s/g, "");
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  const [whole, fraction] = value.split(/[.점]/);
  let result = /^\d+$/.test(whole) ? Number(whole) : native[whole];
  if (result === undefined) {
    result = 0;
    let digit = 0;
    for (const char of whole) {
      if (char === "십" || char === "백") {
        result += (digit || 1) * (char === "십" ? 10 : 100);
        digit = 0;
      } else digit = digits[char];
    }
    result += digit;
  }
  if (fraction)
    result += Number(`0.${[...fraction].map((c) => digits[c] ?? c).join("")}`);
  return result;
}

const weightUnit = "(?:킬로그램|키로그램|킬로|키로|kg)";

function numbers(text: string) {
  const pattern = new RegExp(
    `(?<![가-힣a-z\\d.])(${numberPattern})\\s*(${weightUnit}(?:\\s*에)?|에|개|회|번|분|초)?(?=$|[^가-힣a-z\\d.]|로|에|만|했|했어요)`,
    "gi",
  );
  return [...text.matchAll(pattern)].map((match) => ({
    value: readNumber(match[1]),
    unit: match[2]?.toLowerCase(),
    raw: match[0],
  }));
}

const feelings: [string, number][] = [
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
];

export function parse(
  text: string,
  target: SetValues,
  previous?: SetValues,
  confidence = 0.95,
): Parsed {
  const unknown: Parsed = { kind: "unknown", text };
  // Keep decimal points, but treat Whisper's sentence punctuation as separators.
  const normalized = text
    .normalize("NFKC")
    .replace(/\.(?!\d)/g, " ")
    .replace(/(^|[^\d])\./g, "$1 ")
    .replace(/[,!?，。！？:;…“”"'‘’]/g, " ")
    .replace(/(?:킬|키)\s*로(?:\s*그\s*램)?/g, (unit) =>
      unit.replace(/\s/g, ""),
    )
    .replace(/에(?=[\d영공일이삼사오육칠팔구십백한두세네다여아열스])/g, "에 ")
    .trim()
    .replace(/\s+/g, " ");
  if (/^취소(?:해\s*줘)?$/.test(normalized)) return { kind: "cancel" };
  if (/^순서\s*바꿔(?:\s*줘)?$/.test(normalized)) return { kind: "swap" };
  if (/^세트\s*끝$/.test(normalized)) return { kind: "endExercise" };
  if (/^휴식\s*/.test(normalized)) {
    const durations = numbers(normalized).filter(
      (n) => n.unit === "분" || n.unit === "초",
    );
    const sec = durations.reduce(
      (sum, n) => sum + n.value * (n.unit === "분" ? 60 : 1),
      0,
    );
    let residue = normalized.replace(/^휴식\s*/, "");
    for (const n of durations) residue = residue.replace(n.raw, " ");
    return sec > 0 && !residue.trim() ? { kind: "restMax", sec } : unknown;
  }
  if (/마지막\s*거|무게\s*.+로/.test(normalized)) {
    const edit = normalized.match(
      new RegExp(
        `^(마지막\\s*거|무게)\\s*(${numberPattern})\\s*(${weightUnit}|개|회|번)?\\s*로(?:\\s*(?:바꿔|수정해)(?:\\s*줘)?)?$`,
        "i",
      ),
    );
    if (!edit) return unknown;
    const values = [{ value: readNumber(edit[2]) }];
    if (values.length !== 1) return unknown;
    const field = /무게/.test(normalized) ? "weight" : "reps";
    const value = values[0].value;
    return value >= 0 &&
      (field === "weight" || (Number.isInteger(value) && value > 0))
      ? { kind: "edit", field, value }
      : unknown;
  }

  let explicitRpe: number | undefined;
  let explicitRir: number | undefined;
  let invalidIntensity = false;
  let remainder = normalized.replace(
    new RegExp(`\\b(RPE|RIR)\\s*(${numberPattern})(?![가-힣\\d.])`, "gi"),
    (_match, kind: string, raw: string) => {
      const value = readNumber(raw);
      if (value < 0 || value > 10) invalidIntensity = true;
      if (kind.toUpperCase() === "RPE") explicitRpe = value;
      else explicitRir = value;
      return " ";
    },
  );
  if (invalidIntensity) return unknown;
  const feeling = feelings
    .filter(([phrase]) =>
      new RegExp(phrase.replace(/ /g, "\\s*"), "u").test(normalized),
    )
    .sort((a, b) => b[0].length - a[0].length)[0];
  // A bounded exercise vocabulary avoids treating arbitrary prefixes as names.
  remainder = remainder.replace(
    /^(?:(?:바벨|덤벨|머신|케이블)\s*)?(?:(?:인클라인|디클라인)\s*(?:덤벨\s*)?)?(?:체스트\s*프레스|벤치(?:\s*프레스)?|프레스|플라이|푸시\s*다운|랫\s*풀\s*다운|스쿼트|데드\s*리프트|레그\s*프레스)(?:로|는|을|를)?(?=\s|\d)\s*/,
    "",
  );
  remainder = remainder.replace(
    new RegExp(
      `(${numberPattern})\\s*(?:개|회|번)\\s*더\\s*할\\s*수\\s*있었(?:어요|어|습니다)(?=$|\\s)`,
      "g",
    ),
    (_match, raw: string) => {
      const value = readNumber(raw);
      if (
        !Number.isInteger(value) ||
        value < 0 ||
        value > 10 ||
        explicitRir !== undefined
      )
        invalidIntensity = true;
      else explicitRir = value;
      return " ";
    },
  );
  if (invalidIntensity) return unknown;
  const rpe =
    explicitRpe ??
    (explicitRir !== undefined ? 10 - explicitRir : feeling?.[1]);
  const rir = explicitRir ?? (rpe !== undefined ? 10 - rpe : undefined);
  for (const [phrase] of [...feelings].sort(
    (a, b) => b[0].length - a[0].length,
  )) {
    remainder = remainder.replace(
      new RegExp(phrase.replace(/ /g, "\\s*"), "g"),
      " ",
    );
  }
  const sameWeight = /같은\s*무게/.test(remainder);
  if (sameWeight && !previous) return unknown;
  remainder = remainder.replace(/같은\s*무게/, " ");
  let weight = sameWeight ? previous!.weightKg : undefined;
  let reps: number | undefined;
  const bare: number[] = [];
  for (const { value, unit, raw } of numbers(remainder)) {
    remainder = remainder.replace(raw, " ");
    if (
      unit &&
      new RegExp(`^(?:${weightUnit}(?:\\s*에)?|에)$`, "i").test(unit)
    ) {
      if (weight !== undefined) return unknown;
      weight = value;
    } else if (unit && ["개", "회", "번"].includes(unit)) {
      if (reps !== undefined) return unknown;
      reps = value;
    } else if (!unit) bare.push(value);
    else return unknown;
  }
  // Unknown content must not turn incidental numbers or feelings into a set.
  if (
    !/^(?:\s|했어(?:요)?|했습니다|했음|했는데|했고|완료(?:했어(?:요)?|했습니다)?|요)*$/.test(
      remainder,
    )
  )
    return unknown;
  if (bare.length === 2 && weight === undefined && reps === undefined) {
    weight = Math.max(...bare);
    reps = Math.min(...bare);
  } else if (bare.length === 1) {
    const value = bare[0];
    if (
      weight === undefined &&
      (reps !== undefined ||
        Math.abs(value - target.weightKg) <= Math.abs(value - target.reps))
    )
      weight = value;
    else if (reps === undefined) reps = value;
    else return unknown;
  } else if (bare.length) return unknown;
  if (weight === undefined && reps === undefined && rpe === undefined)
    return unknown;
  if (
    (weight !== undefined && weight < 0) ||
    (reps !== undefined && (!Number.isInteger(reps) || reps <= 0))
  )
    return unknown;
  // Negative numbers must not be silently read as positive values.
  if (/-\s*\d/.test(normalized)) return unknown;
  const filled: ("weight" | "reps")[] = [];
  if (weight === undefined) filled.push("weight");
  if (reps === undefined) filled.push("reps");
  const weightKg = weight ?? target.weightKg;
  let score = filled.length === 0 ? 1 : filled.length === 1 ? 0.8 : 0.5;
  if (
    previous &&
    previous.weightKg > 0 &&
    Math.abs(weightKg - previous.weightKg) / previous.weightKg > 0.2
  )
    score *= 0.6;
  return {
    kind: "record",
    weightKg,
    reps: reps ?? target.reps,
    ...(rpe !== undefined ? { rpe, rir } : {}),
    filled,
    confidence: confidence * score,
  };
}

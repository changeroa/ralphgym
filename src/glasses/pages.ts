import {
  advice,
  current,
  sets,
  restInfo,
  type State,
} from "../session/machine";
import { summarize } from "../rules";
export function clock(t: number) {
  const n = Math.floor(Math.max(0, t));
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
function bar(p: number) {
  const n = Math.max(0, Math.min(12, Math.round(p * 12)));
  return "━".repeat(n) + "─".repeat(12 - n);
}
export function lines(
  x: State | null,
  now: number,
  speed: number,
  toggle: boolean,
  notice: string,
  polarLabel?: string,
) {
  if (!x)
    return [
      "G2 WORKOUT",
      "가슴 · 삼두    4종목 / 13세트",
      "안경 다리 터치패드로 조작",
      "한 번 터치 = 워밍업 시작",
      polarLabel ?? "심박 샘플 · 음성 인식 / 휴식 " + speed + "배속",
      " ",
    ];
  const { s, bpm, warm, page } = x,
    a = current(x),
    logs = sets(x),
    n = logs.length,
    last = logs.at(-1);
  const polar = x.hrSource === "polar";
  const validHr = !polar || bpm > 0;
  const validPeak = !polar || x.peak > 0;
  const hr = polar
    ? validHr
      ? "♥ " + bpm + " bpm · Polar V3"
      : "Polar V3 연결 대기"
    : "♥ " + bpm + " 샘플";
  const hint =
    notice ||
    x.error ||
    (toggle ? "누르기 = 녹음 시작 / 종료" : "길게 눌러 말하기 · 놓으면 인식");
  const target = a.weightKg + "kg × " + a.reps + " · RIR " + a.rir;
  const r = restInfo(x, now, speed),
    ok =
      x.ok && (x.ok === "time" || (validHr && validPeak))
        ? "다음 세트 OK" + (x.ok === "time" ? " (시간)" : "")
        : "휴식 " + clock(r.elapsed);
  switch (page) {
    case "warmup":
      return [
        hr + (validHr ? "   준비 " + bar((bpm - 95) / 20) : ""),
        a.name + " 워밍업",
        [
          "빈 봉 ×12",
          a.weightKg * 0.5 + "kg ×8",
          +(a.weightKg * 0.7).toFixed(1) + "kg ×4",
        ]
          .map((v, i) => (i < warm ? "+ " : i === warm ? "▶ " : "") + v)
          .join("  "),
        validHr
          ? "심박 준비 100–120" + (polar ? " bpm" : " 샘플")
          : "심박 연결 후 준비 상태 표시",
        warm === 3
          ? validHr && bpm >= 100 && bpm <= 120
            ? "본세트 시작"
            : "준비 중 · 바로 시작 가능"
          : warm + " / 3 완료",
        notice || (warm === 3 ? "터치 = 본세트 시작" : "터치 = 세트 완료"),
      ];
    case "set":
      return [
        hr + "    경과 " + clock((now - x.at) / 1000),
        a.name + "   " + (n + 1) + " / " + a.sets + "세트",
        "목표 " + target,
        last
          ? "직전 " +
            last.weightKg +
            "kg × " +
            last.reps +
            " · RPE " +
            (last.rpe ?? "–")
          : "첫 세트",
        "↑ 종목 종료 · 두 번 터치 요약",
        hint,
      ];
    case "logging": {
      const p = x.pending!;
      return [
        hr + "   " + (n + 1) + " / " + a.sets + "세트",
        x.edit ? "반복 수정" : p.sample ? "샘플 기록" : "음성 인식",
        p.utterance.slice(0, 26),
        p.weightKg +
          "kg × " +
          p.reps +
          " · RPE " +
          (p.rpe ?? "–") +
          " / RIR " +
          (p.rir ?? "–"),
        x.edit
          ? "누르기 −1 · ↑ 저장"
          : p.confidence < 0.7
            ? "맞으면 누르기 · 길게 재시도"
            : "2초 후 저장",
        notice || (x.edit ? "↓ 취소" : "↓ 취소 · ↑ 수정"),
      ];
    }
    case "feedback":
      return [
        hr,
        "기록 완료 · " + a.short + " " + n + "세트",
        last!.weightKg + "kg × " + last!.reps + " · RPE " + (last!.rpe ?? "–"),
        advice(x),
        "휴식 시작",
        " ",
      ];
    case "rest":
      return [
        ok + "   최소 " + clock(r.min) + " · 최대 " + clock(r.max),
        hr + (validHr && validPeak ? " → 목표 " + r.target + " 미만" : ""),
        validHr && validPeak
          ? "회복 " + bar((x.peak - bpm) / Math.max(1, x.peak - r.target))
          : validPeak
            ? "심박 연결 대기 · 시간 기준 휴식"
            : "세트 최고 심박 없음 · 시간 기준 휴식",
        "다음 " +
          a.short +
          " " +
          (n + 1) +
          "세트 · " +
          a.weightKg +
          "kg × " +
          a.reps,
        advice(x),
        notice || x.error || "터치 다음 세트 · ↑ 종목 종료",
      ];
    case "next": {
      const b = s.items[x.i + 1],
        eta = new Date(
          now +
            s.items.slice(x.i + 1).reduce((t, it) => t + it.sets * 150000, 0),
        );
      return [
        "남은 " +
          (s.items.length - x.i - 1) +
          "종목 · 종료 예상 " +
          eta.toTimeString().slice(0, 5),
        b.name,
        b.sets + " × " + b.reps + " · " + b.weightKg + "kg · RIR " + b.rir,
        "지난주 " + b.last + "kg " + b.history.join("/"),
        ok + "   " + hr,
        notice || x.error || "누르기 시작 · ↑ 순서 교체",
      ];
    }
    case "summary": {
      const z = summarize(s),
        parts = s.items.map((it, i) => it.short + " " + z.volumes[i]);
      return [
        "오늘의 운동   " + clock((s.end - s.start) / 1000),
        "총 볼륨 " +
          z.volume.toLocaleString() +
          "kg · " +
          s.logs.length +
          "세트",
        z.prs[0] ?? "오늘의 기록",
        parts.slice(0, 2).join(" · "),
        parts.slice(2).join(" · ") || " ",
        "두 번 터치 = 종료",
      ];
    }
  }
}

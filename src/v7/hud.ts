import { comparison } from "./recovery";
import { prompt } from "./setSpeech";
import { groups } from "./catalog";
import {
  type Workout,
  elapsed,
  remaining,
  machine,
  item,
  logs,
  average,
} from "./session";
const pad = (n: number) => String(n).padStart(2, "0");
const time = (date: number) => new Date(date).toTimeString().slice(0, 5);
const clock = (s: number, long = false) =>
  (long ? pad(Math.floor(s / 60)) : Math.floor(s / 60)) +
  ":" +
  pad(Math.floor(s % 60));
const bright = "#39fa40",
  mid = "#23b030",
  low = "#1e8226",
  dark = "#175421";
export function paint(
  canvas: HTMLCanvasElement,
  w: Workout | null,
  now: number,
  hr: string,
  notice: string,
  group = 0,
  signal?: { bpm: number; tag: string },
) {
  const c = canvas.getContext("2d")!;
  c.fillStyle = "black";
  c.fillRect(0, 0, 576, 288);
  function font(size: number) {
    c.font =
      "800 " +
      size +
      'px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    c.textBaseline = "middle";
  }
  function text(
    s: string,
    x: number,
    y: number,
    size = 20,
    color = bright,
    align: CanvasTextAlign = "left",
    max = 530,
  ) {
    font(size);
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y, max);
  }
  function center(s: string, y: number, size = 22, color = bright, max = 530) {
    text(s, 288, y, size, color, "center", max);
  }
  function right(s: string, y: number, size = 20, color = mid, max = 295) {
    text(s, 552, y, size, color, "right", max);
  }
  function rect(
    x: number,
    y: number,
    width: number,
    height: number,
    r: number,
    color = bright,
    fill = true,
    stroke = 2,
  ) {
    c.beginPath();
    c.roundRect(x, y, width, height, r);
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = stroke;
    fill ? c.fill() : c.stroke();
  }
  function line(
    x: number,
    y: number,
    width: number,
    height: number,
    color = dark,
  ) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  function chip(s: string, x: number, y: number, size = 19, color = bright) {
    font(size);
    const width = Math.ceil(c.measureText(s).width) + 17;
    rect(x, y - 13, width, 26, 5, color, false);
    text(s, x + width / 2, y + 1, size, color, "center");
    return x + width + 11;
  }
  function footer(key: string, action: string, extra = "") {
    line(24, 236, 528, 1);
    const x = chip(key, 25, 262);
    text(action, x, 263, 20, bright, "left", Math.min(290, 376 - x));
    if (w && w.phase !== "done") {
      const pos = chip("두 번 탭", 392, 262, 18);
      text(w.phase === "set" ? "시간만" : "다음", pos, 263, 19);
    } else if (extra) right(extra, 263, 19);
  }
  function metric(
    value: number | string,
    unit: string,
    x: number,
    y: number,
    size = 52,
  ) {
    font(size);
    const nw = c.measureText(String(value)).width;
    font(28);
    const uw = c.measureText(unit).width;
    const left = x - (nw + uw + 5) / 2;
    text(String(value), left, y, size);
    text(unit, left + nw + 5, y + 8, 28);
  }
  function header(title: string) {
    const sample = w?.s.hrSource !== "polar";
    const b = sample
      ? w?.bpm
      : signal?.tag === "V3"
        ? w?.bpm || signal.bpm
        : (signal?.bpm ?? w?.bpm);
    if (w?.phase === "done") {
      text("오늘의 운동", 24, 30, 22);
    } else if (!sample && !b) {
      text("♥", 24, 29, 22);
      text(signal?.tag ?? "V3 연결 대기", 50, 30, 18, bright, "left", 108);
    } else {
      const label = b ? String(b) : "–";
      text("♥", 24, 29, 22);
      text(label, 47, 30, 21);
      font(21);
      const offset = 50 + c.measureText(label).width;
      text("bpm", offset, 32, 14);
      const source = sample ? "샘플" : (signal?.tag ?? "V3");
      text(
        source,
        157,
        30,
        source === "V3" ? 14 : 13,
        source.includes("초 전") ? bright : mid,
        "right",
        Math.min(44, 157 - offset - 29),
      );
    }
    line(168, 17, 1, 24);
    text(title, 183, 30, 20, bright, "left", 205);
    if (w?.phase === "done") {
      right(time(w.s.end || now), 30, 20, mid);
      return;
    }
    const stamp =
      clock(w!.s.elapsedSec ?? elapsed(w!, now) / 1000, true) +
      " · " +
      time(w!.s.end || now);
    right(stamp, 30, 20, low, 121);
    font(20);
    const x = 552 - Math.min(121, c.measureText(stamp).width) - 14;
    rect(x - 7, 22, 14, 14, 7, low, false, 1.5);
    line(x - 3, 19, 6, 2, low);
    line(x, 24, 1.5, 6, low);
    line(x, 29, 4, 1.5, low);
  }
  if (!w) {
    text("오늘의 운동 부위", 24, 30, 24);
    right(hr, 30, 18);
    groups.forEach(({ part }, i) => {
      const x = 24 + (i % 3) * 180,
        y = 65 + Math.floor(i / 3) * 67,
        selected = group === i;
      rect(x, y, 168, 56, 9, selected ? bright : mid, selected);
      text(part, x + 84, y + 29, 26, selected ? "black" : bright, "center");
    });
    center(
      groups[group].ids.map((id) => machine(id).name).join("  ·  "),
      215,
      18,
      mid,
    );
    footer("탭", "5분 자유 워밍업 시작", "↑ ↓ 부위 선택");
    return;
  }
  const a = item(w),
    m = machine(a.id),
    n = logs(w).length + 1;
  const rest = Math.ceil(remaining(w, now) / 1000);
  const setTime = clock(Math.max(0, ((w.stopAt ?? now) - w.at) / 1000), true);
  const goal = (w.goalUntil ?? 0) > now;
  const title = a.name + " · " + n + "/" + a.sets;
  const phaseTitle = {
    warmup: a.part + " 자유 워밍업",
    setup: title,
    adjust: title,
    set: goal ? title : "세트   " + setTime,
    rest: "휴식 중",
    move: "다음 기구",
    done: w.s.logs.length
      ? new Set(w.s.logs.map((l) => l.id)).size +
        "종목 · " +
        w.s.logs.length +
        "세트 완료"
      : "운동 종료",
  };
  header(notice ? "음성 기록" : phaseTitle[w.phase]);
  if (notice || w.message) {
    if (notice.includes("듣고")) {
      const [first, second] = prompt.split(" 궁금한");
      center(first, 110, 31);
      center("궁금한" + second, 155, 31);
    } else center(notice || w.message, 135, 29);
    if (notice.includes("놓으면")) footer("손 떼기", "기록 저장");
    else if (notice.includes("듣고")) footer("탭", "기록 저장");
    else if (notice.includes("인식 중")) footer("음성", "저장 중");
    else footer(w.phase === "rest" ? "길게 누르기" : "탭", "음성 기록");
    return;
  }
  if (w.transitionAt && now - w.transitionAt < (w.repLabel ? 3000 : 1450)) {
    const age = now - w.transitionAt;
    if (w.repLabel && age < 1450) {
      center(w.repLabel, 139, 64);
      return;
    }
    const frame = Math.min(
      2,
      Math.floor((age - (w.repLabel ? 1450 : 0)) / 470),
    );
    center(w.transitionText, 113 - frame * 3, 36);
    center(w.transitionDetail, 161 - frame * 3, 23);
    line(24, 236, 528, 1);
    text(a.part, 24, 263, 19);
    right(phaseTitle[w.phase], 263, 19, bright);
    return;
  }
  switch (w.phase) {
    case "warmup":
      center(clock(rest, true), 121, 54);
      center(w.pause ? "잠시 멈췄어요" : "자유롭게 몸을 풀어요", 178, 23);
      footer("탭", w.pause ? "계속하기" : "잠시 멈춤");
      break;
    case "setup":
    case "adjust":
      center(w.kg + " kg × " + w.reps + "회", 121, 34);
      center(w.phase === "setup" ? m.guide.join(" ") : m.form, 168, 23);
      footer("탭", "세트 시작");
      break;
    case "set":
      if (goal) {
        metric(w.reps, "회", 288, 120);
        center(m.form, 174, 23);
        footer("탭", "음성 기록");
      } else {
        center(a.name, 110, 36);
        center(n + " / " + a.sets + "세트", 164, 28);
        footer("길게 누르기", "기록  ·  탭으로 목표 확인");
      }
      break;
    case "move":
      center(a.name, 119, 36);
      center("기구 " + (w.index + 1) + " / " + w.s.items.length, 166, 24);
      footer("탭", "기구에 도착했어요");
      break;
    case "rest": {
      text("남은 휴식", 144, 122, 21, bright, "center");
      text(clock(rest, true), 144, 180, 56, bright, "center");
      const diff = comparison(
        w.recovery,
        now,
        !!w.bpm && (!signal || signal.tag === "V3"),
      );
      text("세트 직후 대비", 302, 99, 18);
      right(diff.value, 99, 20, bright);
      if (diff.note) right(diff.note, 68, 16, mid);
      const vals = w.series.filter(Boolean),
        lo = Math.min(...vals),
        hi = Math.max(...vals);
      c.lineWidth = 2.5;
      c.strokeStyle = bright;
      c.beginPath();
      let lastPoint: number[] = [];
      w.series.forEach((v, i) => {
        if (!v) return;
        const x = 302 + (244 * i) / Math.max(1, w.series.length - 1),
          y = 173 - (46 * (v - lo)) / Math.max(1, hi - lo);
        if (w.series[i - 1]) c.lineTo(x, y);
        else c.moveTo(x, y);
        lastPoint = [x, y];
      });
      c.stroke();
      if (lastPoint.length) rect(lastPoint[0] - 4, lastPoint[1] - 4, 8, 8, 4);
      if (w.repLabel) center("직전 세트 " + w.repLabel, 221, 19, mid);
      footer("탭", "30초 추가");
      break;
    }
    case "done": {
      const total = w.s.elapsedSec ?? Math.round(elapsed(w, now) / 1000);
      center("전체 운동 시간 : " + clock(total, true), 85, 30);
      center("세트 시간 평균 : " + clock(average(w), true), 136, 30);
      const reading = (v?: number) => (v ? v + "bpm" : "미측정");
      center(
        "평균심박 " +
          reading(w.s.hrAvg) +
          "  ·  최고 " +
          reading(w.s.hrMax) +
          (w.s.hrSource === "sample" ? " (샘플)" : ""),
        191,
        25,
      );
      footer("두 번 탭", "종료", "폰에서 상세 기록");
      break;
    }
  }
}

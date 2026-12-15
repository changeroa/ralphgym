import { prompt } from "./setSpeech";
import type { Session } from "../model";
import { groups, machine } from "./catalog";
import { generateReport } from "./report";
import "./phone.css";

type Props = {
  transcript?: string;
  finished?: Session;
  minutes: number;
  group: number;
  order: string[];
  hr: string;
  status: string;
  active: boolean;
  canvas: HTMLCanvasElement;
  history: Session[];
  onGroup: (index: number) => void;
  onPlan: (minutes: number, order: string[]) => void;
  onStart: () => void;
  onInput: (key: number) => void;
};
let props: Props;
let root: HTMLElement;
let mainKey = "";
let journalKey = "";
const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const duration = (seconds: number) => {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
};
function setup() {
  root.querySelector<HTMLElement>(".v7-main")!.innerHTML =
    `<section class="v7-phone" aria-label="운동 준비"><header class="v7-card-head"><strong>첫 세트</strong><span>EVEN G2</span></header><h1>오늘의 운동 설정</h1><p class="v7-subtitle">부위를 고르면 세 가지 기구를 안내해요.</p><div class="v7-parts" role="group" aria-label="운동 부위">${groups.map((group, index) => `<button type="button" data-group="${index}" aria-pressed="${props.group === index}" class="${props.group === index ? "is-selected" : ""}">${escape(group.part)}</button>`).join("")}</div><div class="v7-list-head"><h2>${escape(groups[props.group]?.part ?? "오늘의")} 기구 운동</h2><span>각 종목 2세트</span></div><p class="v7-warmup">자유 워밍업 5분 · 편하게 몸을 풀어요</p><ol class="v7-routine">${props.order
      .slice(0, 3)
      .map((id, i) => {
        const exercise = machine(id);
        return `<li><span class="v7-number">${String(i + 1).padStart(2, "0")}</span><strong>${escape(exercise?.name ?? id)}</strong><span class="v7-preset"><b>${escape(exercise?.kg ?? 0)}</b> kg <b>10</b> 회</span></li>`;
      })
      .join(
        "",
      )}</ol><button type="button" class="v7-primary" data-start>안경으로 시작</button><div class="v7-guidance"><h2>안경 다리 터치</h2><strong>탭은 시작과 확인, 길게 눌러 말하기</strong><p>운동 중 탭하면 목표가 5초 동안 보여요.</p><h2>세트 음성 기록</h2><strong>${prompt}</strong><p>손을 떼면 횟수와 메모가 나뉘어 저장되고 다음 단계로 넘어가요. 음성을 맥에서 글로 변환한 뒤 인식된 문장을 OpenAI로 보내 횟수와 메모를 분리해요. 운동을 마치면 참고 영상 PDF를 만들어요.</p></div><div class="v7-connection"><strong class="v7-hr"></strong><p>안경에서 운동 안내와 시간을 확인하세요.</p></div></section>`;
}
const sessionSeconds = (session: Session) =>
  session.elapsedSec ??
  Math.max(0, Math.round(((session.end || Date.now()) - session.start) / 1000));
const downloads = new Map<string, { url: string; file: File }>();
const pdfState = new Map<string, "loading" | "error" | "ready">();
function pdfButton(session: Session) {
  if (!session.logs.some((log) => log.memo)) return "";
  const state = pdfState.get(session.id);
  return `<div class="v7-pdf"><button type="button" class="v7-secondary" data-pdf="${escape(session.id)}" ${state === "loading" ? "disabled" : ""}>${state === "loading" ? "PDF 만드는 중…" : state === "error" ? "리포트 다시 만들기" : "운동 리포트 PDF 받기"}</button><p class="v7-pdf-status" role="status">${state === "error" ? "PDF를 만들지 못했어요. 다시 시도해 주세요." : ""}</p></div>`;
}
function summary(session: Session) {
  const hr = session.hr
    .map((value) => value[1])
    .filter((value) => Number.isFinite(value) && value > 0);
  const avg =
    session.hrAvg ??
    (hr.length
      ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length)
      : undefined);
  const max = session.hrMax ?? (hr.length ? Math.max(...hr) : undefined);
  const rows = session.items
    .map((item) => {
      const logs = session.logs.filter((log) => log.id === item.id);
      return `<tr><th scope="row">${escape(item.name)}</th>${[0, 1].map((index) => `<td>${logs[index]?.durationSec === undefined ? "—" : duration(logs[index].durationSec!) + (logs[index].reps ? " · " + logs[index].reps + "회" : "")}</td>`).join("")}</tr>`;
    })
    .join("");
  const total = session.logs.reduce(
    (sum, log) => sum + (log.durationSec ?? 0),
    0,
  );
  root.querySelector<HTMLElement>(".v7-main")!.innerHTML =
    `<section class="v7-phone v7-summary" aria-label="운동 요약"><header class="v7-card-head"><strong>첫 세트</strong><span>기록 저장됨</span></header><h1>${escape(session.items[0]?.part ?? "오늘의")} 기구 운동</h1><p class="v7-subtitle">오늘의 운동 브리핑</p><dl class="v7-metrics"><div><dt>총 운동 시간</dt><dd>${duration(sessionSeconds(session))}</dd></div><div><dt>완료한 세트</dt><dd>${session.logs.length}세트</dd></div><div><dt>평균 심박${session.hrSource === "sample" ? " (샘플)" : ""}</dt><dd>${avg ?? "—"}<small> bpm</small></dd></div><div><dt>최고 심박${session.hrSource === "sample" ? " (샘플)" : ""}</dt><dd>${max ?? "—"}<small> bpm</small></dd></div></dl><div class="v7-list-head"><h2>세트별 소요 시간</h2><span>분 : 초</span></div><table class="v7-summary-table"><thead><tr><th scope="col">운동</th><th scope="col">1세트</th><th scope="col">2세트</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row" colspan="2">세트 운동 합계</th><td>${duration(total)}</td></tr></tfoot></table><p class="v7-summary-note">워밍업과 휴식, 이동 시간은 총 운동 시간에 포함돼요.</p>${pdfButton(session)}<button type="button" class="v7-primary" data-key="3">완료</button></section>`;
}
function live() {
  root.querySelector<HTMLElement>(".v7-main")!.innerHTML =
    `<section class="v7-live" aria-label="운동 제어"><header class="v7-card-head"><strong>첫 세트</strong><span>안경으로 운동 중</span></header><div class="v7-preview" aria-label="안경 화면 미리보기"></div><p class="v7-transcript" aria-live="polite" hidden></p><div class="v7-live-info"><strong class="v7-hr"></strong><span class="v7-status" role="status"></span></div><div class="v7-controls">${(
      [
        [0, "탭 · 목표 5초 보기"],
        [1, "위로"],
        [2, "아래로"],
        [3, "두 번 탭 · 다음"],
        [9, "길게 눌러 말하기"],
        [10, "녹음 종료"],
        [14, "운동 마치기"],
        [11, "샘플 기록"],
      ] as [number, string][]
    )
      .map(
        ([key, label]) =>
          `<button type="button" data-key="${key}">${label}</button>`,
      )
      .join(
        "",
      )}</div><p class="v7-control-note">탭하면 목표가 5초 동안 보여요. 길게 누른 뒤 ${prompt} 두 번 탭하면 다음 단계로 넘어가요.</p></section>`;
}
const phaseNames: Record<string, string> = {
  warmup: "자유 워밍업",
  setup: "운동 준비",
  set: "운동",

  rest: "휴식",
  adjust: "다음 세트 준비",
  move: "기구 이동",
  done: "운동 완료",
};
function journal() {
  const list = root.querySelector<HTMLElement>(".v7-journal-list")!;
  const key = JSON.stringify(props.history);
  if (key === journalKey) return;
  journalKey = key;
  const opened = new Set(
    [...list.querySelectorAll<HTMLDetailsElement>("details[open]")].map(
      (d) => d.dataset.session,
    ),
  );
  list.innerHTML = props.history.length
    ? props.history
        .map((session) => {
          const seconds = sessionSeconds(session);
          const title = (id: string) =>
            session.items.find((item) => item.id === id)?.name ??
            machine(id)?.name ??
            id;
          const logs = session.logs
            .map(
              (log, index) =>
                `<div class="v7-log"><strong>${escape(title(log.id))} <small>${session.logs.slice(0, index + 1).filter((v) => v.id === log.id).length}세트</small></strong><p class="v7-log-values">${log.weightKg ? `${escape(log.weightKg)} kg · ${escape(log.reps)}회` : log.reps ? escape(log.reps) + "회" : log.memo ? "음성 메모" : "시간 기록"} · ${log.durationSec === undefined ? "시간 미기록" : duration(log.durationSec)}</p>${log.memo ? `<p class="v7-memo">${escape(log.memo)}</p>` : ""}</div>`,
            )
            .join("");
          const steps =
            session.steps
              ?.map(
                (step) =>
                  `<li><div><strong>${escape(phaseNames[step.phase] ?? step.phase)}</strong>${step.phase === "warmup" ? "" : `<small>${escape(title(step.id))}</small>`}</div><span>${duration(step.durationSec)}${step.skipped ? " · 건너뜀" : ""}</span></li>`,
              )
              .join("") ?? "";
          return `<details class="v7-session" data-session="${escape(session.id)}" ${opened.has(session.id) ? "open" : ""}><summary><strong>${escape(new Date(session.start).toLocaleDateString("ko-KR", { month: "long", day: "numeric" }))}</strong><span>${session.logs.length}세트 · ${duration(seconds)}</span></summary>${logs}${pdfButton(session)}${steps ? `<div class="v7-step-history"><h3>단계별 경과 시간</h3><ul>${steps}</ul></div>` : ""}</details>`;
        })
        .join("")
    : `<p class="v7-empty">운동을 마치면 기록과 단계별 시간이 여기에 남아요.</p>`;
}
export function phone(p: Props): void {
  props = p;
  const app = document.querySelector<HTMLElement>("#app");
  if (!app) return;
  if (!root || root.parentElement !== app) {
    app.innerHTML = `<div class="v7-root"><main class="v7-main"></main><details class="v7-journal"><summary>운동 일지 <span>기록 보기</span></summary><div class="v7-journal-list"></div></details></div>`;
    root = app.querySelector<HTMLElement>(".v7-root")!;
    mainKey = "";
    journalKey = "";
    root.addEventListener("pointerdown", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        'button[data-key="9"]',
      );
      if (!button || event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      props.onInput(9);
    });
    const release = (event: PointerEvent) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        'button[data-key="9"]',
      );
      if (button?.hasPointerCapture(event.pointerId)) {
        button.releasePointerCapture(event.pointerId);
        props.onInput(10);
      }
    };
    root.addEventListener("pointerup", release);
    root.addEventListener("pointercancel", release);
    root.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        "button",
      );
      if (!button) return;
      if (button.hasAttribute("data-pdf")) {
        const id = button.dataset.pdf;
        const session =
          props.finished?.id === id
            ? props.finished
            : props.history.find((session) => session.id === id);
        if (
          !session ||
          !session.logs.some((log) => log.memo) ||
          pdfState.get(session.id) === "loading"
        )
          return;
        const saved = downloads.get(session.id);
        if (saved) {
          const a = document.createElement("a");
          a.href = saved.url;
          a.download = saved.file.name;
          document.body.append(a);
          a.click();
          a.remove();
        } else void exportPdf(session);
      } else if (button.dataset.key === "9" && event.detail > 0) return;
      else if (button.hasAttribute("data-group"))
        props.onGroup(Number(button.dataset.group));
      else if (button.hasAttribute("data-minutes"))
        props.onPlan(Number(button.dataset.minutes), [...props.order]);
      else if (button.hasAttribute("data-start")) props.onStart();
      else if (button.hasAttribute("data-key"))
        props.onInput(Number(button.dataset.key));
    });
  }
  root.classList.toggle("v7-is-live", p.active && !p.finished);
  const nextKey = JSON.stringify([
    p.active,
    p.minutes,
    p.group,
    p.order,
    p.finished,
  ]);
  if (nextKey !== mainKey) {
    mainKey = nextKey;
    if (p.finished) summary(p.finished);
    else if (p.active) live();
    else setup();
  }
  const hr = root.querySelector<HTMLElement>(".v7-hr");
  if (hr) hr.textContent = p.hr || "심박 연결 대기";
  const status = root.querySelector<HTMLElement>(".v7-status");
  if (status) status.textContent = p.status;
  const transcript = root.querySelector<HTMLElement>(".v7-transcript");
  if (transcript) {
    transcript.hidden = !p.transcript;
    transcript.textContent = p.transcript ? "수행 횟수 · " + p.transcript : "";
  }
  const preview = root.querySelector<HTMLElement>(".v7-preview");
  if (preview && p.canvas.parentElement !== preview) preview.append(p.canvas);
  journal();
  if (
    p.finished?.end &&
    p.finished.logs.some((l) => l.memo) &&
    !pdfState.has(p.finished.id)
  )
    void exportPdf(p.finished);
}

function refreshPdf(session: Session) {
  root
    .querySelectorAll<HTMLButtonElement>("button[data-pdf]")
    .forEach((button) => {
      if (button.dataset.pdf !== session.id) return;
      const state = pdfState.get(session.id);
      button.disabled = state === "loading";
      button.textContent =
        state === "loading"
          ? "PDF 만드는 중…"
          : state === "error"
            ? "리포트 다시 만들기"
            : "운동 리포트 PDF 받기";
      const status = button.parentElement?.querySelector(".v7-pdf-status");
      if (status)
        status.textContent =
          state === "error" ? "PDF를 만들지 못했어요. 다시 시도해 주세요." : "";
      const result = downloads.get(session.id);
      if (status && state === "ready" && result) {
        const a = document.createElement("a");
        a.href = result.url;
        a.target = "_blank";
        a.textContent = "PDF 열기";
        status.append(a);
        if (navigator.canShare?.({ files: [result.file] })) {
          const share = document.createElement("button");
          share.textContent = "저장 또는 공유";
          share.onclick = () => {
            void navigator.share({ files: [result.file] }).catch(() => {});
          };
          status.append(share);
        }
      }
    });
}
async function exportPdf(session: Session) {
  pdfState.set(session.id, "loading");
  refreshPdf(session);
  try {
    const result = await generateReport(session);
    const old = downloads.get(session.id);
    if (old) URL.revokeObjectURL(old.url);
    downloads.set(session.id, result);
    pdfState.set(session.id, "ready");
  } catch {
    pdfState.set(session.id, "error");
  }
  refreshPdf(session);
}

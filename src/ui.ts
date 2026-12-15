import type { Item, Session, Log } from "./model";
import "./style.css";

type Props = {
  items: Item[];
  session: Session | null;
  history: Session[];
  lines: string[];
  status: string;
  toggle: boolean;
  speed: number;
  polarLabel?: string;
  onStart: (items: Item[]) => void;
  onEdit: (s: Session) => void;
  onInput: (n: number) => void;
  onToggle: () => void;
  onSpeed: () => void;
};
let props: Props;
let root: HTMLElement;
let draft: Item[] = [];
let part = "가슴·삼두";
let mode = "";
let journalKey = "";
let dragged = "";
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const visible = () =>
  draft.filter(
    (i) => part === "가슴·삼두" || (part === "삼두" ? isTri(i) : !isTri(i)),
  );
const isTri = (i: Item) =>
  /삼두|푸시다운|트라이|tricep/i.test(i.part + i.name + i.id);
const num = (n: number) =>
  n.toLocaleString("ko-KR", { maximumFractionDigits: 1 });
const date = (n: number) =>
  new Date(n).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
  });
function field(label: string, value: number, key: string, attrs = "") {
  return `<label class="number-field"><span>${label}</span><input type="number" inputmode="decimal" data-field="${key}" value="${value}" ${attrs} required></label>`;
}
function drawPrep() {
  root.querySelector("#prep")!.innerHTML =
    `<section class="section-heading"><div><span class="eyebrow">YOUR ROUTINE</span><h2>오늘은 어디를 할까요?</h2></div><span class="step-pill">01 / 준비</span></section><div class="parts" role="group" aria-label="운동 부위">${["가슴·삼두", "가슴", "삼두"].map((p) => `<button data-part="${p}" class="${part === p ? "selected" : ""}" aria-pressed="${part === p}">${p}</button>`).join("")}</div><div class="section-heading routine-heading"><h3>오늘의 루틴 <span class="count">${visible().length}</span></h3><span class="muted">목표를 눌러 수정하세요</span></div><div class="routine-list">${visible()
      .map(
        (i, index) =>
          `<article class="exercise-card" data-item="${esc(i.id)}" draggable="true"><div class="exercise-top"><span class="order">${String(index + 1).padStart(2, "0")}</span><div class="exercise-name"><span class="category">${esc(i.part)} · ${i.compound ? "복합 운동" : "고립 운동"}</span><h3>${esc(i.name)}</h3></div><div class="reorder"><button data-move="-1" aria-label="${esc(i.name)} 위로 이동" ${index === 0 ? "disabled" : ""}>↑</button><button data-move="1" aria-label="${esc(i.name)} 아래로 이동" ${index === visible().length - 1 ? "disabled" : ""}>↓</button></div></div><div class="targets">${field("세트", i.sets, "sets", 'min="1" max="20" step="1"')}${field("반복", i.reps, "reps", 'min="1" max="100" step="1"')}${field("중량 kg", i.weightKg, "weightKg", 'min="0" max="1000" step="0.5"')}${field("목표 RIR", i.rir, "rir", 'min="0" max="5" step="1"')}</div><div class="suggestion"><span>↗</span> ${esc(i.reason || "지난 운동을 바탕으로 설정한 목표")}</div><p class="previous">지난 기록 <b>${num(i.last)}kg</b> · ${i.history.join(" / ")}회</p></article>`,
      )
      .join(
        "",
      )}</div><p class="prep-note">↕ 화살표 또는 카드를 끌어 순서를 바꿀 수 있어요.</p><div class="start-bar"><div><strong id="routine-total"></strong><span>나에게 맞게 조정하고 시작하세요</span></div><button class="primary" data-action="start">안경으로 시작 <span>↗</span></button></div>`;
  updateTotal();
}
function updateTotal() {
  const el = root.querySelector("#routine-total");
  if (el)
    el.textContent = `${visible().length}종목 · ${visible().reduce((sum, i) => sum + i.sets, 0)}세트`;
}
function move(id: string, dir: number) {
  const list = visible();
  const a = list.findIndex((i) => i.id === id);
  const other = list[a + dir];
  if (!other) return;
  const x = draft.findIndex((i) => i.id === id);
  const y = draft.findIndex((i) => i.id === other.id);
  [draft[x], draft[y]] = [draft[y], draft[x]];
  drawPrep();
  root
    .querySelector<HTMLButtonElement>(
      `[data-item="${CSS.escape(id)}"] [data-move="${dir}"]`,
    )
    ?.focus();
}
function sessions() {
  return [
    ...(props.session ? [props.session] : []),
    ...props.history.filter((s) => s.id !== props.session?.id),
  ];
}
function peakLabel(l: Log) {
  const peak = l.peak > 0 ? `최고 심박 ${l.peak} bpm` : "최고 심박 미측정";
  return `${peak} · ${l.hrSource === "polar" ? "Polar V3" : "샘플"}${l.restSec !== undefined ? ` · 휴식 ${Math.round(l.restSec)}초` : ""}`;
}
function drawJournal() {
  const list = sessions();
  const signature = list
    .map((s) => `${s.id}:${s.logs.map((l, i) => `${l.id}:${i}`).join(",")}`)
    .join("|");
  if (signature !== journalKey) {
    const focused =
      document.activeElement instanceof HTMLInputElement &&
      root.querySelector("#journal-list")!.contains(document.activeElement)
        ? document.activeElement
        : null;
    const focusRow = focused?.closest<HTMLElement>("[data-log]");
    const savedFocus =
      focused && focusRow
        ? {
            session: focusRow.dataset.session!,
            log: focusRow.dataset.log!,
            field: focused.dataset.field!,
            value: focused.value,
          }
        : null;
    const openSessions = new Set(
      [
        ...root.querySelectorAll<HTMLDetailsElement>(".journal-session[open]"),
      ].map((d) => d.querySelector<HTMLElement>("[data-stats]")?.dataset.stats),
    );
    journalKey = signature;
    root.querySelector("#journal-list")!.innerHTML = list.length
      ? list
          .map(
            (s) =>
              `<details class="journal-session" ${s.id === props.session?.id || list.length === 1 ? "open" : ""}><summary><div><span class="eyebrow">${s.id === props.session?.id && !s.end ? "IN PROGRESS" : "WORKOUT JOURNAL"}</span><h3>${date(s.start)}</h3></div><span>일지 편집 <b>⌄</b></span></summary><div class="journal-stats" data-stats="${esc(s.id)}"></div><div class="journal-entries">${
                s.logs.length
                  ? s.logs
                      .map((l, index) => {
                        const item = s.items.find((i) => i.id === l.id);
                        const set = s.logs
                          .slice(0, index + 1)
                          .filter((x) => x.id === l.id).length;
                        return `<article class="log-card" data-session="${esc(s.id)}" data-log="${index}"><div class="log-heading"><strong>${esc(item?.name || l.id)}</strong><span>${set}세트</span></div><div class="log-fields">${field("중량 kg", l.weightKg, "weightKg", 'min="0" max="1000" step="0.5"')}${field("반복", l.reps, "reps", 'min="1" max="100" step="1"')}${field("RPE", l.rpe ?? 0, "rpe", 'min="0" max="10" step="0.5"')}</div><p class="utterance">“${esc(l.utterance || "직접 기록")}”</p><p class="sample-label">${esc(peakLabel(l))}</p></article>`;
                      })
                      .join("")
                  : '<div class="empty-state"><span>✎</span><strong>첫 세트를 기다리고 있어요</strong><p>운동을 기록하면 여기에 차곡차곡 쌓여요.</p></div>'
              }</div></details>`,
          )
          .join("")
      : '<div class="empty-state"><span>✎</span><strong>오늘의 첫 기록을 만들어 보세요</strong><p>안경으로 기록한 세트는 여기서 수정할 수 있어요.</p></div>';
    root
      .querySelectorAll<HTMLDetailsElement>(".journal-session")
      .forEach((d) => {
        if (
          openSessions.has(
            d.querySelector<HTMLElement>("[data-stats]")?.dataset.stats,
          )
        )
          d.open = true;
      });
    if (savedFocus) {
      const input = root.querySelector<HTMLInputElement>(
        `[data-session="${CSS.escape(savedFocus.session)}"][data-log="${savedFocus.log}"] [data-field="${savedFocus.field}"]`,
      );
      if (input) {
        input.value = savedFocus.value;
        input.focus({ preventScroll: true });
      }
    }
  }
  for (const s of list) {
    const el = root.querySelector(`[data-stats="${CSS.escape(s.id)}"]`);
    if (el)
      el.textContent = `${s.logs.length}세트  ·  ${num(s.logs.reduce((v, l) => v + l.weightKg * l.reps, 0))} kg 총 볼륨  ·  ${Math.max(0, Math.floor(((s.end || Date.now()) - s.start) / 60000))}분`;
    s.logs.forEach((l, index) => {
      const row = root.querySelector(
        `[data-session="${CSS.escape(s.id)}"][data-log="${index}"]`,
      );
      const label = row?.querySelector(".sample-label");
      if (label) label.textContent = peakLabel(l);
      for (const key of ["weightKg", "reps", "rpe"] as const) {
        const input = row?.querySelector<HTMLInputElement>(
          `[data-field="${key}"]`,
        );
        if (input && document.activeElement !== input)
          input.value = String(l[key] ?? 0);
      }
    });
  }
}
function mount() {
  root = document.querySelector<HTMLElement>("#app")!;
  root.innerHTML = `<main class="app-shell"><header class="app-header"><a class="brand" href="#" aria-label="G2 Workout"><span class="brand-mark">G<span>2</span></span><div>WORKOUT<span>MOVE. SPEAK. REPEAT.</span></div></a><span class="connection"><i></i> EVEN G2</span></header><section class="hero"><div class="eyebrow">LESS TOUCH. MORE FOCUS.</div><h1>운동에만 집중하세요.<br><span>기록은 안경이 할게요.</span></h1><p>안경 다리를 한 번 터치해 시작하세요. 본세트에서 터치하고 말한 뒤 다시 터치하세요.</p></section><div class="workspace"><div class="main-column"><section id="prep"></section><section id="live-heading" hidden><span class="eyebrow">STAY IN YOUR FLOW</span><h2>지금, 좋은 흐름이에요.</h2><p class="muted">안경의 안내를 따라 한 세트씩 채워 보세요.</p></section><section class="journal-section"><div class="section-heading"><div><span class="eyebrow">YOUR PROGRESS</span><h2>운동일지</h2></div><span class="muted">숫자를 눌러 수정</span></div><div id="journal-list"></div><p id="edit-status" class="edit-status" aria-live="polite"></p></section></div><aside class="device-column"><section class="device-panel"><div class="section-heading"><h3>안경 미리보기</h3><span class="live-badge"><i></i> LIVE</span></div><div class="glasses-screen" aria-label="안경 화면 미리보기"><div class="screen-top"><span>G2 WORKOUT</span><span>◉</span></div><div id="glasses-lines" aria-live="polite"></div></div><p id="app-status" class="app-status" role="status"></p><div class="data-note"><span>ⓘ</span><p><b id="hr-source-label" aria-live="polite">심박 샘플</b> · 음성 인식 <b>맥 로컬 Whisper</b><br>안경 음성은 같은 Wi-Fi의 맥에서 처리합니다.</p></div><div id="live-controls"><div class="control-title">G2 안경 다리 터치패드</div><div class="ring-controls"><button data-input="0">누르기 <small>진행 / 녹음</small></button><button data-input="1">↑ 위로 <small>종목 종료 / 수정 / 교체</small></button><button data-input="2">↓ 아래로 <small>기록 취소</small></button><button data-input="3">두 번 누르기 <small>요약 / 종료</small></button></div><div class="mic-controls"><button data-input="9">● 녹음 시작</button><button data-input="10">■ 녹음 종료</button></div><button class="sample-record" data-input="11">✦ 샘플 문장으로 기록 <span>마이크 없이 체험</span></button><div class="secondary-controls"><button data-input="13">다음 세트 시작 →</button><button data-input="12">이 종목 마치기 →</button></div></div><div class="demo-settings"><button data-action="toggle" id="toggle-mode"></button><button data-action="speed" id="speed"></button></div></section><p class="aside-caption">G2 안경 단독 데모<br>시선은 운동에, 기록은 자연스럽게.</p></aside></div><footer class="page-footer"><span>G2 WORKOUT</span> ONE SET AT A TIME.</footer></main>`;
  root.addEventListener("click", (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button",
    );
    if (!button) return;
    if (button.dataset.part) {
      part = button.dataset.part;
      drawPrep();
      return;
    }
    if (button.dataset.move) {
      move(
        button.closest<HTMLElement>("[data-item]")!.dataset.item!,
        Number(button.dataset.move),
      );
      return;
    }
    if (button.dataset.input) props.onInput(Number(button.dataset.input));
    if (button.dataset.action === "toggle") props.onToggle();
    if (button.dataset.action === "speed") props.onSpeed();
    if (button.dataset.action === "start") {
      const inputs = [
        ...root.querySelectorAll<HTMLInputElement>("#prep input"),
      ];
      const invalid = inputs.find((i) => !i.checkValidity());
      if (invalid) {
        invalid.reportValidity();
        invalid.focus();
        return;
      }
      if (visible().length) props.onStart(clone(visible()));
    }
  });
  root.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    const card = input.closest<HTMLElement>("[data-item]");
    if (
      !card ||
      !input.dataset.field ||
      !input.validity.valid ||
      input.value === ""
    )
      return;
    const item = draft.find((i) => i.id === card.dataset.item);
    if (item) {
      item[input.dataset.field as "sets" | "reps" | "weightKg" | "rir"] =
        Number(input.value);
      updateTotal();
    }
  });
  root.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const row = input.closest<HTMLElement>("[data-log]");
    if (!row || !input.dataset.field) return;
    if (!input.reportValidity()) return;
    const original = sessions().find((s) => s.id === row.dataset.session);
    if (!original) return;
    const updated = clone(original);
    const log = updated.logs[Number(row.dataset.log)];
    const key = input.dataset.field as "weightKg" | "reps" | "rpe";
    if (key === "rpe") {
      log.rpe = Number(input.value) || undefined;
      log.rir = log.rpe === undefined ? undefined : 10 - log.rpe;
    } else log[key] = Number(input.value);
    props.onEdit(updated);
    root.querySelector("#edit-status")!.textContent =
      "✓ 변경한 기록을 저장했어요.";
  });
  root.addEventListener("dragstart", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>("[data-item]");
    if (card && !(e.target as HTMLElement).closest("input, button")) {
      dragged = card.dataset.item!;
      e.dataTransfer?.setData("text/plain", dragged);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    } else e.preventDefault();
  });
  root.addEventListener("dragover", (e) => {
    if ((e.target as HTMLElement).closest("[data-item]")) e.preventDefault();
  });
  root.addEventListener("drop", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-item]",
    );
    if (!target || !dragged || target.dataset.item === dragged) return;
    e.preventDefault();
    const from = draft.findIndex((i) => i.id === dragged);
    const to = draft.findIndex((i) => i.id === target.dataset.item);
    if (from >= 0 && to >= 0) {
      const [item] = draft.splice(from, 1);
      draft.splice(to, 0, item);
      drawPrep();
    }
    dragged = "";
  });
}
export function render(next: Props): void {
  props = next;
  if (!root || !root.isConnected) {
    draft = clone(next.items);
    mode = "";
    journalKey = "";
    mount();
  }
  const nextMode = next.session ? `live:${next.session.id}` : "prep";
  if (nextMode !== mode) {
    if (nextMode === "prep") {
      if (mode) draft = clone(next.items);
      drawPrep();
    }
    mode = nextMode;
    root.classList.toggle("in-session", !!next.session);
    window.scrollTo(0, 0);
    root.querySelector<HTMLElement>("#prep")!.hidden = !!next.session;
    root.querySelector<HTMLElement>("#live-heading")!.hidden = !next.session;
  }
  const text = next.lines.length
    ? next.lines.join("\n")
    : "오늘의 운동을 준비하세요\n\n루틴과 목표를 정하고\n안경으로 시작해 보세요.";
  const screen = root.querySelector("#glasses-lines")!;
  if (screen.textContent !== text) screen.textContent = text;
  root.querySelector("#app-status")!.textContent =
    next.status || "운동 준비 완료";
  root.querySelector<HTMLButtonElement>("#toggle-mode")!.textContent =
    `녹음 방식 · ${next.toggle ? "누르기 토글" : "길게 누르기"}`;
  root.querySelector<HTMLButtonElement>("#speed")!.textContent =
    `데모 속도 · ${next.speed}×`;
  root.querySelectorAll<HTMLButtonElement>("[data-input]").forEach((b) => {
    b.disabled = !next.session;
  });
  root.querySelector("#hr-source-label")!.textContent =
    next.polarLabel ?? "심박 샘플";
  root.querySelector<HTMLButtonElement>("#speed")!.hidden =
    next.polarLabel !== undefined;
  drawJournal();
}

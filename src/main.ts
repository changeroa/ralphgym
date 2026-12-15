import {
  waitForEvenAppBridge,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";
import { items } from "./sample/routine";
import { phrase } from "./sample/utterances";
import { render } from "./ui";
import { lines } from "./glasses/pages";
import { Display } from "./glasses/render";
import { Store } from "./store";
import { SampleHrSource, PolarHrSource } from "./hr";
import { input, templeAction } from "./input";
import { Capture } from "./asr/capture";
import { LocalWhisper, startSttStream } from "./asr/stt";
import {
  begin,
  current,
  sets,
  transition,
  resting,
  type State,
  type Event,
} from "./session/machine";
import type { Item, Session } from "./model";
let x: State | null = null,
  history: Session[] = [],
  store: Store | undefined,
  display: Display | undefined,
  bridge: EvenAppBridge | undefined,
  capture: Capture | undefined;
let toggle = import.meta.env.VITE_REC_MODE !== "hold",
  speed = Number(import.meta.env.VITE_DEMO_SPEED) || 8;
let status = "G2 연결 대기 · 미리보기",
  recording = false,
  busy = false,
  notice = "",
  ready = false;
const polarKey = new URLSearchParams(location.search).get("polar");
const polar = polarKey ? new PolarHrSource(polarKey) : null;
const hr = polar ?? new SampleHrSource();
if (polar) speed = 1;
function applySource(state: State) {
  const kind = polar ? "polar" : "sample";
  if ((state.hrSource ?? "sample") !== kind) {
    state.peak = polar?.bpm ?? 95;
    state.bpm = state.peak;
    state.below = undefined;
    state.ok = undefined;
    state.s.hr = state.s.hr.map(([ts, bpm, source]) => [
      ts,
      bpm,
      source ?? (state.hrSource === "polar" ? 1 : 0),
    ]);
    if (state.restAt) state.restAt = Date.now();
    if (state.pending) state.pending.hrSource = kind;
  }
  state.s.hrSource = state.hrSource = kind;
  if (polar) {
    state.bpm = polar.bpm;
    state.below = undefined;
  }
}
let sound: AudioContext | undefined;
function fail(e: unknown) {
  console.error(String(e));
  status = String(e);
  show();
}
function archive(s: Session) {
  history = [s, ...history.filter((h) => h.id !== s.id)];
  void store?.archive(s, history);
}
function show() {
  if (x) {
    const a = current(x),
      n = sets(x).length;
    hr.setPhase({
      kind: x.page === "warmup" ? "warmup" : resting(x) ? "rest" : "set",
      start: x.restAt || x.at,
      peak: x.peak,
      compound: a.compound,
      speed,
      tau:
        a.id === "bench" && n === 3 ? 80 : a.id === "fly" && n === 1 ? 30 : 45,
    });
  }
  const rows = lines(x, Date.now(), speed, toggle, notice, polar?.label);
  if (ready) display?.draw(x?.page ?? "prep", rows);
  render({
    items,
    session: x?.s ?? null,
    history,
    lines: rows,
    status,
    polarLabel: polar?.label,
    toggle,
    speed,
    onStart: start,
    onEdit(s) {
      if (x?.s.id === s.id) {
        x.s = s;
        void store?.save(x);
      }
      if (s.end) archive(s);
      show();
    },
    onInput: key,
    onToggle() {
      toggle = !toggle;
      show();
    },
    onSpeed() {
      if (polar) return;
      const t = Date.now(),
        next = speed === 1 ? 8 : 1;
      if (x?.restAt) x.restAt = t - ((t - x.restAt) * speed) / next;
      speed = next;
      show();
    },
  });
}
function start(plan: Item[]) {
  if (x || !plan.length) return;
  ready = !!display;
  try {
    sound ??= new AudioContext();
    void sound.resume();
  } catch {}
  x = begin(plan, Date.now());
  applySource(x);
  void store?.save(x);
  show();
}
function notify() {
  navigator.vibrate?.([160, 80, 160]);
  if (sound?.state === "running") {
    const o = sound.createOscillator(),
      g = sound.createGain();
    g.gain.value = 0.06;
    o.connect(g);
    g.connect(sound.destination);
    o.start();
    o.stop(sound.currentTime + 0.18);
  }
  console.info("OK", x?.ok);
}
function dispatch(e: Omit<Event, "now" | "speed">) {
  if (!x) return;
  const prev = x,
    now = Date.now();
  const result = transition(x, { ...e, now, speed });
  x = result.x;
  if (result.effects.includes("notify")) notify();
  if (result.effects.includes("archive")) archive(x.s);
  if (result.effects.includes("exit")) {
    x = null;
    void store
      ?.save(null)
      .then(() => bridge?.shutDownPageContainer(0))
      .catch(fail);
    ready = false;
    show();
    return;
  }
  if (
    prev.page !== x.page ||
    prev.s.hr.length !== x.s.hr.length ||
    e.key !== undefined ||
    e.text !== undefined ||
    result.effects.length
  )
    void store?.save(x);
  show();
}
async function finish(mock = false) {
  if (!x || busy || (!recording && !mock)) return;
  recording = false;
  busy = true;
  const sample = mock || import.meta.env.VITE_STT === "mock";
  notice = sample ? "샘플 기록" : "음성 인식 중…";
  show();
  try {
    const pcm = mock || !capture ? new Uint8Array() : await capture.finish();
    const provider = sample
      ? startSttStream(
          x.page === "next" ? "순서 바꿔" : phrase(current(x), sets(x).length),
        )
      : new LocalWhisper(
          import.meta.env.PROD
            ? "http://172.16.70.123:5173/api/speech"
            : "/api/speech",
        );
    const result = await provider.transcribe(pcm, {
      sampleRate: 16000,
      lang: "ko",
    });
    notice = "";
    dispatch({ ...result, sample });
    if (x.error) notice = x.error;
  } catch (e) {
    notice =
      e instanceof Error && /^(다시|맥|음성)/.test(e.message)
        ? e.message
        : "맥 음성 서버 연결 확인";
  } finally {
    busy = false;
    show();
  }
}
function key(n: number) {
  if (busy) return;
  if (!x) {
    if (n === 0) start(items);
    return;
  }
  if (
    x.page === "logging" &&
    x.pending &&
    x.pending.confidence >= 0.7 &&
    !x.edit &&
    n === 9
  )
    return;
  const held = n === 9;
  n = templeAction(x.page, n, toggle, recording);
  if (n === 10) {
    void finish();
    return;
  }
  if (recording) return;
  if (
    n === 9 &&
    x.page !== "summary" &&
    x.page !== "feedback" &&
    x.page !== "warmup"
  ) {
    if (!capture) {
      notice = "G2 마이크 연결 확인";
      show();
      return;
    }
    recording = true;
    notice = held ? "녹음 중 · 놓으면 확인" : "녹음 중 · 다시 누르기";
    show();
    void capture.start().then((ok) => {
      if (!ok && recording) {
        recording = false;
        busy = true;
        void capture
          ?.finish()
          .catch(() => {})
          .finally(() => {
            busy = false;
          });
        notice = "마이크 권한 확인 후 재시도";
        show();
      }
    });
    return;
  }
  if (n === 11) {
    if (x.page !== "feedback" && x.page !== "summary") void finish(true);
    return;
  }
  notice = "";
  dispatch({ key: n });
}
hr.subscribe((bpm) => {
  if (x && x.page !== "summary") dispatch({ bpm });
  else if (polar && !x) show();
});
setInterval(() => {
  if (
    x &&
    !recording &&
    !busy &&
    ((x.page === "logging" &&
      !x.edit &&
      x.pending &&
      x.pending.confidence >= 0.7 &&
      Date.now() - x.pending.at >= 2000) ||
      (x.page === "feedback" && Date.now() - x.restAt >= 2000))
  )
    dispatch({});
}, 100);
async function connect() {
  const b = await waitForEvenAppBridge();
  bridge = b;
  const screen = new Display(b, fail);
  await screen.open(lines(null, 0, speed, toggle, "", polar?.label));
  display = screen;
  store = new Store(b, fail);
  const restored = await store.load().catch((e) => {
    fail(e);
    return { history: [], active: null };
  });
  history = restored.history;
  x ??= restored.active;
  if (x) applySource(x);
  if (x && x.s.end && !history.some((h) => h.id === x?.s.id)) archive(x.s);
  capture = new Capture(b, () => key(10));
  b.onEvenHubEvent((e) => {
    if (e.audioEvent) {
      capture?.push(e.audioEvent.audioPcm);
      return;
    }
    const n = input(e);
    if (n !== undefined) key(n);
  });
  ready = true;
  status = "Even Hub 연결됨";
  show();
}
show();
void connect().catch((e) => {
  console.error(String(e));
  status = "안경 연결 안 됨 · 폰 미리보기 / " + String(e);
  show();
});

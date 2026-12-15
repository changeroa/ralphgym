import { splitSpeech } from "./setSpeech";
import { groups, moveGroup } from "./catalog";
import {
  waitForEvenAppBridge,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";
import { PolarHrSource, SampleHrSource } from "../hr";
import { Capture } from "../asr/capture";
import { LocalWhisper } from "../asr/stt";
import { input } from "../input";
import { Store } from "../store";
import type { Session } from "../model";
import { HudDisplay } from "./display";
import { paint } from "./hud";
import {
  act,
  create,
  defaults,
  pulse,
  stopSet,
  tick,
  recognize,
  type Workout,
} from "./session";
import { phone } from "./phone";
const canvas = document.createElement("canvas");
canvas.width = 576;
canvas.height = 288;
const token = new URLSearchParams(location.search).get("polar");
const polar = token ? new PolarHrSource(token) : null;
const sensor = polar ?? new SampleHrSource();
const stt = new LocalWhisper(
  import.meta.env.PROD ? "http://172.16.70.123:5173/api/speech" : "/api/speech",
);
let status = "G2 연결 대기",
  notice = "",
  group = 0,
  minutes = 20,
  order = defaults.slice(),
  bpm = 0;
let session: Workout | null = null,
  history: Session[] = [];
let display: HudDisplay | undefined,
  bridge: EvenAppBridge | undefined,
  store: Store<Workout> | undefined,
  capture: Capture | undefined;
let recording = false,
  busy = false,
  closed = false;
function fail(e: unknown) {
  status = String(e);
  console.error(status);
}
function archive(s: Session) {
  history = [s, ...history.filter((v) => v.id !== s.id)];
  void store?.archive(s, history);
}
function show() {
  const w = session;
  const hr = polar?.label ?? "심박 " + (bpm || "–") + " bpm (샘플)";
  paint(canvas, w, Date.now(), hr, notice, group, polar?.display());
  if (!closed) display?.draw(canvas);
  phone({
    minutes,
    order,
    hr,
    status: notice || w?.message || status,
    group,
    onGroup: chooseGroup,
    transcript: w?.repLabel,
    active: !!w,
    finished: w?.phase === "done" ? w.s : undefined,
    canvas,
    history,
    onStart: start,
    onInput: key,
    onPlan: (m, o) => {
      minutes = m;
      order = o;
      show();
    },
  });
}

function changed(before?: string) {
  if (session) {
    const w = session;
    if (w.phase !== before) {
      console.info("v12 page", w.phase);
      sensor.setPhase({
        kind:
          w.phase === "rest" ? "rest" : w.phase === "warmup" ? "warmup" : "set",
        start: w.at,
        peak: w.peak,
        compound: true,
        speed: 1,
        tau: 45,
      });
      if (w.phase === "done") archive(w.s);
      if (w.phase === "adjust") navigator.vibrate?.(180);
    }
    if (w.transitionAt)
      for (const delay of [490, 960, 1480, 3050]) {
        const stamp = w.transitionAt;
        setTimeout(() => {
          if (session === w && w.transitionAt === stamp) show();
        }, delay);
      }
    void store?.save(w);
  }
  show();
}
function chooseGroup(index: number) {
  if (session) return;
  group = index;
  order = groups[group].ids.slice();
  show();
}
function start() {
  if (session || closed) return;
  session = create(minutes, order, Date.now(), !!polar);
  session.bpm = bpm;
  changed();
}
async function finish() {
  if (!recording || !capture || !session) return;
  busy = true;
  recording = false;
  const w = session,
    old = w.phase;
  notice = "음성 인식 중…";
  const attempt = ++requestId;
  show();
  try {
    const result = await stt.transcribe(await capture.finish(), {
      sampleRate: 16000,
      lang: "ko",
    });
    if (attempt !== requestId) return;
    const fields = await splitSpeech(
      result.text,
      token,
      import.meta.env.PROD ? "http://172.16.70.123:5173" : "",
    );
    if (attempt !== requestId || session !== w || w.phase !== old) return;
    recognize(w, result.text, result.confidence, Date.now(), fields);
    status = fields.unavailable
      ? "횟수 분석 연결 실패 · 원문 메모 저장"
      : "G2 연결됨";
  } catch (e) {
    if (attempt !== requestId) return;
    w.message =
      e instanceof Error && /^(맥|음성|다시|마이크)/.test(e.message)
        ? e.message
        : "맥 음성 서버 연결 확인";
  } finally {
    notice = "";
    busy = false;
    if (attempt === requestId) changed(old);
    else show();
  }
}
let requestId = 0;
function key(n: number) {
  if (closed) return;
  if (busy) {
    if ((n === 3 || n === 14) && notice === "음성 인식 중…" && session) {
      requestId++;
      notice = "";
      const previous = session.phase;
      act(session, n, Date.now());
      changed(previous);
    }
    return;
  }
  const w = session;
  if (!w) {
    if (n === 1 || n === 2) chooseGroup(moveGroup(group, n));
    if (n === 0) start();
    return;
  }
  if (recording) {
    if (n === 3 || n === 14) {
      recording = false;
      busy = true;
      void capture
        ?.finish()
        .catch(() => {})
        .finally(() => {
          busy = false;
          key(n);
        });
    } else if (n === 10 || n === 0) void finish();
    return;
  }
  if (n === 10) return;
  const old = w.phase,
    now = Date.now();
  if (
    (old === "set" &&
      (n === 9 ||
        (n === 0 && ((w.goalUntil ?? 0) > now || !!w.message || !!notice)))) ||
    (n === 9 && old === "rest")
  ) {
    w.transitionAt = 0;
    w.goalUntil = undefined;
    if (!capture) {
      notice = "G2 연결 확인 · 폰 샘플 기록 가능";
      show();
      return;
    }
    recording = true;
    if (old === "set") {
      stopSet(w, now);
      void store?.save(w);
    }
    w.repLabel = "";
    w.message = "";
    notice =
      n === 9 ? "듣고 있어요 · 놓으면 인식" : "듣고 있어요 · 다시 눌러 종료";
    const opening = capture.start();
    show();
    void opening.then(async (ok) => {
      if (!ok && recording) {
        recording = false;
        busy = true;
        await capture?.finish().catch(() => {});
        busy = false;

        notice = "마이크 권한을 확인해 주세요";
        show();
      }
    });
    return;
  }
  notice = "";
  if (n === 0 && old === "set")
    setTimeout(() => {
      if (session === w) show();
    }, 5010);
  if (n === 11 && old === "set") {
    recognize(
      w,
      "여덟 개 했어요. 오늘 " +
        w.s.items[w.index].part +
        " 쪽에 자극이 잘 안 와. 마지막에 반동을 썼어.",
      0.95,
      now,
      {
        reps: 8,
        memo:
          "오늘 " +
          w.s.items[w.index].part +
          " 쪽에 자극이 잘 안 와. 마지막에 반동을 썼어.",
      },
      true,
    );
  } else if (act(w, n, now) === "exit") {
    session = null;
    display?.close();
    closed = !!bridge;
    void store
      ?.save(null)
      .then(() => bridge?.shutDownPageContainer(0))
      .catch(fail);
    show();
    return;
  }
  changed(old);
}
sensor.setPhase({
  kind: "warmup",
  start: Date.now(),
  peak: 95,
  compound: true,
  speed: 1,
  tau: 45,
});
sensor.subscribe((value, now) => {
  bpm = value;
  const w = session;
  if (w) {
    const before = w.phase;
    if (before === "done" && now - w.transitionAt > 3600) return;
    pulse(w, bpm, now, polar?.measuredAt ?? now);
    if (recording) return;
    if (!busy && !recording && tick(w, now)) {
      changed(before);
      return;
    }
    if (w.s.hr.at(-1)?.[0] === now) void store?.save(w);
  }
  show();
});
async function connect() {
  const b = await waitForEvenAppBridge();
  const screen = new HudDisplay(b, fail);
  await screen.open();
  display = screen;
  bridge = b;
  store = new Store<Workout>(b, fail, polar ? "v12:polar" : "v12:sample");
  const data = await store.load().catch((e) => {
    fail(e);
    return { active: null, history: [] };
  });
  history = data.history;
  session ??= data.active;
  if (session) {
    session.bpm = bpm;
    group = groups.findIndex((g) => g.part === session!.s.items[0].part);
    minutes = session.minutes;
    order = session.s.items.map((a) => a.id);
    if (
      session.phase === "done" &&
      !history.some((s) => s.id === session?.s.id)
    )
      archive(session.s);
  }
  capture = new Capture(b, () => key(10));
  b.onEvenHubEvent((e) => {
    if (e.audioEvent) {
      capture?.push(e.audioEvent.audioPcm);
      return;
    }
    const k = input(e);
    if (k !== undefined) key(k);
  });
  status = "G2 연결됨";
  changed();
}
show();
void connect().catch((e) => {
  fail(e);
  show();
});

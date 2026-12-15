import { splitSpeech } from "../src/v7/setSpeech";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { LocalWhisper } from "../src/asr/stt";
import { create, defaults, act, recognize } from "../src/v7/session";
const dir = mkdtempSync(join(tmpdir(), "g2-test-"));
const api = new LocalWhisper("http://localhost:5173/api/speech");
const options = { sampleRate: 16000, lang: "ko" };
try {
  const file = join(dir, "voice.aiff");
  execFileSync("say", [
    "-v",
    "Yuna",
    "-r",
    "155",
    "-o",
    file,
    "여덟 개 했어요. 오늘은 어깨가 가볍고 자세도 편했어.",
  ]);
  const pcm = execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-i",
    file,
    "-ar",
    "16000",
    "-ac",
    "1",
    "-f",
    "s16le",
    "pipe:1",
  ]);
  const t = Date.now();
  const result = await api.transcribe(new Uint8Array(pcm), options);
  console.log("Synthetic Yuna → Korean Whisper", result, Date.now() - t, "ms");
  const v7 = create(20, defaults, t, true);
  act(v7, 13, t);
  act(v7, 0, t);
  v7.stopAt = t + 42000;
  const fields = await splitSpeech(
    result.text,
    readFileSync(
      homedir() + "/Library/Caches/local.g2workout.polar/key",
      "utf8",
    ).trim(),
    "http://localhost:5173",
  );
  assert.ok(!fields.unavailable, "OpenAI API connection unavailable");
  recognize(v7, result.text, result.confidence, t + 44000, fields);
  assert.ok(
    result.text.trim(),
    "Synthetic speech must produce a nonempty memo",
  );
  assert.equal(v7.s.logs.length, 1);
  assert.match(v7.s.logs[0].memo, /어깨/);
  assert.equal(v7.repLabel, "8회");
  assert.equal(v7.s.logs[0].utterance, result.text);
  assert.equal(v7.s.logs[0].durationSec, 42);
  assert.equal(v7.s.logs[0].weightKg, 0);
  assert.equal(v7.s.logs[0].reps, 8);
  assert.equal(v7.s.logs[0].timeOnly, undefined);
  assert.equal(Reflect.get(v7, "pending"), undefined);
  assert.equal(v7.phase, "rest");
  assert.equal(v7.transitionText, "1세트 완료!");
  assert.equal(v7.transitionDetail, "42초 동안 수행했어요.");
  console.log("v10 speech → memo auto saved → rest", v7.s.logs[0]);
  await assert.rejects(
    api.transcribe(new Uint8Array(32000), options),
    /다시 말해/,
  );
  console.log("Silence rejected");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

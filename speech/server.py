"""Loopback-only Korean STT worker. Receive raw 16 kHz s16le through the app proxy."""
import json
import math
import os
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
import mlx_whisper
import numpy as np

cache = Path.home() / ".cache/huggingface/hub/models--mlx-community--whisper-large-v3-turbo/snapshots"
model = next(p.parent for p in cache.glob("*/weights.safetensors") if p.is_file())
prompt = "운동 일지. 중량 킬로, 반복 횟수, 세트, RPE, RIR."


def decode(signal):
    return mlx_whisper.transcribe(
        signal, path_or_hf_repo=str(model), language="ko", temperature=0.0,
        initial_prompt=prompt, condition_on_previous_text=False, verbose=None,
    )


def recognize(raw):
    signal = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    # Reject near silence before decoding to avoid invented workout records.
    if np.max(np.abs(signal)) < 0.006 or np.mean(signal**2) < 1e-6:
        return None
    result = decode(signal)
    segments = result["segments"]
    text = result["text"].strip()
    if not segments or not text or len(text) > 180:
        return None
    score = min(math.exp(min(0, seg["avg_logprob"])) *
                (1 - seg["no_speech_prob"]) for seg in segments)
    if not math.isfinite(score) or score < .32:
        return None
    return {"text": text, "confidence": round(score, 3)}


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(4)

    def log_message(self, *args):
        pass

    def reply(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/speech":
            self.reply(200, {"ready": True})
        else:
            self.reply(404, {})

    def do_POST(self):
        if self.path != "/api/speech" or self.headers.get("Content-Type") != "application/octet-stream":
            return self.reply(400, {})
        origin = self.headers.get("Origin")
        if origin and origin != "http://" + self.headers.get("Host", ""):
            return self.reply(403, {})
        size = self.headers.get("Content-Length", "")
        if not size.isdecimal() or len(size)>6 or not (8000 <= int(size) <= 256000) or int(size)%2:
            return self.reply(422, {})
        raw = self.rfile.read(int(size))
        if len(raw)!=int(size):
            return self.reply(400,{})
        start = time.monotonic()
        try:
            result = recognize(raw)
        except Exception as err:
            print("STT failure", type(err).__name__, flush=True)
            return self.reply(500, {})
        print("speech", len(raw), "bytes", round(time.monotonic()-start, 3), "s", bool(result), flush=True)
        self.reply(200 if result else 422, result or {})


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", 18764), Handler)
    decode(np.zeros(16000, dtype=np.float32))
    print("Korean Whisper ready on loopback", flush=True)
    server.serve_forever()

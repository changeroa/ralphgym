export interface SttProvider {
  transcribe(
    pcm: Uint8Array,
    opts: { sampleRate: 16000; lang: "ko" },
  ): Promise<{ text: string; confidence: number }>;
}
export class MockSttProvider implements SttProvider {
  constructor(private sentence: string) {}
  async transcribe(_pcm: Uint8Array, _opts: { sampleRate: 16000; lang: "ko" }) {
    return { text: this.sentence, confidence: 0.95 };
  }
}
export const startSttStream = (sentence: string): SttProvider =>
  new MockSttProvider(sentence);

export class LocalWhisper implements SttProvider {
  constructor(private endpoint = "/api/speech") {}
  async transcribe(pcm: Uint8Array, _opts: { sampleRate: 16000; lang: "ko" }) {
    if (!pcm.byteLength) throw Error("마이크 입력 없음 · G2 연결 확인");
    if (pcm.byteLength < 8000) throw Error("음성이 짧습니다 · 다시 녹음");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4800);
    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: pcm.slice().buffer,
        signal: controller.signal,
        credentials: "omit",
        cache: "no-store",
      });
      if (response.status === 422)
        throw Error("음성 불명확 · 다시 말해 주세요");
      if (!response.ok) throw Error("맥 음성 서버 연결 확인");
      const { text, confidence } = await response.json();
      if (
        typeof text !== "string" ||
        !text.trim() ||
        typeof confidence !== "number" ||
        !(confidence >= 0 && confidence <= 1)
      )
        throw Error("다시 말해 주세요");
      return { text: text.trim(), confidence };
    } catch (e) {
      if (controller.signal.aborted) throw Error("음성 서버 응답 지연");
      throw e;
    } finally {
      clearTimeout(timeout);
    }
  }
}

import {
  AudioInputSource,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";
export class Capture {
  private data = new Uint8Array(16000 * 2 * 8);
  private size = 0;
  private opening?: Promise<boolean>;
  private timeout?: number;
  constructor(
    private bridge: EvenAppBridge,
    private stop: () => void,
  ) {}
  start() {
    this.size = 0;
    this.timeout = window.setTimeout(this.stop, 8000);
    this.opening = this.bridge
      .audioControl(true, AudioInputSource.Glasses)
      .catch(() => false);
    return this.opening;
  }
  push(chunk: Uint8Array) {
    if (!this.opening) return;
    const part = chunk.subarray(0, this.data.length - this.size);
    this.data.set(part, this.size);
    this.size += part.length;
    if (this.size === this.data.length) this.stop();
  }
  async finish() {
    clearTimeout(this.timeout);
    const pending = this.opening;
    this.opening = undefined;
    const pcm = this.data.slice(0, this.size);
    this.data.fill(0);
    this.size = 0;
    if (pending) {
      await pending;
      const response = await this.bridge.audioControl(false);
      console.info("mic off response", response);
    }
    return pcm;
  }
}

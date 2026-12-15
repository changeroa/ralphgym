import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import type { Session } from "./model";
import type { State } from "./session/machine";
export class Store<T extends { s: Session } = State> {
  private queue = Promise.resolve();
  constructor(
    private b: EvenAppBridge,
    private fail: (e: unknown) => void,
    private currentKey = "current",
  ) {}
  private async read<T>(key: string, fallback: T): Promise<T> {
    const raw = await this.b.getLocalStorage("g2w:" + key);
    return raw ? JSON.parse(raw) : fallback;
  }
  async load() {
    const ids = await this.read<string[]>("index", []);
    const history: Session[] = [];
    for (const id of ids) {
      const s = await this.read<Session | null>("session:" + id, null);
      if (s?.schemaVersion === 1) history.push(s);
    }
    const active = await this.read<T | null>(this.currentKey, null);
    return { history, active: active?.s?.schemaVersion === 1 ? active : null };
  }
  private write(key: string, obj: unknown) {
    const value = JSON.stringify(obj);
    this.queue = this.queue
      .then(async () => {
        if (!(await this.b.setLocalStorage("g2w:" + key, value)))
          throw Error("일지 저장 실패");
      })
      .catch(this.fail);
    return this.queue;
  }
  archive(s: Session, history: Session[]) {
    this.write("session:" + s.id, s);
    return this.write(
      "index",
      history.map((h) => h.id),
    );
  }
  save(x: T | null) {
    return this.write(this.currentKey, x);
  }
}

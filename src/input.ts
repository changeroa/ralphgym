import type { EvenHubEvent } from "@evenrealities/even_hub_sdk";
export function input(e: EvenHubEvent) {
  const v = e.sysEvent ?? e.textEvent ?? e.listEvent;
  if (!v) return;
  const n = v.eventType ?? 0;
  console.info("input", n, e.sysEvent?.eventSource);
  if ([0, 1, 2, 3, 9, 10].includes(n)) return n;
}

// Both temples support a recording toggle and hold-to-talk.
export function templeAction(
  page: string,
  n: number,
  toggle: boolean,
  recording: boolean,
) {
  if (n === 0 && toggle && (page === "set" || recording))
    return recording ? 10 : 9;
  if (page === "set" && n === 0 && !recording) return 9;
  if (recording && n === 0) return 10;
  if ((page === "set" || page === "rest") && n === 1) return 12;
  return n;
}

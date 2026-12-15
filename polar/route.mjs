import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
const dir = homedir() + "/Library/Caches/local.g2workout.polar";
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (!existsSync(dir + "/key"))
  writeFileSync(dir + "/key", randomBytes(24).toString("hex"), { mode: 0o600 });
const key = readFileSync(dir + "/key", "utf8");
export function polarRoute(server) {
  server.middlewares.use("/api/polar", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "GET" || req.headers["x-g2-polar"] !== key) {
      res.statusCode = 403;
      res.end("{}");
      return;
    }
    try {
      const { ts, bpm, state } = JSON.parse(
        readFileSync(dir + "/latest.json", "utf8"),
      );
      const age = Date.now() - ts;
      if (
        state === "live" &&
        age >= 0 &&
        age < 3500 &&
        Number.isInteger(bpm) &&
        bpm > 0 &&
        bpm < 256
      ) {
        res.end(JSON.stringify({ ts, bpm, ageMs: age }));
        return;
      }
    } catch {}
    res.end('{"bpm":0}');
  });
}

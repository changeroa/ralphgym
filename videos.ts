import type { ViteDevServer } from "vite";
import { execFile } from "node:child_process";
import { machine, groups } from "./src/v7/catalog";
import topics from "./src/v7/topics.json";
const cache = new Map<string, Promise<unknown>>();
let running = 0;
export function videos(server: ViteDevServer) {
  server.middlewares.use("/api/videos", (req, res) => {
    const [id, tag] = (req.url ?? "").slice(1).split("/");
    const exercise = machine(id);
    if (
      req.method !== "GET" ||
      !exercise ||
      !Object.hasOwn(topics, tag) ||
      !groups.some((g) => g.ids.includes(id))
    ) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const q = exercise.name + " " + topics[tag as keyof typeof topics];
    // Only catalog terms leave this machine. Never forward a voice transcript.
    if (!cache.has(q) && running < 3) {
      running++;
      cache.set(
        q,
        new Promise((resolve) => {
          execFile(
            "yt-dlp",
            [
              "--ignore-config",
              "--no-update",
              "--flat-playlist",
              "--socket-timeout",
              "4",
              "--retries",
              "0",
              "-J",
              "ytsearch5:" + q,
            ],
            { timeout: 26000, maxBuffer: 2000000 },
            (err, out) => {
              running--;
              try {
                if (err) throw err;
                const rows = JSON.parse(out)
                  .entries.filter(
                    (v: { id: string; title: string }) =>
                      /^[\w-]{11}$/.test(v.id) &&
                      typeof v.title === "string" &&
                      v.title
                        .replace(/\s/g, "")
                        .includes(exercise.name.replace(/\s/g, "")),
                  )
                  .map((v: { id: string; title: string }) => [
                    v.title.slice(0, 95),
                    v.id,
                  ]);
                if (!rows.length) cache.delete(q);
                resolve(rows);
              } catch {
                cache.delete(q);
                resolve([]);
              }
            },
          );
        }),
      );
    }
    res.setHeader("Content-Type", "application/json");
    Promise.resolve(cache.get(q) ?? []).then((rows) =>
      res.end(JSON.stringify(rows)),
    );
  });
}

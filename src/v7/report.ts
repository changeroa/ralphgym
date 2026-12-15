import { durationText } from "./session";
import type { Session } from "../model";
import { machine } from "./catalog";
import library from "./videos.json";
import topics from "./topics.json";

type Video = [string, string];
export function topic(text: string, id: string): keyof typeof topics {
  const t = text.replace(/\s/g, "");
  if (id === "lat" && /(등아래|하부|아래쪽|아랫등|밑쪽)/.test(t))
    return "lower";
  if (/그립|손목|잡는|전완/.test(t)) return "grip";
  if (/팔꿈|팔꿉|이두|팔만/.test(t)) return "elbow";
  if (/어깨|승모/.test(t)) return "shoulder";
  if (/반동|속도|템포/.test(t)) return "tempo";
  if (/범위|가동|깊이/.test(t)) return "range";
  if (/발판|발위치|발바닥/.test(t)) return "feet";
  if (/호흡|숨/.test(t)) return "breath";
  if (/세팅|높이|의자/.test(t)) return "setup";
  if (/자극|느낌|안와|안오/.test(t)) return "target";
  if (/무게|중량|무겁|가벼/.test(t)) return "load";
  return "form";
}
export function sections(s: Session) {
  return s.items.flatMap((item) => {
    if (!machine(item.id)) return [];
    const notes = s.logs
      .filter((l) => l.id === item.id)
      .flatMap((l, i) =>
        l.memo
          ? [{ index: i + 1, text: l.memo, reps: l.reps, sample: l.sample }]
          : [],
      );
    if (!notes.length) return [];
    const tags = [...new Set(notes.map((n) => topic(n.text, item.id)))];
    return [{ item, notes, tags }];
  });
}
async function references(
  id: string,
  tags: (keyof typeof topics)[],
  base: string,
) {
  const fallback = library[id as keyof typeof library] as Video;
  const chosen: Video[] = [];
  if (tags.includes("lower"))
    chosen.push(["랫풀다운 광배근 하부 자극 방법", "AF8x6sPS7Ug"]);
  const add = (v: Video) => {
    if (!chosen.some((c) => c[1] === v[1])) chosen.push(v);
  };
  const batches = await Promise.all(
    tags.map(async (tag) => {
      try {
        const r = await fetch(base + "/api/videos/" + id + "/" + tag, {
          signal: AbortSignal.timeout(27000),
        });
        if (r.ok)
          return ((await r.json()) as Video[]).filter(
            (v) => typeof v[0] === "string" && /^[\w-]{11}$/.test(v[1]),
          );
      } catch {}
      return [];
    }),
  );
  for (const rows of batches) if (rows.length) add(rows[0]);
  add(fallback);
  return chosen.slice(0, 3);
}
export async function reportPdf(
  s: Session,
  makeCanvas = () => document.createElement("canvas"),
  base = "",
) {
  if (!s.end) throw Error("운동 종료 후 생성할 수 있어요.");
  const [{ jsPDF }, data] = await Promise.all([
    import("jspdf"),
    Promise.all(
      sections(s).map(async (block) => ({
        ...block,
        videos: await references(block.item.id, block.tags, base),
      })),
    ),
  ]);
  if (!data.length) throw Error("저장된 메모가 없어요.");
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const ink = "#103b30",
    muted = "#42665c",
    green = "#117254";
  let page = 0;
  for (const { item, notes, tags, videos } of data) {
    const sheet = makeCanvas();
    sheet.width = 1190;
    sheet.height = 1684;
    const c = sheet.getContext("2d")!;
    c.scale(2, 2);
    const font = (size: number, bold = false) =>
      (c.font =
        (bold ? "700 " : "400 ") +
        size +
        'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif');
    function txt(
      str: string,
      x: number,
      y: number,
      size = 14,
      color = ink,
      bold = false,
    ) {
      font(size, bold);
      c.fillStyle = color;
      c.fillText(str, x, y, 505);
    }
    function lines(str: string, width: number, size = 15) {
      font(size);
      const out: string[] = [];
      let buf = "";
      for (const ch of str) {
        if (ch === "\n" || c.measureText(buf + ch).width > width) {
          out.push(buf);
          buf = "";
        }
        if (ch !== "\n") buf += ch;
      }
      if (buf) out.push(buf);
      return out;
    }
    let y = 0;
    const links: { url: string; y: number }[] = [];
    function start() {
      if (page++) doc.addPage();
      c.fillStyle = "#fcfdfb";
      c.fillRect(0, 0, 595, 842);
      c.fillStyle = ink;
      c.fillRect(0, 0, 595, 146);
      txt("FIRST SET     /     운동 참고 영상", 40, 39, 13, "#acf1bf", true);
      txt(
        new Date(s.start).toLocaleDateString("ko-KR"),
        462,
        39,
        12,
        "#eefaf3",
      );
      txt(item.name, 40, 90, 31, "white", true);
      txt(
        item.part + "   /   " + tags.map((t) => topics[t]).join("   ·   "),
        41,
        121,
        14,
        "#d8f3e0",
      );
      const stats = s.logs.filter((log) => log.id === item.id);
      const seconds = stats.reduce((sum, l) => sum + (l.durationSec ?? 0), 0);
      txt(
        "총 운동 " +
          durationText(s.elapsedSec ?? Math.round((s.end - s.start) / 1000)) +
          "   ·   " +
          s.logs.length +
          "세트    /    평균 " +
          (s.hrAvg ?? "–") +
          "  ·  최고 " +
          (s.hrMax ?? "–") +
          " bpm" +
          (s.hrSource === "sample" ? " (샘플)" : ""),
        40,
        174,
        13,
        muted,
      );
      txt("세트별 음성 메모", 40, 214, 18, ink, true);
      txt(
        item.name +
          "  " +
          stats.length +
          "세트 · 수행 " +
          durationText(seconds),
        230,
        214,
        13,
        green,
      );
      y = 244;
    }
    function finish() {
      txt(
        "FIRST SET     /     " + page.toString().padStart(2, "0"),
        40,
        808,
        11,
        muted,
        true,
      );
      txt("영상 제목을 누르면 YouTube에서 열립니다.", 320, 808, 11, muted);
      doc.addImage(sheet.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, 595, 842);
      for (const l of links) doc.link(40, l.y, 515, 88, { url: l.url });
    }
    start();
    for (const note of notes) {
      const arr = lines(
        (note.sample ? "예시  " : "") + "“" + note.text + "”",
        428,
      );
      while (arr.length) {
        if (y > 725) {
          finish();
          start();
        }
        const part = arr.splice(0, Math.floor((770 - y) / 22));
        txt(
          note.index + "세트" + (note.reps ? " · " + note.reps + "회" : ""),
          40,
          y,
          13,
          green,
          true,
        );
        part.forEach((t) => {
          txt(t, 118, y, 15);
          y += 22;
        });
        y += 15;
      }
    }
    if (y + videos.length * 101 + 106 > 775) {
      finish();
      start();
    }
    txt("함께 볼 영상", 40, y + 24, 18, ink, true);
    y += 47;
    for (const [title, id] of videos) {
      const url = "https://www.youtube.com/watch?v=" + id;
      c.fillStyle = "#e8f3eb";
      c.fillRect(40, y, 515, 88);
      txt("▶", 55, y + 35, 17, green);
      lines(title, 431, 15)
        .slice(0, 2)
        .forEach((str, i) => txt(str, 85, y + 26 + i * 19, 15, ink, true));
      txt(url, 85, y + 69, 12, green);
      links.push({ url, y });
      y += 101;
    }
    const q = encodeURIComponent(
      item.name + " " + tags.map((t) => topics[t]).join(" "),
    );
    txt("관련 영상 더 찾기   ↗", 41, y + 23, 14, green, true);
    doc.link(40, y, 200, 32, {
      url: "https://www.youtube.com/results?search_query=" + q,
    });
    finish();
  }
  return doc.output("arraybuffer");
}
export async function generateReport(s: Session) {
  const file = new File([await reportPdf(s)], "first-set-" + s.id + ".pdf", {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(file);
  return { url, file };
}

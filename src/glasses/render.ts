import {
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";
function page(rows: string[]) {
  return {
    containerTotalNum: rows.length,
    textObject: rows.map(
      (content, i) =>
        new TextContainerProperty({
          containerID: i + 1,
          containerName: "line" + i,
          content,
          isEventCapture: i === 0 ? 1 : 0,
          xPosition: 6,
          yPosition: 4 + 47 * i,
          width: 564,
          height: 46,
          paddingLength: 2,
          borderWidth: 0,
          borderColor: 5,
        }),
    ),
  };
}
export class Display {
  private pageName = "prep";
  private last: string[] = [];
  private pending?: { id: string; rows: string[] };
  private busy = false;
  constructor(
    private bridge: EvenAppBridge,
    private fail: (e: unknown) => void,
  ) {}
  async open(rows: string[]) {
    const code = await this.bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer(page(rows)),
    );
    console.info("startup", code);
    if (code !== 0)
      throw Error(
        "G2 시작 실패 " +
          code +
          " " +
          ["", "invalid", "oversize", "outOfMemory"][code],
      );
    this.last = rows;
  }
  draw(id: string, rows: string[]) {
    this.pending = { id, rows };
    if (!this.busy) void this.flush();
  }
  private async flush() {
    const frame = this.pending;
    if (!frame) {
      this.busy = false;
      return;
    }
    this.busy = true;
    this.pending = undefined;
    const { id, rows } = frame;
    try {
      if (id !== this.pageName) {
        if (
          !(await this.bridge.rebuildPageContainer(
            new RebuildPageContainer(page(rows)),
          ))
        )
          throw Error("G2 화면 전환 실패");
        this.pageName = id;
        this.last = rows;
        console.info("page", id);
      } else {
        for (const [i, content] of rows.entries())
          if (content !== this.last[i]) {
            if (
              !(await this.bridge.textContainerUpgrade(
                new TextContainerUpgrade({
                  containerID: i + 1,
                  containerName: "line" + i,
                  content,
                }),
              ))
            )
              throw Error("G2 갱신 실패");
            this.last[i] = content;
          }
      }
    } catch (e) {
      this.fail(e);
    } finally {
      setTimeout(() => void this.flush(), 105);
    }
  }
}

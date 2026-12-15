import {
  type EvenAppBridge,
  CreateStartUpPageContainer,
  ImageContainerProperty,
  TextContainerProperty,
  ImageRawDataUpdate,
} from "@evenrealities/even_hub_sdk";
const tiles = [0, 1, 2, 3].map(
  (i) =>
    new ImageContainerProperty({
      xPosition: (i % 2) * 288,
      yPosition: Math.floor(i / 2) * 144,
      width: 288,
      height: 144,
      containerID: i + 2,
      containerName: "hud" + i,
      zOrderIndex: i + 2,
    }),
);
function encode(canvas: HTMLCanvasElement, tile: ImageContainerProperty) {
  const part = document.createElement("canvas");
  part.width = 288;
  part.height = 144;
  const c = part.getContext("2d")!;
  c.drawImage(canvas, -tile.xPosition!, -tile.yPosition!);
  const pixels = c.getImageData(0, 0, 288, 144);
  const p = pixels.data;
  for (let i = 0; i < p.length; i += 4)
    p[i] = p[i + 1] = p[i + 2] = Math.round(p[i + 1] / 17) * 17;
  c.putImageData(pixels, 0, 0);
  return part.toDataURL("image/png").split(",")[1];
}
export class HudDisplay {
  private last: string[] = [];
  private pending?: string[];
  private busy = false;
  private closed = false;
  constructor(
    private bridge: EvenAppBridge,
    private fail: (e: string) => void,
  ) {}
  async open() {
    const capture = new TextContainerProperty({
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: 288,
      containerID: 1,
      containerName: "input",
      content: " ",
      borderWidth: 0,
      borderColor: 0,
      paddingLength: 0,
      isEventCapture: 1,
      zOrderIndex: 1,
    });
    const result = await this.bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer({
        containerTotalNum: 5,
        textObject: [capture],
        imageObject: tiles,
      }),
    );
    console.info("v9 startup", result);
    if (result !== 0) throw Error("G2 시작 오류 " + result);
  }
  draw(canvas: HTMLCanvasElement) {
    if (this.closed) return;
    this.pending = tiles.map((t) => encode(canvas, t));
    if (!this.busy) void this.send();
  }
  close() {
    this.closed = true;
  }
  private async send() {
    this.busy = true;
    try {
      while (this.pending && !this.closed) {
        const frame = this.pending;
        this.pending = undefined;
        for (const [i, content] of frame.entries()) {
          if (this.closed) return;
          if (this.last[i] === content) continue;
          const { containerID, containerName } = tiles[i];
          const result = await this.bridge.updateImageRawData(
            new ImageRawDataUpdate({
              containerID,
              containerName,
              imageData: Uint8Array.from(atob(content), (ch) =>
                ch.charCodeAt(0),
              ),
            }),
          );
          if (result !== "success") {
            this.fail("G2 이미지 전송 " + result);
            return;
          }
          this.last[i] = content;
        }
      }
    } catch (e) {
      this.fail(String(e));
    } finally {
      this.busy = false;
    }
  }
}

import { CanvasTexture, SRGBColorSpace } from "three";

// Small shared textures for flat details. Geometry and lighting handle the
// colored pieces, including their bevels and the edges revealed by a flip.
export function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function paintWell(ctx: CanvasRenderingContext2D, styles: CSSStyleDeclaration) {
  ctx.clearRect(0, 0, 128, 128);
  const fill = ctx.createLinearGradient(0, 0, 88, 128);
  fill.addColorStop(0, styles.getPropertyValue("--board-cell-1").trim());
  fill.addColorStop(1, styles.getPropertyValue("--board-cell-2").trim());
  ctx.beginPath();
  ctx.roundRect(0, 0, 128, 128, 9);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 5;
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.shadowColor = "rgba(0,0,0,.7)";
  ctx.strokeStyle = styles.getPropertyValue("--board-cell-border").trim();
  ctx.stroke();
  ctx.restore();
}

export function paintBlocker(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.roundRect(2, 2, 124, 124, 10);
  ctx.fillStyle = "#0c1212";
  ctx.fill();
  ctx.strokeStyle = "#927539";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.clip();
  ctx.strokeStyle = "#192420";
  ctx.lineWidth = 17;
  ctx.beginPath();
  for (let i = -144; i < 144; i += 48) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
  }
  ctx.stroke();
  const gold = ctx.createLinearGradient(0, 26, 0, 100);
  gold.addColorStop(0, "#f5d887");
  gold.addColorStop(1, "#ac7928");
  ctx.strokeStyle = gold;
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.moveTo(33, 33);
  ctx.lineTo(95, 95);
  ctx.moveTo(95, 33);
  ctx.lineTo(33, 95);
  ctx.stroke();
}

export function paintShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowBlur = 10;
  ctx.shadowColor = "#000";
  ctx.beginPath();
  ctx.roundRect(18, 18, 92, 92, 13);
  ctx.fill();
}

export function outlineMap(style: "hint" | "valid" | "invalid") {
  return texture((ctx) => {
    const invalid = style === "invalid";
    ctx.beginPath();
    ctx.roundRect(6, 6, 116, 116, 12);
    ctx.fillStyle = invalid
      ? "rgba(245,25,12,.26)"
      : style === "hint"
        ? "rgba(255,255,255,.28)"
        : "rgba(255,255,255,.06)";
    ctx.fill();
    ctx.lineWidth = invalid ? 10 : 7;
    ctx.strokeStyle = invalid ? "#cf222e" : "rgba(0,0,0,.42)";
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#fff";
    if (style !== "valid") ctx.setLineDash([16, 10]);
    ctx.stroke();
  });
}

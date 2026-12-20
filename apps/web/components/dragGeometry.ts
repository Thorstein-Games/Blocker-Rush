import {
  canPlace,
  type BoardState,
  type PieceTransform,
  type Vec2,
} from "@blocker-rush/shared";
import { FINGER_GAP, TOUCH_GAIN } from "./dragConfig";
import { getPieceVisualCenterLocal, getPieceVisualCenterPx } from "./pieceGeometry";

export type BoardMetrics = {
  rect: Pick<DOMRect, "left" | "top" | "right" | "bottom">;
  gap: number;
  cell: number;
  step: number;
};

export function measureBoard(element: HTMLElement, cols: number): BoardMetrics {
  const rect = element.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
  const cell = (rect.width - gap * (cols - 1)) / cols;
  return { rect, gap, cell, step: cell + gap };
}

export type Grab = {
  touch: boolean;
  start: Vec2;
  center: Vec2;
};

export function projectDrag(
  grab: Grab,
  pointer: Vec2,
  metrics: BoardMetrics,
  transform: PieceTransform,
  board: BoardState,
  viewport: { width: number; height: number },
) {
  const { rect, step } = metrics;
  const half = getPieceVisualCenterPx(getPieceVisualCenterLocal(transform.cells), metrics);
  const dx = pointer.x - grab.start.x;
  const dy = pointer.y - grab.start.y;
  let x = grab.center.x + dx;
  let y = grab.center.y + dy;
  if (grab.touch) {
    // The finger steers the bottom edge. Extra reach helps on upward
    // travel, but must never pull the piece down over the finger.
    const clearance = Math.max(0, Math.min(FINGER_GAP, viewport.height - rect.bottom - 4));
    const bottom = Math.min(pointer.y, grab.start.y + dy * TOUCH_GAIN) - clearance;
    x = Math.max(
      half.x,
      Math.min(viewport.width - half.x, grab.center.x + dx * TOUCH_GAIN),
    );
    y = Math.max(half.y, bottom - half.y);
  }
  const origin = {
    x: Math.round((x - rect.left - half.x) / step),
    y: Math.round((y - rect.top - half.y) / step),
  };
  const intersects = transform.cells.some((part) => {
    const col = origin.x + part.x;
    const row = origin.y + part.y;
    return col >= 0 && row >= 0 && col < board.size.cols && row < board.size.rows;
  });
  return {
    center: { x, y },
    origin,
    intersects,
    valid: canPlace(board, transform, origin),
  };
}

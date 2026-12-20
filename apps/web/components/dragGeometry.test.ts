import { describe, expect, it } from "vitest";
import { createBoard, PIECES, PIECE_TRANSFORMS, withBlockers } from "@blocker-rush/shared";
import { projectDrag } from "./dragGeometry";
import { getTransformFor } from "./pieceGeometry";

const board = createBoard();
const grid = {
  rect: { left: 40, top: 140, bottom: 450, right: 350 },
  gap: 2,
  cell: 50,
  step: 52,
};
const viewport = { width: 390, height: 844 };
const start = { x: 65, y: 690 };
const grab = { start, center: start, touch: true };

describe("piece drag projection", () => {
  it("keeps every orientation reachable from either end of the tray with finger clearance", () => {
    for (const piece of PIECES) {
      for (const shape of PIECE_TRANSFORMS[piece.id]) {
        for (const x of [0, 6 - shape.width]) {
          for (const y of [0, 6 - shape.height]) {
            const centerX = grid.rect.left + (x + shape.width / 2) * grid.step - 1;
            const bottom = grid.rect.top + (y + shape.height) * grid.step - 2;
            for (const start of [
              { x: 40, y: 620 },
              { x: 350, y: 760 },
            ]) {
              const pointer = {
                x: start.x + (centerX - start.x) / 1.22,
                y: start.y + (bottom + 20 - start.y) / 1.22,
              };
              expect(pointer.x).toBeGreaterThan(0);
              expect(pointer.x).toBeLessThan(viewport.width);
              expect(pointer.y).toBeLessThan(start.y);
              const result = projectDrag(
                { start, center: start, touch: true },
                pointer,
                grid,
                shape,
                board,
                viewport,
              );
              expect(result.origin).toEqual({ x, y });
              expect(result.valid).toBe(true);
              expect(
                pointer.y - result.center.y - (shape.height * 26 - 1),
              ).toBeGreaterThanOrEqual(20);
            }
          }
        }
      }
    }
  });

  it("does not slide an invalid drag to a different legal placement", () => {
    const blocked = withBlockers([{ col: "A", row: 1 }]);
    const shape = getTransformFor("p1", 0, false);
    const at = (x: number) =>
      projectDrag({ ...grab, touch: false }, { x, y: 165 }, grid, shape, blocked, viewport);
    expect(at(90)).toMatchObject({
      valid: false,
      origin: { x: 0, y: 0 },
      intersects: true,
    });
    expect(at(92)).toMatchObject({ valid: true, origin: { x: 1, y: 0 } });
    expect(at(7)).toMatchObject({ valid: false, intersects: false });
  });

  it("preserves the mouse grab offset and accounts for fractional cell sizes", () => {
    const shape = getTransformFor("p8", 1, true);
    const result = projectDrag(
      { start, center: { x: 78, y: 684 }, touch: false },
      { x: 115, y: 294 },
      { ...grid, cell: 50.75, step: 52.75 },
      shape,
      board,
      viewport,
    );
    expect(result.center).toEqual({ x: 128, y: 288 });
    expect(result.origin).toEqual({ x: 1, y: 2 });
  });

  it("makes the bottom row reachable on short screens and limits overshoot at the top", () => {
    const shape = getTransformFor("p9", 1, false);
    const pickup = { x: 65, y: 200 };
    const short = { width: 390, height: 460 };
    const at = (y: number) =>
      projectDrag(
        { start: pickup, center: pickup, touch: true },
        { x: 65, y },
        grid,
        shape,
        board,
        short,
      );
    expect(at(456).origin).toEqual({ x: 0, y: 2 });
    expect(at(10).center.y).toBe(103);
  });
});

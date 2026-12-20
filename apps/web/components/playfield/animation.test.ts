import { expect, it } from "vitest";
import { PieceMotion } from "./animation";

const tray = { x: 100, y: 520, step: 21, cell: 20, lift: 0 };
const hand = { x: 60, y: 120, step: 52, cell: 50, lift: 1 };
const initial = { rotation: 0, flipped: false };

it("follows the latest pointer during an independent rotation and finishes on demand", () => {
  const tween = new PieceMotion();
  tween.sample("tray", tray, initial, 0, false);
  tween.sample("hand", hand, initial, 1, false);
  expect(tween.sample("hand", hand, initial, 51, false).cell).toBeGreaterThan(20);
  expect(tween.sample("hand", hand, initial, 101, false)).toMatchObject(hand);
  const turn = { rotation: 3, flipped: true };
  tween.sample("hand", hand, turn, 111, false);
  const midway = tween.sample("hand", { ...hand, x: 212 }, turn, 180, false);
  expect(midway.x).toBe(212);
  expect(midway.rotation).toBeLessThan(0);
  expect(midway.flip).toBeGreaterThan(0);
  expect(tween.animating).toBe(true);
  tween.sample("hand", hand, turn, 261, false);
  expect(tween.animating).toBe(false);
  tween.sample("tray", tray, initial, 300, false);
  expect(tween.sample("tray", tray, initial, 451, false)).toMatchObject(tray);
  expect(tween.animating).toBe(false);
});

it("skips travel and turning with reduced motion", () => {
  const tween = new PieceMotion();
  tween.sample("tray", tray, initial, 0, true);
  const result = tween.sample("hand", hand, { rotation: 2, flipped: true }, 10, true);
  expect(result).toMatchObject({ ...hand, rotation: 2, flip: 1 });
  expect(tween.animating).toBe(false);
});

import { test, expect, type Locator } from "@playwright/test";

const puzzle = "/blocker-rush/casual?p=A2A4D1D2F4F5F6";
const center = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("touch reach, cancel, invalid placement and undo", async ({ page }, info) => {
  await page.goto(puzzle);
  const board = page.locator(".board");
  await expect(page.locator('[data-renderer="three"] canvas.playfield')).toBeVisible();
  const cell = (index: number) => board.locator(`[data-index="${index}"]`);
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
    point?: { x: number; y: number },
  ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
  const drag = async (from: Locator, bottomCell: Locator) => {
    const start = await center(from);
    const target = (await bottomCell.boundingBox())!;
    const dx = (target.x + target.width / 2 - start.x) / 1.22;
    const dy = (target.y + target.height + 20 - start.y) / 1.22;
    await touch("touchStart", start);
    // Exercise pickup and aiming as separate phases. A single jump followed
    // immediately by release can register as a fling and swallow the next tap.
    await touch("touchMove", { x: start.x + dx / 2, y: start.y + dy / 2 });
    await expect(page.locator("body")).toHaveClass(/piece-in-hand/);
    await touch("touchMove", { x: start.x + dx, y: start.y + dy });
  };
  const line = page.getByRole("button", { name: "Select Long Line" });
  await line.tap();
  await expect(page.locator(".board-feedback")).toBeHidden();
  await page.getByRole("button", { name: "Rotate", exact: true }).tap();
  // The left column and right column have blockers. B1 through B4 are free.
  await drag(line, cell(19));
  await page.waitForTimeout(200); // capture the lifted piece after the pickup animation
  await info.attach("touch-preview", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await touch("touchEnd");
  for (const i of [1, 7, 13, 19]) await expect(cell(i)).toHaveClass(/piece/);

  await drag(cell(19), cell(15));
  await touch("touchCancel");
  await expect(page.locator("html")).not.toHaveClass(/touch-scroll-locked/);
  await expect(cell(19)).toHaveClass(/piece/);
  await drag(cell(19), cell(18));
  const undo = page.getByRole("button", { name: "Undo" });
  await expect(undo).toBeDisabled();
  await touch("touchEnd");
  await expect(page.locator(".board-feedback")).toContainText("blocker");
  await expect(cell(19)).toHaveClass(/piece/);
  await expect(undo).toBeEnabled();
  await undo.tap();
  await expect(page.locator(".board-cell.piece")).toHaveCount(0);
});

test("context loss restores DOM play and recovery preserves the board", async ({
  page,
}) => {
  await page.goto(puzzle);
  const surface = page.locator(".game-center");
  const canvas = page.locator("canvas.playfield");
  await expect(surface).toHaveAttribute("data-renderer", "three");
  await canvas.evaluate((node: HTMLCanvasElement) => {
    const ext = node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    node.addEventListener("recover", () => ext.restoreContext());
    ext.loseContext();
  });
  await expect(surface).not.toHaveAttribute("data-renderer", "three");
  await page.getByRole("button", { name: "Select Dot" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".board-cell.piece")).toHaveCount(1);
  await canvas.dispatchEvent("recover");
  await expect(surface).toHaveAttribute("data-renderer", "three");
  await expect(page.locator(".board-cell.piece")).toHaveCount(1);
});

test("forced colors and reduced motion retain keyboard and mouse access", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(puzzle);
  await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
  await expect(page.locator("canvas.playfield")).toBeHidden();
  await page
    .getByRole("button", { name: "Select Dot" })
    .dragTo(page.locator('[data-index="0"]'));
  await expect(page.locator(".board-cell.piece")).toHaveCount(1);
  await page.emulateMedia({ forcedColors: "none", reducedMotion: "reduce" });
  await expect(page.locator("canvas.playfield")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".board-cell.piece")).toHaveCount(0);
});

test("turning in hand, a fast release, Escape and double-tap removal", async ({ page }) => {
  await page.goto(puzzle);
  await expect(page.locator("canvas.playfield")).toBeVisible();
  const twin = page.getByRole("button", { name: "Select Twin" });
  const cell = (i: number) => page.locator(`[data-index="${i}"]`);
  await twin.hover();
  await page.mouse.down();
  await cell(20).hover();
  await page.keyboard.press("d");
  await page.keyboard.press("f");
  const a = await center(cell(2));
  const b = await center(cell(8));
  // Release before the turn animation finishes, without waiting for a paint.
  await page.mouse.move(a.x, (a.y + b.y) / 2);
  await page.mouse.up();
  await expect(cell(2)).toHaveClass(/piece/);
  await expect(cell(8)).toHaveClass(/piece/);

  await cell(2).hover();
  await page.mouse.down();
  await page.mouse.move(2, 2);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(cell(2)).toHaveClass(/piece/);
  await expect(page.locator("body")).not.toHaveClass(/piece-in-hand/);
  await cell(2).tap();
  await cell(2).tap();
  await expect(page.locator(".board-cell.piece")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cell(8)).toHaveClass(/piece/);
  await cell(2).hover();
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(page.locator(".board-cell.piece")).toHaveCount(0);
});

test("a short screen brings the board back into reach on lift", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(puzzle);
  const dot = page.getByRole("button", { name: "Select Dot" });
  await dot.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 260));
  const board = page.locator(".board");
  expect((await board.boundingBox())!.y).toBeLessThan(0);
  const cdp = await page.context().newCDPSession(page);
  const start = await center(dot);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ ...start, y: start.y - 28 }],
  });
  await expect(page.locator("body")).toHaveClass(/piece-in-hand/);
  const rect = (await board.boundingBox())!;
  expect(rect.y).toBeGreaterThanOrEqual(0);
  expect(rect.y + rect.height + 20).toBeLessThan(568);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await expect(page.locator(".board-cell.piece")).toHaveCount(0);
});

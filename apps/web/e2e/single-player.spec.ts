import { test, expect, type Page } from "@playwright/test";
// Imported file-by-file: the package index pulls in the puzzle dataset via a
// JSON import assertion, which the test runner's transform doesn't need.
import { solveFromPlacements, solvePuzzle } from "../../../packages/shared/src/solver";
import { parsePuzzleId } from "../../../packages/shared/src/coords";
import { PIECES, PIECE_TRANSFORMS } from "../../../packages/shared/src/pieces";

// Single-player flows. None of these need megingjord.

const STATS_KEY = "blockerRush.daily.stats";
const PROGRESS_KEY = "blockerRush.daily.progress";

/** Fails the test on uncaught exceptions and console errors (incl. hydration). */
const watchForErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
};

const contextStrip = (page: Page) => page.locator(".game-context-strip");
const pieceCells = (page: Page) => page.locator(".board-cell.piece");

test("the instructions below the puzzle link to the full guide", async ({ page }) => {
  await page.goto("/blocker-rush");
  const instructions = page.locator(".seo-content");
  await expect(instructions.getByRole("heading", { name: "How to play" })).toBeVisible();
  await expect(instructions.getByRole("link", { name: /full Blocker Rush guide/ })).toHaveAttribute(
    "href",
    "https://thorsteingames.com/guides/blocker-rush",
  );
});

test.describe("daily puzzle", () => {
  test("solve, streak, reload and share", async ({ browser }) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    // Force the clipboard path of the share button.
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
    });
    const page = await context.newPage();
    const errors = watchForErrors(page);

    await page.goto("/blocker-rush");
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
    const saved = await expect
      .poll(async () =>
        page.evaluate((key) => window.localStorage.getItem(key), PROGRESS_KEY),
      )
      .not.toBeNull()
      .then(() =>
        page.evaluate(
          (key) => JSON.parse(window.localStorage.getItem(key)!),
          PROGRESS_KEY,
        ),
      );
    const puzzleId: string = saved.puzzleId;

    // Restore every piece but the 1×1 Dot from a real solution, then place
    // the Dot through the UI so the final move goes through GameContext.
    const solution = solvePuzzle(parsePuzzleId(puzzleId), { maxSolutions: 1 })
      .firstSolution!;
    const pieceStates = Object.fromEntries(
      PIECES.map((piece) => [piece.id, { rotation: 0, flipped: false }]),
    );
    await page.evaluate(
      ({ key, progress }) => window.localStorage.setItem(key, JSON.stringify(progress)),
      {
        key: PROGRESS_KEY,
        progress: {
          dateKey: saved.dateKey,
          puzzleId,
          placements: Object.values(solution).filter((p) => p.pieceId !== "p1"),
          pieceStates,
          startedAt: Date.now(),
          moveCount: 8,
          elapsedMs: 95_000,
        },
      },
    );
    await page.reload();
    await expect(pieceCells(page)).toHaveCount(28);
    // No streak yet: it isn't shown until there is one.
    await expect(contextStrip(page)).not.toContainText("streak");
    // Timer resumes from the saved time rather than restarting.
    await expect(page.getByLabel("Solve time")).toHaveText(/^1:3\d$/);

    await page.getByRole("button", { name: "Select Dot" }).click();
    await page.locator(".board-cell:not(.blocker):not(.piece)").click();

    await expect(pieceCells(page)).toHaveCount(29);
    // Moves from before the reload count too (8 restored + the Dot).
    const completed = page.getByRole("status").filter({ hasText: "Completed in" });
    await expect(completed).toHaveText(/^Completed in 1:3\d with 9 moves\.$/);
    const completedText = await completed.textContent();
    await expect(contextStrip(page)).toContainText("1-day streak");

    // Solved state, time and streak survive a reload without changing.
    await page.reload();
    await expect(pieceCells(page)).toHaveCount(29);
    await expect(contextStrip(page)).toContainText("1-day streak");
    await expect(completed).toHaveText(completedText!);
    await page.waitForTimeout(1500);
    await expect(completed).toHaveText(completedText!);
    const stats = await page.evaluate(
      (key) => JSON.parse(window.localStorage.getItem(key)!),
      STATS_KEY,
    );
    expect(stats).toEqual({ streak: 1, lastCompletedDateKey: saved.dateKey, bestStreak: 1 });

    // Share link points at the game, not the host site's root.
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    // Time, moves and streak, then a link to this day's page (not the home
    // page), so a friend opening it later still gets the same board.
    const lines = shared.split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^Blocker Rush · [A-Z][a-z]{2} \d{1,2} · (Easy|Medium|Hard|Insane)$/);
    expect(lines[1]).toMatch(/^⏱️ 1:3\d · 9 moves$/);
    expect(completedText).toContain(lines[1]!.slice("⏱️ ".length, -" · 9 moves".length));
    expect(lines[2]).toBe("🔥 1-day streak");
    expect(lines[3]).toMatch(new RegExp(`/blocker-rush/daily/${saved.dateKey}$`));

    expect(errors).toEqual([]);
    await context.close();
  });

  test("hydrates cleanly for a returning player on a later day", async ({ page }) => {
    // The page HTML is rendered before the visitor's date and streak are
    // known. Simulate both differing from the server: a later day than
    // "now", with a streak from the day before it.
    const later = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const yesterday = new Date(later);
    yesterday.setDate(yesterday.getDate() - 1);
    const dateKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    await page.clock.setFixedTime(later);
    await page.addInitScript(
      ({ key, value }) => window.localStorage.setItem(key, value),
      {
        key: STATS_KEY,
        value: JSON.stringify({ streak: 5, lastCompletedDateKey: dateKey(yesterday) }),
      },
    );
    const errors = watchForErrors(page);

    await page.goto("/blocker-rush");
    await expect(contextStrip(page)).toContainText("5-day streak");
    await expect(contextStrip(page).locator("time")).toHaveAttribute(
      "datetime",
      dateKey(later),
    );
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
    expect(errors).toEqual([]);
  });
});

test.describe("placing pieces", () => {
  // Empty puzzle-free board positions are easiest on a casual puzzle.
  const PUZZLE = "A2A4D1D2F4F5F6";
  const cell = (page: Page, index: number) => page.locator(`.board-cell[data-index="${index}"]`);

  test("a tap places the piece over the tapped square", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/casual?p=${PUZZLE}`);
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
    // The 2×2 Square, tapped on row 4 column 3 (index 20): it must cover it.
    await page.getByRole("button", { name: "Select Square" }).click();
    // With a mouse, the outline shows where it will go before the click.
    await cell(page, 20).hover();
    await expect(page.locator(".ghost.outline .ghost-cell")).toHaveCount(4);
    await cell(page, 20).click();
    await expect(pieceCells(page)).toHaveCount(4);
    await expect(cell(page, 20)).toHaveClass(/piece/);
    expect(errors).toEqual([]);
  });

  test("dragging a piece from the tray onto the board places it", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/casual?p=${PUZZLE}`);
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
    const from = await page.getByRole("button", { name: "Select Square" }).boundingBox();
    const to = await cell(page, 20).boundingBox();
    const start = { x: from!.x + from!.width / 2, y: from!.y + from!.height / 2 };
    // The 2×2 piece's middle should land on the corner shared by squares 20,
    // 21, 26 and 27. A dragged piece moves DRAG_GAIN (1.22) times as far as
    // the pointer and floats DRAG_VISUAL_OFFSET_Y (64px) above it.
    const target = { x: to!.x + to!.width + 1, y: to!.y + to!.height + 1 };
    const end = {
      x: start.x + (target.x - start.x) / 1.22,
      y: start.y + (target.y + 64 - start.y) / 1.22,
    };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 20 });
    await expect(page.locator(".ghost:not(.invalid) .ghost-cell")).toHaveCount(4);
    await page.mouse.up();
    await expect(pieceCells(page)).toHaveCount(4);
    expect(errors).toEqual([]);
  });

  test("dragging a placed piece moves it", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/casual?p=${PUZZLE}`);
    await page.getByRole("button", { name: "Select Dot" }).click();
    await cell(page, 0).click();
    await expect(cell(page, 0)).toHaveClass(/piece/);
    const from = await cell(page, 0).boundingBox();
    const to = await cell(page, 14).boundingBox();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 20; i += 1) {
      await page.mouse.move(
        from!.x + from!.width / 2 + ((to!.x - from!.x) * i) / 20,
        from!.y + from!.height / 2 + ((to!.y - from!.y) * i) / 20,
      );
    }
    await expect(page.locator(".ghost:not(.invalid) .ghost-cell")).toHaveCount(1);
    await page.mouse.up();
    await expect(pieceCells(page)).toHaveCount(1);
    await expect(cell(page, 0)).not.toHaveClass(/piece/);
    expect(errors).toEqual([]);
  });

  test("a placed piece can be taken back from the tray", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/casual?p=${PUZZLE}`);
    await page.getByRole("button", { name: "Select Dot" }).click();
    await cell(page, 0).click();
    await expect(pieceCells(page)).toHaveCount(1);
    await page.getByRole("button", { name: "Take back Dot" }).click();
    await expect(pieceCells(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Select Dot" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("tapping any outlined hint square places the hinted piece", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/casual?p=${PUZZLE}`);
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
    await page.getByRole("button", { name: "Hint", exact: true }).click();
    await expect(page.getByText(/^Hint: place .+ on the outlined squares\.$/)).toBeVisible();
    // Tap the last outlined square (often not the piece's corner).
    const outlined = page.locator(".ghost .ghost-cell");
    const count = await outlined.count();
    const target = await outlined.nth(count - 1).boundingBox();
    await page.mouse.move(0, 0);
    await page.mouse.click(target!.x + target!.width / 2, target!.y + target!.height / 2);
    await expect(pieceCells(page)).toHaveCount(count);
    await expect(page.locator(".board-feedback.error")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("hints", () => {
  const hintButton = (page: Page) => page.getByRole("button", { name: "Hint", exact: true });

  test("following hints solves the daily puzzle and is counted", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto("/blocker-rush");
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);

    for (let step = 1; step <= PIECES.length; step += 1) {
      await hintButton(page).click();
      await expect(page.getByText(/^Hint: place .+ on the outlined squares\.$/)).toBeVisible();
      // The hint selects and orients the piece and focuses its square, on the
      // next frame: wait for that, or Enter lands on the Hint button and asks again.
      await expect(page.locator('[role="gridcell"]:focus')).toHaveCount(1);
      await page.keyboard.press("Enter");
      await expect
        .poll(() =>
          page.evaluate(
            (key) => JSON.parse(window.localStorage.getItem(key) ?? "{}").placements?.length,
            PROGRESS_KEY,
          ),
        )
        .toBe(step);
    }

    await expect(pieceCells(page)).toHaveCount(29);
    await expect(page.getByRole("status").filter({ hasText: "Completed in" })).toHaveText(
      /with 9 moves and 9 hints\.$/,
    );
    // Survives a reload.
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Completed in" })).toHaveText(
      /with 9 moves and 9 hints\.$/,
    );
    expect(errors).toEqual([]);
  });

  test("says which piece to take back from a dead end", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto("/blocker-rush/casual?p=A2A4D1D2F4F5F6");
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);

    // A square for the Dot that no solution uses.
    const blockers = parsePuzzleId("A2A4D1D2F4F5F6");
    const taken = new Set(blockers.map((b) => (b.row - 1) * 6 + b.col.charCodeAt(0) - 65));
    let deadEnd = -1;
    for (let index = 0; index < 36 && deadEnd < 0; index += 1) {
      if (taken.has(index)) continue;
      const fixed = {
        p1: { transformId: PIECE_TRANSFORMS.p1[0]!.id, origin: { x: index % 6, y: Math.floor(index / 6) } },
      };
      if (!solveFromPlacements(blockers, fixed).firstSolution) deadEnd = index;
    }
    expect(deadEnd).toBeGreaterThanOrEqual(0);

    await page.getByRole("button", { name: "Select Dot" }).click();
    await page.locator(`.board-cell[data-index="${deadEnd}"]`).click();
    await expect(pieceCells(page)).toHaveCount(1);

    await hintButton(page).click();
    await expect(page.getByRole("status").filter({ hasText: "the Dot can't stay where it is" })).toBeVisible();
    // The hint offers to take it back, right there.
    await page.getByRole("button", { name: "Take back the Dot" }).click();
    await expect(pieceCells(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

const localDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDateKey(date);
};

test.describe("daily archive", () => {
  test("solving a past day records it without touching the streak", async ({ browser }) => {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
    });
    const page = await context.newPage();
    const errors = watchForErrors(page);
    const dateKey = daysAgo(3);
    const progressKey = `blockerRush.archive.progress.${dateKey}`;

    await page.goto(`/blocker-rush/daily/${dateKey}`);
    await expect(page).toHaveTitle(/^Daily Puzzle for .+ \| Blocker Rush$/);
    // Day pages stay out of search; the archive list is indexed.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
    await expect(contextStrip(page)).toContainText("Archive");
    await expect(contextStrip(page)).not.toContainText("streak");
    await expect(contextStrip(page).locator("time")).toHaveAttribute("datetime", dateKey);
    await expect(page.locator(".board-cell.blocker")).toHaveCount(7);

    const puzzleId: string = await expect
      .poll(async () =>
        page.evaluate((key) => window.localStorage.getItem(key), progressKey),
      )
      .not.toBeNull()
      .then(() =>
        page.evaluate((key) => JSON.parse(window.localStorage.getItem(key)!).puzzleId, progressKey),
      );
    // Today's progress is separate and untouched.
    expect(await page.evaluate((key) => window.localStorage.getItem(key), PROGRESS_KEY)).toBeNull();

    const solution = solvePuzzle(parsePuzzleId(puzzleId), { maxSolutions: 1 }).firstSolution!;
    await page.evaluate(
      ({ key, progress }) => window.localStorage.setItem(key, JSON.stringify(progress)),
      {
        key: progressKey,
        progress: {
          dateKey,
          puzzleId,
          placements: Object.values(solution).filter((p) => p.pieceId !== "p1"),
          pieceStates: Object.fromEntries(
            PIECES.map((piece) => [piece.id, { rotation: 0, flipped: false }]),
          ),
          startedAt: Date.now(),
          moveCount: 8,
          elapsedMs: 60_000,
        },
      },
    );
    await page.reload();
    await expect(pieceCells(page)).toHaveCount(28);
    await page.getByRole("button", { name: "Select Dot" }).click();
    await page.locator(".board-cell:not(.blocker):not(.piece)").click();

    const completed = page.getByRole("status").filter({ hasText: "Completed in" });
    await expect(completed).toHaveText(/^Completed in 1:0\d with 9 moves\.$/);

    // Recorded in the solve history, with no streak written.
    const history = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("blockerRush.daily.history")!),
    );
    expect(history[dateKey]).toMatchObject({ moves: 9 });
    expect(await page.evaluate((key) => window.localStorage.getItem(key), STATS_KEY)).toBeNull();

    // Share links to this day's page.
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    // No streak line: past puzzles don't count toward it.
    const lines = shared.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^⏱️ 1:0\d · 9 moves$/);
    expect(lines[2]).toMatch(new RegExp(`/blocker-rush/daily/${dateKey}$`));

    // The archive list shows it solved, with its time; today links home.
    await page.getByRole("button", { name: "More Past Puzzles" }).click();
    await expect(page).toHaveURL(/\/blocker-rush\/daily$/);
    const day = page.locator(`a[href$="/daily/${dateKey}"]`);
    await expect(day).toHaveClass(/solved/);
    await expect(day).toContainText(/✓ 1:0\d/);
    await expect(page.locator(`a[href$="/daily/${daysAgo(1)}"]`)).not.toHaveClass(/solved/);
    await expect(page.locator(".archive-day").first()).toContainText("Today");
    await expect(page.locator(".archive-day").first()).toHaveAttribute("href", "/blocker-rush");

    // The stats panel counts the solve under that day's difficulty, with no
    // streak.
    await page.getByRole("button", { name: "Open stats" }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.locator(".stat-card").filter({ hasText: "Solved" })).toContainText("1");
    await expect(panel.locator(".stat-card").filter({ hasText: /^Streak/ })).toContainText("0");
    const difficulty = (await day.locator(".badge").textContent())!.trim().toLowerCase();
    const row = panel.getByRole("row", { name: new RegExp(`^${difficulty} `, "i") });
    await expect(row.getByRole("cell").nth(0)).toHaveText("1");
    await expect(row.getByRole("cell").nth(2)).toHaveText(/^1:0\d$/);

    expect(errors).toEqual([]);
    await context.close();
  });

  test("today's date redirects to the daily page", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/daily/${daysAgo(0)}`);
    await expect(page).toHaveURL(/\/blocker-rush$/);
    await expect(contextStrip(page)).toContainText("Daily");
    expect(errors).toEqual([]);
  });

  test("a future date isn't playable yet", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto(`/blocker-rush/daily/${daysAgo(-2)}`);
    await expect(page.getByRole("status")).toContainText("isn't out yet");
    await expect(page.locator(".board-cell")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  for (const bad of ["2026-02-30", "2020-01-01", "yesterday"]) {
    test(`invalid date ${bad} is a 404`, async ({ page }) => {
      const response = await page.goto(`/blocker-rush/daily/${bad}`);
      expect(response?.status()).toBe(404);
    });
  }
});

test("casual ?p= link loads that exact puzzle", async ({ page }) => {
  const errors = watchForErrors(page);
  const id = "A2A4D1D2F4F5F6";
  await page.goto(`/blocker-rush/casual?p=${id}`);
  const blockers = page.locator(".board-cell.blocker");
  await expect(blockers).toHaveCount(7);
  const labels = await blockers.evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute("aria-label")),
  );
  // "A2" = column A (1), row 2.
  const expected = parsePuzzleId(id).map(
    ({ col, row }) =>
      `Row ${row}, column ${col.charCodeAt(0) - 64}: blocker`,
  );
  expect(labels.sort()).toEqual(expected.sort());
  expect(errors).toEqual([]);
});

test.describe("pages load without errors", () => {
  for (const path of ["/blocker-rush", "/blocker-rush/casual"]) {
    test(path, async ({ page }) => {
      const errors = watchForErrors(page);
      await page.goto(path);
      await expect(page.locator(".board-cell.blocker")).toHaveCount(7);
      expect(errors).toEqual([]);
    });
  }

  test("/blocker-rush/daily", async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto("/blocker-rush/daily");
    await expect(page.locator(".archive-day").first()).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index, follow/);
    expect(errors).toEqual([]);
  });

  test("unknown path returns the 404 page", async ({ page }) => {
    const errors = watchForErrors(page);
    const response = await page.goto("/blocker-rush/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("could not be found")).toBeVisible();
    // The 404 response itself is logged as a console error; nothing else.
    expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
  });
});

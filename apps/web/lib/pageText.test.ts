import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The games are drawn in the browser, so this text is most of what a search
// engine can read. Each page has its own; don't copy it from one to another.
const text = (page: string) => {
  const source = readFileSync(new URL(`../app/${page}/page.tsx`, import.meta.url), "utf8");
  return source.slice(source.indexOf("<SeoContent")).replace(/<[^>]+>/g, " ").trim().split(/\s+/);
};

it.each([["daily", 250], ["casual", 250], ["multiplayer", 250], ["how-to-play", 500]])(
  "has enough to read on /%s", (page, words) => {
    expect(text(page).length).toBeGreaterThanOrEqual(words);
  });

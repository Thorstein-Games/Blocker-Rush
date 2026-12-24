import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinIdentity } from "./identity";

// The tests run without a DOM: just the two things joinIdentity looks at.
let script: EventTarget | null;
let page: EventTarget & { TG?: unknown };
beforeEach(() => {
  vi.useFakeTimers();
  script = new EventTarget();
  page = new EventTarget();
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", { querySelector: () => script });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tg = { joinOptions: async (name: string) => ({ avatar: `fox.gold.${name}`, accessToken: "token" }) };

describe("joinIdentity", () => {
  it("sends what the bar says", async () => {
    page.TG = tg;
    expect(await joinIdentity("bo")).toEqual({ avatar: "fox.gold.bo", accessToken: "token" });
  });

  it("is empty at once without the bar", async () => {
    script = null;
    expect(await joinIdentity("bo")).toEqual({});
  });

  it("waits for a bar that's still loading", async () => {
    const joining = joinIdentity("bo");
    page.TG = tg;
    page.dispatchEvent(new Event("tg:ready"));
    expect(await joining).toMatchObject({ accessToken: "token" });
  });

  it("doesn't hold up the join when the bar fails or never answers", async () => {
    const failed = joinIdentity("bo");
    script!.dispatchEvent(new Event("error"));
    expect(await failed).toEqual({});
    const slow = joinIdentity("bo");
    await vi.advanceTimersByTimeAsync(1500);
    expect(await slow).toEqual({});
    // A bar from before joinOptions, and one that fails.
    page.TG = {};
    expect(await joinIdentity("bo")).toEqual({});
    page.TG = { joinOptions: () => Promise.reject(new Error("no")) };
    expect(await joinIdentity("bo")).toEqual({});
  });
});

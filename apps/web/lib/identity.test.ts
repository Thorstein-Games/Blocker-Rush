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

const tg = (token: string | null) => ({ avatar: { mine: (name: string) => `fox.gold.${name}` }, accessToken: async () => token });

describe("joinIdentity", () => {
  it("sends the avatar, and a signed-in player's token", async () => {
    page.TG = tg("token");
    expect(await joinIdentity("bo")).toEqual({ avatar: "fox.gold.bo", accessToken: "token" });
    page.TG = tg(null);
    expect(await joinIdentity("bo")).toEqual({ avatar: "fox.gold.bo" });
  });

  it("is empty at once without the bar", async () => {
    script = null;
    expect(await joinIdentity("bo")).toEqual({});
  });

  it("waits for a bar that's still loading", async () => {
    const joining = joinIdentity("bo");
    page.TG = tg("token");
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
    page.TG = { avatar: tg("").avatar, accessToken: () => new Promise(() => {}) };
    const stuck = joinIdentity("bo");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await stuck).toEqual({ avatar: "fox.gold.bo" });
    page.TG = { accessToken: () => Promise.reject(new Error("no")) };
    expect(await joinIdentity("bo")).toEqual({});
  });
});

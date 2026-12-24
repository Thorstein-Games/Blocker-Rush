// Who's joining a room, from the shared Thorstein Games bar (tg-bar.js, see
// the thorstein-games-website repo's docs/friends.md): the avatar this browser
// uses, and a signed-in player's access token, which only the game server
// reads. It lets the server count the match for their account and lets other
// players open their card. Without the bar (tests, offline) it's empty and the
// player joins as a guest.

export type Identity = { avatar?: string; accessToken?: string };

type TG = {
  joinOptions?(name: string): Promise<Identity>;
};

const readTG = () => (window as unknown as { TG?: TG }).TG;

/** The bar's API, waiting a moment for its script: a room link joins on load. */
const loadTG = async (): Promise<TG | undefined> => {
  const script = document.querySelector('script[src*="tg-bar.js"]');
  if (readTG() || !script) return readTG();
  await new Promise<void>((resolve) => {
    window.addEventListener("tg:ready", () => resolve(), { once: true });
    script.addEventListener("error", () => resolve(), { once: true });
    setTimeout(resolve, 1500);
  });
  return readTG();
};

/** Join options for `name`. Never throws; the bar never holds a join up for long. */
export const joinIdentity = async (name: string): Promise<Identity> => {
  try {
    return (await (await loadTG())?.joinOptions?.(name)) ?? {};
  } catch {
    return {};
  }
};

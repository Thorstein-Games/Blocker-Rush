// Who's joining a room, from the shared Thorstein Games bar (tg-bar.js, see
// the thorstein-games-website repo's docs/friends.md): the avatar this browser
// uses, and a signed-in player's access token, which only the game server
// reads. It lets the server count the match for their account and lets other
// players open their card. Without the bar (tests, offline) it's empty and the
// player joins as a guest.

export type Identity = { avatar?: string; accessToken?: string };

type TG = {
  avatar?: { mine(name: string): string };
  accessToken?(): Promise<string | null>;
};

const readTG = () => (window as unknown as { TG?: TG }).TG;

const within = <T>(ms: number, promise: Promise<T>): Promise<T | undefined> =>
  Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);

/** The bar's API, waiting a moment for its script: a room link joins on load. */
const loadTG = async (): Promise<TG | undefined> => {
  const script = document.querySelector('script[src*="tg-bar.js"]');
  if (readTG() || !script) return readTG();
  await within(
    1500,
    new Promise<void>((resolve) => {
      window.addEventListener("tg:ready", () => resolve(), { once: true });
      script.addEventListener("error", () => resolve(), { once: true });
    }),
  );
  return readTG();
};

/** Join options for `name`. Never throws, and never holds a join up for long. */
export const joinIdentity = async (name: string): Promise<Identity> => {
  try {
    const tg = await loadTG();
    if (!tg) return {};
    const avatar = tg.avatar?.mine(name);
    const accessToken = tg.accessToken ? await within(3000, tg.accessToken()) : null;
    return { ...(avatar ? { avatar } : {}), ...(accessToken ? { accessToken } : {}) };
  } catch {
    return {};
  }
};

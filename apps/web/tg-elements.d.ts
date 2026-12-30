// The shared Thorstein Games bar/footer elements from
// https://thorsteingames.com/tg-bar.js (see CLAUDE.md).
import type { DetailedHTMLProps, HTMLAttributes } from "react";

type TgElement = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  game?: string;
  limit?: number;
  // React 18 writes `className` on custom elements as a literal attribute, so
  // use `class` on these tags.
  class?: string;
  format?: "banner" | "box" | "rail" | "strip";
  /** <tg-ad format="strip" play>: shown above the board during a game, on phones at least this tall (default 656). */
  play?: number | string;
  beside?: string;
  side?: "left" | "right";
  /** <tg-icon>: an icon name from thorsteingames.com/tg-icons/index.json. */
  name?: string;
  /** <tg-icon>: what the icon means, for screen readers (otherwise hidden from them). */
  label?: string;
  /** <tg-avatar>: the player's avatar from the room. */
  value?: string;
  /** <tg-avatar>: "" for a button that changes it (fires "tg:avatar"). */
  editable?: string;
  /** <tg-invite>: the room to invite to, its link and how many are in it. */
  code?: string;
  url?: string;
  players?: number;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "tg-bar": TgElement;
      "tg-footer": TgElement;
      "tg-more-games": TgElement;
      "tg-ad": TgElement;
      "tg-icon": TgElement;
      "tg-avatar": TgElement;
      "tg-invite": TgElement;
    }
  }
}

"use client";

import { useEffect, useRef } from "react";

type PlayerAvatarProps = {
  /** The player's `avatar` from the room ("" for none). */
  value: string;
  name: string;
  /** Your own: a button that changes it. Called with the new one. */
  onChange?: (avatar: string) => void;
};

/**
 * A player's avatar, drawn by tg-bar.js. A signed-in player's opens a card with
 * their stats and "Add friend".
 */
export default function PlayerAvatar({ value, name, onChange }: PlayerAvatarProps) {
  const ref = useRef<HTMLElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // React 18 can't listen to custom events with a prop.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const listener = (event: Event) =>
      onChangeRef.current?.((event as CustomEvent<{ avatar: string }>).detail.avatar);
    element.addEventListener("tg:avatar", listener);
    return () => element.removeEventListener("tg:avatar", listener);
  }, []);

  return <tg-avatar ref={ref} class="player-avatar" value={value} name={name} editable={onChange ? "" : undefined} />;
}

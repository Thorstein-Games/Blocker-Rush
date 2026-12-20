"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type { PieceId } from "@blocker-rush/shared";
import { measureBoard } from "../dragGeometry";
import { PIECE_COLORS } from "../pieceColors";
import type { Motion } from "../usePieceDrag";
import { createScene, type Layout, type PlayfieldState, type Slot } from "./scene";

function measure(root: HTMLElement, board: HTMLElement, cols: number): Layout {
  const slots = new Map<PieceId, Slot>();
  root.querySelectorAll<HTMLElement>("[data-piece-id]").forEach((button) => {
    const grid = button.querySelector<HTMLElement>(".piece-grid")!;
    const bounds = grid.getBoundingClientRect();
    const cell = grid.firstElementChild!.getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    slots.set(button.dataset.pieceId as PieceId, {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
      cell,
      step: cell + gap,
    });
  });
  return { grid: measureBoard(board, cols), slots };
}

function mount(
  canvas: HTMLCanvasElement,
  motion: Motion,
  ready: (active: boolean) => void,
) {
  const root = canvas.closest<HTMLElement>(".game-center")!;
  const board = root.querySelector<HTMLElement>(".board")!;
  const forced = matchMedia("(forced-colors: active)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let scene: ReturnType<typeof createScene> | undefined;
  let state: PlayfieldState;
  let layout: Layout | undefined;
  let frame = 0;
  let active = false;
  const display = (show: boolean) => {
    if (active === show) return;
    active = show;
    if (show) root.dataset.renderer = "three";
    else delete root.dataset.renderer;
    ready(show);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    scene?.dispose();
    scene = undefined;
    display(false);
  };
  const draw = (time: number) => {
    frame = 0;
    if (!scene || !state || document.hidden) return;
    try {
      layout ??= measure(root, board, state.board.size.cols);
      const again = scene.paint(state, layout, motion.read(), time, reduced.matches);
      display(true);
      if (again) request();
    } catch (error) {
      console.warn("Blocker Rush is using the DOM board.", error);
      stop();
    }
  };
  function request() {
    if (!frame && scene && !document.hidden) frame = requestAnimationFrame(draw);
  }
  const invalidate = () => {
    layout = undefined;
    request();
  };
  const resize = () => {
    scene?.resize();
    invalidate();
  };
  const theme = () => {
    scene?.theme(getComputedStyle(board));
    request();
  };
  const reset = () => {
    stop();
    if (forced.matches) return;
    try {
      const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
      if (!context || context.isContextLost()) return;
      scene = createScene(canvas, context);
      theme();
      resize();
    } catch (error) {
      console.warn("Blocker Rush is using the DOM board.", error);
      stop();
    }
  };
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      stop();
    },
    options,
  );
  canvas.addEventListener("webglcontextrestored", reset, options);
  window.addEventListener("scroll", invalidate, { ...options, capture: true });
  window.addEventListener("resize", resize, options);
  window.visualViewport?.addEventListener("resize", resize, options);
  document.addEventListener("visibilitychange", invalidate, options);
  reduced.addEventListener("change", request, options);
  forced.addEventListener("change", reset, options);
  dark.addEventListener("change", theme, options);
  const observer = new ResizeObserver(invalidate);
  observer.observe(root);
  observer.observe(board);
  root
    .querySelectorAll(".piece-slot, .pieces-grid, .board-area")
    .forEach((element) => observer.observe(element));
  const themeObserver = new MutationObserver(theme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const unsubscribe = motion.subscribe(request);
  reset();
  return {
    update(next: PlayfieldState) {
      // Clocks and opponent updates can render the React tree every second.
      // Let the resize observer handle layout changes when nothing moved.
      if (
        state &&
        state.board === next.board &&
        state.pieceStates === next.pieceStates &&
        !state.outline &&
        !next.outline
      )
        return;
      state = next;
      invalidate();
    },
    dispose() {
      listeners.abort();
      unsubscribe();
      observer.disconnect();
      themeObserver.disconnect();
      stop();
    },
  };
}

// The existing DOM grid stays operable during initialization, in forced
// colors, and on devices where a WebGL2 context cannot be acquired.
function FallbackDrag({ motion }: { motion: Motion }) {
  const drag = useSyncExternalStore(motion.subscribe, motion.read, () => null);
  if (!drag) return null;
  const { metrics, transform, center, origin, pieceId } = drag;
  const style = {
    "--block-color": PIECE_COLORS[pieceId],
    width: metrics.cell,
    height: metrics.cell,
    position: "absolute",
  } as CSSProperties;
  return (
    <div className="drag-preview-layer" aria-hidden="true">
      {transform.cells.map((cell, index) => {
        const left = metrics.rect.left + (origin.x + cell.x) * metrics.step;
        const top = metrics.rect.top + (origin.y + cell.y) * metrics.step;
        return (
          left >= metrics.rect.left &&
          left < metrics.rect.right &&
          top >= metrics.rect.top &&
          top < metrics.rect.bottom && (
            <div
              key={index}
              className="block-cell"
              style={{
                ...style,
                left,
                top,
                opacity: 0.7,
                outline: drag.valid ? "2px solid var(--text)" : "2px dashed red",
              }}
            />
          )
        );
      })}
      {transform.cells.map((cell, index) => (
        <div
          key={index}
          className="block-cell"
          style={{
            ...style,
            opacity: 0.86,
            left:
              center.x + (cell.x - transform.width / 2) * metrics.step + metrics.gap / 2,
            top:
              center.y + (cell.y - transform.height / 2) * metrics.step + metrics.gap / 2,
          }}
        />
      ))}
    </div>
  );
}

export default function Playfield({
  state,
  motion,
}: {
  state: PlayfieldState;
  motion: Motion;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<ReturnType<typeof mount>>();
  const [active, setActive] = useState(false);
  useEffect(() => {
    const instance = mount(canvas.current!, motion, setActive);
    surface.current = instance;
    return () => instance.dispose();
  }, [motion]);
  useEffect(() => {
    surface.current?.update(state);
  }, [state]);
  return (
    <>
      <canvas className="playfield" ref={canvas} aria-hidden="true" />
      {!active && <FallbackDrag motion={motion} />}
    </>
  );
}

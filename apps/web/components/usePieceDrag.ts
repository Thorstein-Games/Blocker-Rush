import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  removePiece,
  type BoardState,
  type PieceId,
  type PieceTransform,
  type Vec2,
} from "@blocker-rush/shared";
import { DRAG_THRESHOLD, HOLD_MS } from "./dragConfig";
import { measureBoard, projectDrag, type BoardMetrics } from "./dragGeometry";
import {
  getPieceVisualCenterLocal,
  getPieceVisualCenterPx,
  getTransformFor,
  isPointerOutsideBoard,
} from "./pieceGeometry";
import type { PieceState } from "./gameTypes";
import { useTouchScrollLock } from "./useTouchScrollLock";

export type DragFrame = ReturnType<typeof projectDrag> & {
  pieceId: PieceId;
  transform: PieceTransform;
  orientation: PieceState;
  metrics: BoardMetrics;
};

// Only the renderer subscribes to pointer motion. The fallback subscribes
// instead if WebGL is unavailable.
function createMotion() {
  let frame: DragFrame | null = null;
  const listeners = new Set<() => void>();
  return {
    read: () => frame,
    publish(next: DragFrame | null) {
      frame = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
export type Motion = ReturnType<typeof createMotion>;

type Session = {
  cancel: () => void;
  turn: (change: (state: PieceState) => PieceState) => void;
};

type DragOptions = {
  boardRef: RefObject<HTMLDivElement | null>;
  readOnly: boolean;
  onDrop: (frame: DragFrame, board: BoardState, remove: boolean) => void;
  onRotate: (id: PieceId) => void;
  onLift: () => void;
};

export function usePieceDrag({
  boardRef,
  readOnly,
  onDrop,
  onRotate,
  onLift,
}: DragOptions) {
  const [motion] = useState(createMotion);
  const [draggingPieceId, setDraggingPieceId] = useState<PieceId | null>(null);
  const session = useRef<Session | null>(null);
  const lock = useTouchScrollLock();
  useEffect(() => {
    if (readOnly) session.current?.cancel();
    return () => session.current?.cancel();
  }, [readOnly]);

  function start(
    event: ReactPointerEvent<HTMLElement>,
    pieceId: PieceId,
    initial: PieceState,
    previous: BoardState,
    wasActive: boolean,
  ) {
    const element = boardRef.current;
    if (!element || readOnly || event.button !== 0 || session.current) return false;
    event.preventDefault();
    const { pointerId, currentTarget: target } = event;
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[role="gridcell"]');
    (cell ?? target).focus({ preventScroll: true });
    target.setPointerCapture(pointerId);
    const touch = event.pointerType === "touch";
    if (touch) lock(true);
    let metrics = measureBoard(element, previous.size.cols);
    const start = { x: event.clientX, y: event.clientY };
    let pointer = start;
    let orientation = initial;
    let transform = getTransformFor(pieceId, initial.rotation, initial.flipped);
    const placed = previous.placements[pieceId];
    const board = placed ? removePiece(previous, pieceId) : previous;
    const half = getPieceVisualCenterPx(
      getPieceVisualCenterLocal(transform.cells),
      metrics,
    );
    const slot = target.getBoundingClientRect();
    const center = placed
      ? {
          x: metrics.rect.left + placed.origin.x * metrics.step + half.x,
          y: metrics.rect.top + placed.origin.y * metrics.step + half.y,
        }
      : { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 };
    const grab = { start, center, touch };
    let lifted = false;
    let moved = false;
    const project = (): DragFrame => ({
      ...projectDrag(grab, pointer, metrics, transform, board, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
      pieceId,
      metrics,
      transform,
      orientation,
    });
    const remeasure = () => {
      metrics = measureBoard(element, previous.size.cols);
      if (lifted) motion.publish(project());
    };
    const lift = () => {
      if (lifted) return;
      lifted = true;
      // The tray can start below the fold. Bring the whole board into the
      // locked viewport before mapping touch movement on a short screen.
      if (
        touch &&
        (metrics.rect.top < 0 || metrics.rect.bottom > window.innerHeight - 24)
      ) {
        element.scrollIntoView({ block: "center", behavior: "instant" });
        metrics = measureBoard(element, previous.size.cols);
      }
      onLift();
      setDraggingPieceId(pieceId);
      motion.publish(project());
    };
    const timeout = window.setTimeout(lift, HOLD_MS);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      pointer = { x: e.clientX, y: e.clientY };
      moved ||= Math.hypot(pointer.x - start.x, pointer.y - start.y) > DRAG_THRESHOLD;
      if (lifted) motion.publish(project());
      else if (moved) lift();
    };
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const observer = new ResizeObserver(remeasure);
    observer.observe(element);
    const cancel = () => {
      if (listeners.signal.aborted) return;
      listeners.abort();
      observer.disconnect();
      window.clearTimeout(timeout);
      session.current = null;
      if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId);
      if (touch) lock(false);
      motion.publish(null);
      setDraggingPieceId(null);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      // A fast flick can release between frames, before the preview was painted.
      move(e);
      if (!lifted) {
        if (!placed && wasActive) onRotate(pieceId);
      } else if (moved) {
        metrics = measureBoard(element, previous.size.cols);
        const frame = project();
        const remove =
          !!placed &&
          !frame.intersects &&
          isPointerOutsideBoard(pointer.x, pointer.y, metrics.rect);
        onDrop(frame, board, remove);
      }
      cancel();
    };
    session.current = {
      cancel,
      turn(change) {
        lift();
        orientation = change(orientation);
        transform = getTransformFor(pieceId, orientation.rotation, orientation.flipped);
        motion.publish(project());
      },
    };
    const interrupt = (e: PointerEvent) => {
      if (e.pointerId === pointerId) cancel();
    };
    window.addEventListener("pointermove", move, options);
    window.addEventListener("pointerup", up, options);
    window.addEventListener("pointercancel", interrupt, options);
    target.addEventListener("lostpointercapture", interrupt, options);
    window.addEventListener("blur", cancel, options);
    window.addEventListener("orientationchange", cancel, options);
    window.addEventListener("resize", remeasure, options);
    window.addEventListener("scroll", remeasure, { ...options, capture: true });
    document.addEventListener("visibilitychange", cancel, options);
    return true;
  }

  return { motion, draggingPieceId, session, start };
}

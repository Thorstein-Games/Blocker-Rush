import type { Motion } from "./usePieceDrag";
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type {
  BoardState,
  Coordinate,
  Difficulty,
  PieceId,
  PieceTransform,
  Placement,
  Vec2,
} from "@blocker-rush/shared";

export type PieceState = { rotation: number; flipped: boolean };

export type DragGhost = {
  origin: Vec2;
  valid: boolean;
};

export type PieceColors = Record<PieceId, string>;

// --- GameContext (see GameContext.tsx) ---

export type PuzzleSpec = {
  id: string;
  blockers: Coordinate[];
  difficulty: Difficulty | null;
};

export type GameContextValue = {
  puzzleId: string;
  puzzleDifficulty: Difficulty | null;
  solved: boolean;
  readOnly: boolean;
  moveCount: number;
  startedAt: number | null;
  board: BoardState;
  blockers: Coordinate[];
  pieceStates: Record<PieceId, PieceState>;
  activePieceId: PieceId | null;
  motion: Motion;
  draggingPieceId: PieceId | null;
  applyPuzzle: (puzzle: PuzzleSpec) => void;
  setActivePieceId: (pieceId: PieceId | null) => void;
  setPieceState: (pieceId: PieceId, next: PieceState) => void;
  getTransformFor: (
    pieceId: PieceId,
    rotation: number,
    flipped: boolean,
  ) => PieceTransform;
  onBoardPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onBoardClick: (
    event: ReactMouseEvent<HTMLDivElement>,
    hint?: Placement | null,
  ) => void;
  onBoardDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onPiecePointerDown: (
    event: ReactPointerEvent<HTMLElement>,
    pieceId: PieceId,
  ) => void;
  rotatePiece: (pieceId: PieceId) => void;
  flipPiece: (pieceId: PieceId) => void;
  clearBoard: () => void;
  undo: () => void;
  canUndo: boolean;
  feedback: { text: string; error: boolean; sequence: number } | null;
  selectPiece: (pieceId: PieceId) => void;
  activateCell: (
    cellIndex: number,
    remove?: boolean,
    hint?: Placement | null,
  ) => void;
  takeBack: (pieceId: PieceId) => void;
  restoreState: (snapshot: {
    placements: Placement[];
    pieceStates: Record<PieceId, PieceState>;
    blockers?: Coordinate[];
    startedAt?: number | null;
    preserveHistory?: boolean;
  }) => BoardState;
  boardRef: RefObject<HTMLDivElement | null>;
};

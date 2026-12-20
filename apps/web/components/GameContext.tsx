"use client";

import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BoardState,
  Coordinate,
  Difficulty,
  Placement,
  PieceId,
} from "@blocker-rush/shared";
import {
  PIECES,
  PIECE_TRANSFORMS,
  canPlace,
  createBoard,
  placePiece,
  removePiece,
  withBlockers,
  isSolved,
} from "@blocker-rush/shared";
import type { GameContextValue, PieceState, PuzzleSpec } from "./gameTypes";
import { measureBoard } from "./dragGeometry";
import {
  findOrientationForTransform,
  getCellIndexFromTarget,
  getTransformFor,
  initPieceStates,
  pieceName,
  placementCovering,
  placementError,
} from "./pieceGeometry";
import { usePieceDrag } from "./usePieceDrag";

// Re-exported for existing importers (e.g. MultiplayerBoardPanel).
export { findOrientationForTransform };

const GameContext = createContext<GameContextValue | null>(null);

type GameProviderProps = {
  children: ReactNode;
  lockOnSolve?: boolean;
  disabled?: boolean;
};

export function GameProvider({
  children,
  lockOnSolve = false,
  disabled = false,
}: GameProviderProps) {
  const [board, setBoard] = useState<BoardState>(() => createBoard());
  const [pieceStates, setPieceStates] =
    useState<Record<PieceId, PieceState>>(initPieceStates());
  const [puzzleId, setPuzzleId] = useState<string>("");
  const [blockers, setBlockers] = useState<Coordinate[]>([]);
  const [puzzleDifficulty, setPuzzleDifficulty] = useState<Difficulty | null>(
    null,
  );
  const [feedback, setFeedback] = useState<GameContextValue["feedback"]>(null);
  const [history, setHistory] = useState<BoardState[]>([]);
  const [activePieceId, setActivePieceId] = useState<PieceId | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const boardStateRef = useRef(board);
  const pieceStatesRef = useRef(pieceStates);
  const lastTapRef = useRef<{ time: number; cellIndex: number } | null>(null);
  const solved = useMemo(() => isSolved(board), [board]);
  const readOnly = disabled || (lockOnSolve && solved);
  const {
    motion,
    draggingPieceId,
    session: interactionRef,
    start,
  } = usePieceDrag({
    boardRef,
    readOnly,
    onLift: () => {
      lastTapRef.current = null;
    },
    onRotate: (id) => rotatePiece(id),
    onDrop: (frame, workingBoard, remove) => {
      const { pieceId, transform, origin, orientation } = frame;
      const previous = boardStateRef.current;
      if (remove) {
        commitRemoval(pieceId, previous);
      } else if (frame.valid) {
        const existing = previous.placements[pieceId];
        if (
          existing?.transformId === transform.id &&
          existing.origin.x === origin.x &&
          existing.origin.y === origin.y
        )
          return;
        setPieceState(pieceId, orientation);
        commitPlacement(
          previous,
          placePiece(workingBoard, pieceId, transform, origin),
          pieceId,
        );
      } else {
        announce(placementError(workingBoard, transform, origin), true);
      }
    },
  });

  useEffect(() => {
    boardStateRef.current = board;
  }, [board]);

  useEffect(() => {
    pieceStatesRef.current = pieceStates;
  }, [pieceStates]);

  useEffect(() => {
    if (!draggingPieceId) return;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.classList.add("piece-in-hand");
    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    return () => {
      document.body.classList.remove("piece-in-hand");
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
    };
  }, [draggingPieceId]);

  const announce = (text: string, error = false) => {
    setFeedback((previous) => ({
      text,
      error,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  };

  const selectPiece = (pieceId: PieceId) => {
    if (readOnly || interactionRef.current) return;
    setActivePieceId(pieceId);
    announce(
      `${pieceName(pieceId)} selected. Arrows choose a square; Enter places. D / S rotates; F flips.`,
    );
  };

  const applyPuzzle = (puzzle: PuzzleSpec) => {
    interactionRef.current?.cancel();
    setFeedback(null);
    setPuzzleId(puzzle.id);
    setBlockers(puzzle.blockers);
    setPuzzleDifficulty(puzzle.difficulty);
    const nextBoard = withBlockers(puzzle.blockers);
    boardStateRef.current = nextBoard;
    setBoard(nextBoard);
    setPieceStates(initPieceStates());
    setHistory([]);
    setActivePieceId(null);
    setStartedAt(Date.now());
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        readOnly ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        !(target instanceof HTMLElement) ||
        target.isContentEditable ||
        target.closest(
          'input, textarea, select, [contenteditable], dialog, [role="dialog"]',
        ) ||
        document.querySelector('dialog[open], [aria-modal="true"]')
      )
        return;
      const surface = boardRef.current?.closest(
        ".game-center, .multiplayer-main-board",
      );
      if (!surface?.contains(target) && !interactionRef.current) return;
      const key = event.key.toLowerCase();
      if (key === "escape") {
        interactionRef.current?.cancel();
        setActivePieceId(null);
        announce("Selection cancelled. Choose a piece from the tray.");
        return;
      }
      if (
        !activePieceId ||
        (!motion.read() && boardStateRef.current.placements[activePieceId])
      )
        return;
      if (key === "d" || key === "s" || key === "f") {
        event.preventDefault();
        if (key === "f") flipPiece(activePieceId);
        else rotatePieceBy(activePieceId, key === "d" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  const orient = (
    pieceId: PieceId,
    change: (state: PieceState) => PieceState,
    verb: string,
  ) => {
    if (readOnly) return;
    if (motion.read()?.pieceId === pieceId) {
      interactionRef.current?.turn(change);
    } else {
      if (boardStateRef.current.placements[pieceId]) return;
      setPieceStates((prev) => ({ ...prev, [pieceId]: change(prev[pieceId]) }));
    }
    announce(`${pieceName(pieceId)} ${verb}.`);
  };

  const rotatePieceBy = (pieceId: PieceId, delta: number) =>
    orient(
      pieceId,
      (state) => ({ ...state, rotation: (state.rotation + delta + 4) % 4 }),
      "rotated",
    );

  const rotatePiece = (pieceId: PieceId) => rotatePieceBy(pieceId, -1);

  const flipPiece = (pieceId: PieceId) =>
    orient(
      pieceId,
      (state) => ({ ...state, flipped: !state.flipped }),
      "flipped",
    );

  const clearBoard = () => {
    if (readOnly || interactionRef.current) return;
    const currentBoard = boardStateRef.current;
    const hasPlacedPieces = PIECES.some((piece) =>
      Boolean(currentBoard.placements[piece.id]),
    );
    if (!hasPlacedPieces) return;
    announce("Board emptied. Undo restores your pieces.");
    setActivePieceId(null);
    const nextBoard = withBlockers(blockers);
    setHistory((prev) => [...prev, currentBoard]);
    boardStateRef.current = nextBoard;
    setBoard(nextBoard);
  };

  const undo = () => {
    if (readOnly || interactionRef.current) return;
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    boardStateRef.current = previous;
    setBoard(previous);
    setPieceStates((current) => {
      const next = { ...current };
      for (const placement of Object.values(previous.placements)) {
        if (placement)
          next[placement.pieceId] = findOrientationForTransform(
            placement.pieceId,
            placement.transformId,
          );
      }
      return next;
    });
    setActivePieceId(null);
    announce("Last move undone.");
  };

  const setPieceState = (pieceId: PieceId, next: PieceState) => {
    setPieceStates((prev) => ({
      ...prev,
      [pieceId]: next,
    }));
  };

  const commitRemoval = (pieceId: PieceId, previousBoard: BoardState) => {
    const nextBoard = removePiece(previousBoard, pieceId);
    setHistory((prev) => [...prev, previousBoard]);
    boardStateRef.current = nextBoard;
    setBoard(nextBoard);
    announce(`${pieceName(pieceId)} removed. Undo restores it.`);
  };

  const startInteraction = (
    event: ReactPointerEvent<HTMLElement>,
    pieceId: PieceId,
  ) => {
    if (
      !start(
        event,
        pieceId,
        pieceStatesRef.current[pieceId],
        boardStateRef.current,
        activePieceId === pieceId,
      )
    )
      return;
    setActivePieceId(pieceId);
    announce(`${pieceName(pieceId)} selected.`);
  };

  const handleBoardPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (readOnly || interactionRef.current) return;
    const cellIndex = getCellIndexFromTarget(event.target);
    if (cellIndex === null) return;
    const currentBoard = boardStateRef.current;
    const cell = currentBoard.cells[cellIndex];
    if (!cell || cell === "blocker") return;
    const placement = currentBoard.placements[cell as PieceId];
    if (!placement) return;
    if (event.pointerType === "touch") {
      const now = Date.now();
      const lastTap = lastTapRef.current;
      if (
        lastTap &&
        now - lastTap.time < 320 &&
        lastTap.cellIndex === cellIndex
      ) {
        lastTapRef.current = null;
        commitRemoval(cell as PieceId, currentBoard);
        setActivePieceId(cell as PieceId);
        return;
      }
      lastTapRef.current = { time: now, cellIndex };
    }
    startInteraction(event, cell as PieceId);
  };

  /**
   * Tap, click or Enter on a board square. With a piece selected it goes so
   * that it covers that square (the hint's spot when the square is one the
   * hint outlines); with none selected, a placed piece there is taken back.
   */
  const activateCell = (
    cellIndex: number,
    remove = false,
    hint?: Placement | null,
  ) => {
    if (readOnly || interactionRef.current) return;
    const currentBoard = boardStateRef.current;
    const cell = currentBoard.cells[cellIndex];
    if (remove || (!activePieceId && cell && cell !== "blocker")) {
      if (cell && cell !== "blocker") {
        commitRemoval(cell, currentBoard);
        setActivePieceId(cell);
      } else announce("No piece here to remove.");
      return;
    }
    if (!activePieceId) {
      announce(
        cell === "blocker"
          ? "Blocked square. Choose a piece from the tray."
          : "Choose a piece from the tray first.",
      );
      return;
    }
    if (currentBoard.placements[activePieceId]) return;
    const square = {
      x: cellIndex % currentBoard.size.cols,
      y: Math.floor(cellIndex / currentBoard.size.cols),
    };
    const state = pieceStatesRef.current[activePieceId];
    const transform = getTransformFor(
      activePieceId,
      state.rotation,
      state.flipped,
    );
    const hinted =
      hint &&
      hint.pieceId === activePieceId &&
      hint.transformId === transform.id &&
      transform.cells.some(
        (part) =>
          hint.origin.x + part.x === square.x &&
          hint.origin.y + part.y === square.y,
      ) &&
      canPlace(currentBoard, transform, hint.origin)
        ? hint.origin
        : null;
    const covering = hinted
      ? { origin: hinted, valid: true }
      : placementCovering(currentBoard, transform, square);
    if (!covering.valid) {
      announce(placementError(currentBoard, transform, covering.origin), true);
      return;
    }
    const nextBoard = placePiece(
      currentBoard,
      activePieceId,
      transform,
      covering.origin,
    );
    commitPlacement(currentBoard, nextBoard, activePieceId);
  };

  const commitPlacement = (
    previous: BoardState,
    nextBoard: BoardState,
    pieceId: PieceId,
  ) => {
    setHistory((prev) => [...prev, previous]);
    boardStateRef.current = nextBoard;
    setBoard(nextBoard);
    setActivePieceId(null);
    announce(
      `${pieceName(pieceId)} placed. ${Object.values(nextBoard.placements).filter(Boolean).length} of 9 pieces placed.`,
    );
  };

  /** Takes a placed piece back to the tray (the tray's placed slots). */
  const takeBack = (pieceId: PieceId) => {
    if (readOnly || interactionRef.current) return;
    const currentBoard = boardStateRef.current;
    if (!currentBoard.placements[pieceId]) return;
    commitRemoval(pieceId, currentBoard);
    setActivePieceId(pieceId);
  };

  const handleBoardClick = (
    event: ReactMouseEvent<HTMLDivElement>,
    hint?: Placement | null,
  ) => {
    const cellIndex = getCellIndexFromTarget(event.target);
    if (cellIndex === null) return;
    const cell = boardStateRef.current.cells[cellIndex];
    // Taps on placed pieces are handled by the pointer-down drag code.
    if (!cell || cell === "blocker") activateCell(cellIndex, false, hint);
  };

  const handleBoardDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (readOnly) return;
    // Pointer capture can retarget a double-click to the board itself.
    const metrics =
      boardRef.current &&
      measureBoard(boardRef.current, boardStateRef.current.size.cols);
    const cellIndex =
      getCellIndexFromTarget(event.target) ??
      (metrics
        ? Math.floor((event.clientY - metrics.rect.top) / metrics.step) *
            boardStateRef.current.size.cols +
          Math.floor((event.clientX - metrics.rect.left) / metrics.step)
        : null);
    if (cellIndex === null) return;
    const currentBoard = boardStateRef.current;
    const cell = currentBoard.cells[cellIndex];
    if (!cell || cell === "blocker") return;
    commitRemoval(cell as PieceId, currentBoard);
    setActivePieceId(cell as PieceId);
  };

  const handlePiecePointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    pieceId: PieceId,
  ) => {
    if (readOnly) return;
    startInteraction(event, pieceId);
  };

  const moveCount = useMemo(() => history.length, [history.length]);

  const restoreState = (snapshot: {
    placements: Placement[];
    pieceStates: Record<PieceId, PieceState>;
    blockers?: Coordinate[];
    startedAt?: number | null;
    preserveHistory?: boolean;
  }) => {
    interactionRef.current?.cancel();
    const baseBlockers = snapshot.blockers ?? blockers;
    let nextBoard = withBlockers(baseBlockers);
    for (const placement of snapshot.placements) {
      const transforms = PIECE_TRANSFORMS[placement.pieceId];
      const transform =
        transforms?.find((item) => item.id === placement.transformId) ?? null;
      if (!transform) continue;
      if (!canPlace(nextBoard, transform, placement.origin)) continue;
      nextBoard = placePiece(
        nextBoard,
        placement.pieceId,
        transform,
        placement.origin,
      );
    }
    boardStateRef.current = nextBoard;
    setBoard(nextBoard);
    setPieceStates(snapshot.pieceStates);
    setHistory((past) => {
      if (!snapshot.preserveHistory) return [];
      // A rejected action rolls back to the last acknowledged position.
      for (let i = past.length - 1; i >= 0; i--) {
        if (past[i]!.cells.every((cell, j) => cell === nextBoard.cells[j])) {
          return past.slice(0, i);
        }
      }
      return [];
    });
    setActivePieceId(null);
    if (snapshot.startedAt !== undefined) {
      setStartedAt(snapshot.startedAt);
    }
    return nextBoard;
  };

  const value: GameContextValue = {
    puzzleId,
    puzzleDifficulty,
    solved,
    readOnly,
    moveCount,
    startedAt,
    board,
    blockers,
    pieceStates,
    activePieceId,
    motion,
    draggingPieceId,
    applyPuzzle,
    setActivePieceId,
    setPieceState,
    getTransformFor,
    onBoardPointerDown: handleBoardPointerDown,
    onBoardClick: handleBoardClick,
    onBoardDoubleClick: handleBoardDoubleClick,
    onPiecePointerDown: handlePiecePointerDown,
    rotatePiece,
    flipPiece,
    clearBoard,
    undo,
    canUndo: history.length > 0 && !readOnly && !draggingPieceId,
    feedback,
    selectPiece,
    activateCell,
    takeBack,
    restoreState,
    boardRef,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error("useGame must be used within GameProvider");
  }
  return context;
}

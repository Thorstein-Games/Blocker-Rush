"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { PROGRESS_SYNCED_EVENT } from "../lib/cloudSync";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Placement } from "@blocker-rush/shared";
import {
  getDateKey,
  getDailyPuzzle,
  PIECES,
} from "@blocker-rush/shared";
import GameBoard from "./GameBoard";
import PiecesTray from "./PiecesTray";
import { GameProvider, useGame } from "./GameContext";
import GameHeader from "./GameHeader";
import ThemeSelect from "./ThemeSelect";
import { track } from "../lib/analytics";
import { BASE_PATH } from "../lib/basePath";
import {
  type DailyStats,
  parseDateKey,
  reconcileStats,
  recordDailySolve,
} from "./dailyStats";
import {
  advanceElapsed,
  dailyShareText,
  describeSolve,
  formatDuration,
} from "./dailyTimer";
import { type SolveHistory, archiveDayStatus, recordSolve } from "./archiveDays";
import { useHint, type HintNotice } from "./useHint";
import DailyStatsPanel from "./DailyStatsPanel";
import {
  type DailyProgress,
  clearDailyProgress,
  progressKeyFor,
  readDailyProgress,
  readDailyStats,
  readSolveHistory,
  writeDailyProgress,
  writeDailyStats,
  writeSolveHistory,
} from "./dailyStorage";

const shortDate = (date: Date) =>
  date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Plays the daily puzzle for `date`. Today's puzzle (`archive` false) keeps
 * the streak; an archive puzzle has its own saved progress and timer but
 * never touches the streak.
 */
function DailyGameLayout({ date, archive }: { date: Date; archive: boolean }) {
  const {
    solved,
    puzzleId,
    applyPuzzle,
    board,
    pieceStates,
    moveCount,
    startedAt,
    restoreState,
  } = useGame();
  const router = useRouter();
  const dateKey = getDateKey(date);
  const dailyPuzzle = useMemo(() => getDailyPuzzle(date), [dateKey]);
  const progressKey = progressKeyFor(dateKey, archive);
  // Streaks are always as of today, even on an archive day's page.
  const [stats, setStats] = useState<DailyStats>(() =>
    reconcileStats(readDailyStats(), archive ? getDateKey(new Date()) : dateKey),
  );
  const [history, setHistory] = useState<SolveHistory>(readSolveHistory);
  const [hasRecorded, setHasRecorded] = useState(false);
  const [progress, setProgress] = useState<DailyProgress | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  // GameContext counts moves since the board was last loaded; add the moves
  // from earlier visits so a reload doesn't reset the count.
  const [earlierMoves, setEarlierMoves] = useState(0);
  const [elapsedMs, setElapsedMs] = useState<number | null>(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const { hintMessage, hintPlacement, requestHint, clearHint } = useHint();
  const hasRestoredRef = useRef<string | null>(null);
  const totalMoves = earlierMoves + moveCount;

  useEffect(() => {
    if (dailyPuzzle.id === puzzleId) return;
    applyPuzzle({
      id: dailyPuzzle.id,
      blockers: dailyPuzzle.blockers,
      difficulty: dailyPuzzle.difficulty,
    });
  }, [dailyPuzzle, puzzleId, applyPuzzle]);

  useEffect(() => {
    const saved = readDailyProgress(progressKey, dateKey, dailyPuzzle.id);
    setProgress(saved);
    hasRestoredRef.current = null;
    setEarlierMoves(0);
    setElapsedMs(0);
    setHintsUsed(0);
    if (!saved) {
      clearDailyProgress(progressKey);
    }
  }, [progressKey, dateKey, dailyPuzzle.id]);

  useEffect(() => {
    if (!progress) return;
    if (puzzleId !== dailyPuzzle.id) return;
    if (hasRestoredRef.current === dateKey) return;
    restoreState({
      placements: progress.placements,
      pieceStates: progress.pieceStates,
      blockers: dailyPuzzle.blockers,
      startedAt: progress.startedAt,
    });
    setEarlierMoves(progress.moveCount);
    setHintsUsed(progress.hintsUsed);
    const wasSolved = progress.placements.length === PIECES.length;
    setElapsedMs(progress.elapsedMs ?? (wasSolved ? null : 0));
    hasRestoredRef.current = dateKey;
  }, [progress, puzzleId, dailyPuzzle, dateKey, restoreState]);

  // Solve timer: runs from the first move until solved, only while visible.
  const timerRunning =
    puzzleId === dailyPuzzle.id && !solved && totalMoves > 0;
  useEffect(() => {
    if (!timerRunning) return;
    let lastTickAt = Date.now();
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === "visible") {
        const since = lastTickAt;
        setElapsedMs((prev) => advanceElapsed(prev ?? 0, since, now));
      }
      lastTickAt = now;
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") lastTickAt = Date.now();
    };
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      // Count the partial second up to the solving move.
      tick();
    };
  }, [timerRunning]);

  // Another device's progress arrived (cloud saves, lib/cloudSync.ts):
  // show its streak and solves.
  useEffect(() => {
    const onSynced = () => {
      setStats(reconcileStats(readDailyStats(), archive ? getDateKey(new Date()) : dateKey));
      setHistory(readSolveHistory());
    };
    window.addEventListener(PROGRESS_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(PROGRESS_SYNCED_EVENT, onSynced);
  }, [archive, dateKey]);

  useEffect(() => {
    if (archive) return;
    setStats((prev) => {
      const next = reconcileStats(prev, dateKey);
      writeDailyStats(next);
      return next;
    });
    setHasRecorded(false);
  }, [archive, dateKey]);

  useEffect(() => {
    if (archive || !solved || hasRecorded) return;
    setStats((prev) => {
      const next = recordDailySolve(prev, dateKey);
      if (!next) return reconcileStats(prev, dateKey);
      writeDailyStats(next);
      track("Daily Solved", {
        difficulty: dailyPuzzle.difficulty,
        streak: next.streak,
      });
      return next;
    });
    setHasRecorded(true);
  }, [archive, solved, hasRecorded, dateKey, dailyPuzzle.difficulty]);

  // The archive list's ✓ and times. Re-runs once more after solving, when
  // the timer's final partial second lands.
  useEffect(() => {
    if (!solved || puzzleId !== dailyPuzzle.id) return;
    const record = { moves: totalMoves, elapsedMs, hints: hintsUsed };
    const next = recordSolve(history, dateKey, record);
    if (next === history) return;
    if (archive && !history[dateKey]) {
      track("Archive Solved", { difficulty: dailyPuzzle.difficulty });
    }
    // Merge into a fresh read so a solve saved in another tab isn't dropped.
    writeSolveHistory(recordSolve(readSolveHistory(), dateKey, record));
    setHistory(next);
  }, [
    history,
    solved,
    puzzleId,
    dailyPuzzle.id,
    dailyPuzzle.difficulty,
    dateKey,
    totalMoves,
    elapsedMs,
    hintsUsed,
    archive,
  ]);

  useEffect(() => {
    if (puzzleId !== dailyPuzzle.id) return;
    // Don't overwrite saved progress with the empty board before it's restored.
    if (progress && hasRestoredRef.current !== dateKey) return;
    const placements = PIECES.reduce<Placement[]>((acc, piece) => {
      const placement = board.placements[piece.id];
      if (placement) acc.push(placement);
      return acc;
    }, []);
    writeDailyProgress(progressKey, {
      dateKey,
      puzzleId,
      placements,
      pieceStates,
      startedAt,
      moveCount: totalMoves,
      elapsedMs,
      hintsUsed,
    });
  }, [
    hintsUsed,
    board,
    pieceStates,
    startedAt,
    totalMoves,
    elapsedMs,
    progress,
    progressKey,
    puzzleId,
    dailyPuzzle.id,
    dateKey,
  ]);

  const completed = archive
    ? solved || Boolean(history[dateKey])
    : stats.lastCompletedDateKey === dateKey;
  const statsPanel = (
    <DailyStatsPanel stats={stats} history={history}>
      <div className="stat-card">
        <span className="stat-label">{archive ? shortDate(date) : "Today"}</span>
        <span className="stat-value">
          {completed ? "Completed" : "Not yet solved"}
        </span>
      </div>
    </DailyStatsPanel>
  );

  const handleShare = async () => {
    if (!puzzleId) return;
    track("Share", { mode: archive ? "archive" : "daily" });
    const text = dailyShareText({
      dayLabel: shortDate(date),
      difficulty: dailyPuzzle.difficulty,
      moves: totalMoves,
      elapsedMs,
      hints: hintsUsed,
      streak: archive ? null : stats.streak,
      // That day's page rather than the home page: a friend opening it
      // tomorrow still gets this board (today's date redirects home).
      url: `${window.location.origin}${BASE_PATH}/daily/${dateKey}`,
    });
    try {
      if (navigator.share) {
        await navigator.share({ text });
        setShareStatus(null);
      } else {
        await navigator.clipboard.writeText(text);
        setShareStatus("Copied your result. Paste it anywhere to share.");
      }
    } catch (error) {
      // Closing the share sheet isn't a failure.
      if ((error as Error).name === "AbortError") return;
      setShareStatus("Unable to share right now.");
    }
  };

  const handleHint = () => {
    if (!requestHint()) return;
    setHintsUsed((count) => count + 1);
    track("Hint", { mode: archive ? "archive" : "daily" });
  };

  return (
    <DailyFrame
      label={archive ? "Archive" : "Daily"}
      statsPanel={statsPanel}
      onHint={handleHint}
      hintPlacement={hintPlacement}
      hintNotice={hintMessage}
      onHintDone={clearHint}
      solvedExtra={
        archive ? null : (
          <span className="solved-extra">
            <span className="streak-pill">{stats.streak}-day streak</span>
            <NextPuzzleCountdown />
          </span>
        )
      }
      contextStrip={
        <>
          <time dateTime={dateKey}>{shortDate(date)}</time>
          <span className="context-difficulty">{dailyPuzzle.difficulty}</span>
          {!archive && stats.streak > 0 && <span>{stats.streak}-day streak</span>}
          {elapsedMs !== null && (
            <span className="context-timer" aria-label="Solve time">
              {formatDuration(elapsedMs)}
            </span>
          )}
        </>
      }
    >
      {solved && (
        <>
          <div className="notice" role="status">
            Completed in {describeSolve(totalMoves, elapsedMs, hintsUsed)}.
          </div>
          <div className="settings-actions">
            <button className="button" type="button" onClick={handleShare}>
              Share
            </button>
            {archive && (
              <button
                className="button secondary"
                type="button"
                onClick={() => router.push("/")}
              >
                Today&apos;s Puzzle
              </button>
            )}
            <button
              className="button secondary"
              type="button"
              onClick={() => router.push("/daily")}
            >
              {archive ? "More Past Puzzles" : "Past Puzzles"}
            </button>
          </div>
          {!archive && (
            <p className="finish-more">
              More Blocker Rush: <Link href="/casual">Casual</Link>
              {" · "}
              <Link href="/multiplayer">Multiplayer</Link>
            </p>
          )}
          <tg-more-games game="blocker-rush" class="more-games"></tg-more-games>
          <tg-ad game="blocker-rush" format="box" class="finish-ad"></tg-ad>
        </>
      )}
      {shareStatus && (
        <div className="notice" role="status">
          {shareStatus}
        </div>
      )}
    </DailyFrame>
  );
}

/** "Next puzzle in 7h 12m": time until the local midnight. */
function NextPuzzleCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const minutes = Math.max(1, Math.ceil((midnight.getTime() - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return (
    <span className="next-puzzle">
      Next puzzle in {hours > 0 ? `${hours}h ` : ""}
      {minutes % 60}m
    </span>
  );
}

/** Page chrome shared by the real daily layout and the pre-mount shell. */
function DailyFrame({
  label = "Daily",
  statsPanel,
  contextStrip,
  showBoard = true,
  onHint,
  hintPlacement,
  hintNotice,
  onHintDone,
  solvedExtra,
  children,
}: {
  label?: string;
  onHint?: () => void;
  hintPlacement?: Placement | null;
  hintNotice?: HintNotice | null;
  onHintDone?: () => void;
  solvedExtra?: ReactNode;
  statsPanel?: ReactNode;
  contextStrip?: ReactNode;
  showBoard?: boolean;
  children?: ReactNode;
}) {
  return (
    <main className="page game-page no-scroll-mobile">
      <GameHeader
        mode="daily"
        statsTitle="Daily Challenge"
        statsPanel={statsPanel}
        settingsPanel={
          <div className="settings-stack">
            <ThemeSelect />
            <Link href="/transfer" className="settings-link">
              Move progress to another device
            </Link>
          </div>
        }
      />
      {/* Phones only: tg-bar.js turns it on. */}
      <tg-ad game="blocker-rush" format="strip" play=""></tg-ad>
      <section className="game-layout">
        <div className="game-center puzzle-workspace">
          <div
            className="game-context-strip"
            aria-label="Daily challenge details"
          >
            <strong>{label}</strong>
            {contextStrip}
          </div>
          {showBoard && (
            <>
              <GameBoard
                hintPlacement={hintPlacement}
                hintNotice={hintNotice}
                onHintDone={onHintDone}
                solvedExtra={solvedExtra}
              />
              <PiecesTray onHint={onHint} />
            </>
          )}
          {children}
        </div>
      </section>
    </main>
  );
}

/** An archive date that isn't playable yet: today's lives at "/". */
function ArchiveGate({
  dateKey,
  status,
}: {
  dateKey: string;
  status: "today" | "future";
}) {
  const router = useRouter();
  useEffect(() => {
    if (status === "today") router.replace("/");
  }, [status, router]);
  if (status === "today") return <DailyFrame label="Archive" />;
  return (
    <DailyFrame label="Archive" showBoard={false}>
      <div className="notice" role="status">
        The puzzle for{" "}
        {parseDateKey(dateKey).toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}{" "}
        isn&apos;t out yet. <Link href="/">Play today&apos;s puzzle</Link>
      </div>
    </DailyFrame>
  );
}

/**
 * Today's daily puzzle, or with `archiveDateKey` (a validated YYYY-MM-DD),
 * that day's puzzle from the archive.
 */
export default function DailyGame({
  archiveDateKey,
}: {
  archiveDateKey?: string;
}) {
  // Unknown until mount. This page is prerendered at build time, so the
  // server can't know the visitor's date, and their streak lives in
  // localStorage; rendering either during hydration mismatches the HTML and
  // makes React discard it and re-render the whole page.
  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    if (!today) {
      setToday(new Date());
      return;
    }
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 50);
    const timeout = window.setTimeout(
      () => setToday(new Date()),
      Math.max(0, nextMidnight.getTime() - now.getTime()),
    );
    return () => window.clearTimeout(timeout);
  }, [today]);

  let content: ReactNode;
  if (!today) {
    content = <DailyFrame label={archiveDateKey ? "Archive" : "Daily"} />;
  } else if (!archiveDateKey) {
    content = <DailyGameLayout date={today} archive={false} />;
  } else {
    const status = archiveDayStatus(archiveDateKey, getDateKey(today));
    content =
      status === "past" ? (
        <DailyGameLayout date={parseDateKey(archiveDateKey)} archive />
      ) : (
        <ArchiveGate dateKey={archiveDateKey} status={status} />
      );
  }

  return <GameProvider lockOnSolve>{content}</GameProvider>;
}

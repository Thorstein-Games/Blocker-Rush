"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Colyseus from "colyseus.js";
import { track } from "../../lib/analytics";
import { joinIdentity } from "../../lib/identity";
import type { MatchSettings, ServerMessages } from "@blocker-rush/protocol";
import type { PieceId } from "@blocker-rush/shared";
import {
  getGameServerUrl,
  patchSeatReservationShim,
  sendGame,
  type GameRoom,
} from "./colyseusClient";
import {
  applyActionRejected,
  applyError,
  applyMatchResult,
  applyMatchStart,
  applyPlayerFinished,
  applyPlayerState,
  applyRoomLeft,
  applyRoundStart,
  applySelfRemoved,
  applyStateSync,
} from "./multiplayerReducers";
import {
  createInitialState,
  type MultiplayerState,
  type TrackedPlayer,
} from "./multiplayerTypes";

export type { MultiplayerState, TrackedPlayer } from "./multiplayerTypes";

const delays = [500, 1000, 2000, 4000, ...Array<number>(15).fill(8000)];

function seatId() {
  const key = "blocker-rush.seat";
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    sessionStorage.setItem(key, id);
  } catch {
    // The current page can still reclaim its seat with storage disabled.
  }
  return id;
}

export function useMultiplayerSocket() {
  const [state, setState] = useState<MultiplayerState>(createInitialState);
  const clientRef = useRef<Colyseus.Client | null>(null);
  const lobbyRoomRef = useRef<GameRoom | null>(null);
  const gameRoomRef = useRef<GameRoom | null>(null);
  const clientSeqRef = useRef(0);
  const generation = useRef(0);
  const cancelRejoin = useCallback(() => { generation.current++; }, []);
  const lobbyRetries = useRef(0);
  const [playerId] = useState(seatId);
  // Bumped by retryLobby to run the lobby connection again.
  const [lobbyAttempt, setLobbyAttempt] = useState(0);

  const nextSeq = useCallback(() => {
    clientSeqRef.current += 1;
    return clientSeqRef.current;
  }, []);

  // --- Lobby connection: room browsing + roomCode -> roomId resolution ---

  useEffect(() => {
    const client = new Colyseus.Client(getGameServerUrl());
    patchSeatReservationShim(client);
    clientRef.current = client;

    return () => {
      cancelRejoin();
      gameRoomRef.current?.leave();
      gameRoomRef.current = null;
      clientRef.current = null;
    };
  }, [cancelRejoin]);

  useEffect(() => {
    const client = clientRef.current!;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    function offline() {
      if (disposed) return;
      lobbyRoomRef.current = null;
      setState((prev) => ({ ...prev, connected: false, lobbyOffline: true }));
      const delay = delays[lobbyRetries.current++];
      if (delay !== undefined) {
        timer = setTimeout(() => setLobbyAttempt((n) => n + 1), delay + Math.random() * 300);
      }
    }

    client
      .joinOrCreate("lobby", {})
      .then((room) => {
        if (disposed) {
          room.leave();
          return;
        }
        lobbyRoomRef.current = room;
        lobbyRetries.current = 0;
        room.onLeave(offline);
        room.onMessage("lobby_joined", () => {});
        setState((prev) => ({
          ...prev,
          connected: true,
          lobbyOffline: false,
          error: undefined,
        }));

        const syncLobbyRooms = () => {
          const rooms = (room.state.rooms ?? []) as Array<{
            roomType: string;
            roomCode: string;
            hostName: string;
            playerCount: number;
            maxPlayers: number;
            isStarted: boolean;
          }>;
          setState((prev) => ({
            ...prev,
            lobbyRooms: rooms
              .filter((r) => r.roomType === "blocker_rush")
              .map((r) => ({
                roomCode: r.roomCode,
                hostName: r.hostName,
                playerCount: r.playerCount,
                maxPlayers: r.maxPlayers,
                status: r.isStarted ? "in_progress" : "lobby",
                visibility: "public",
              })),
          }));
        };

        // colyseus.js@0.16's schema callback API (.onAdd/.onRemove/.listen)
        // isn't attached directly to room.state.* — it's only reachable
        // through getStateCallbacks(room). room.state itself is also only a
        // placeholder until the first full-state patch arrives, so defer
        // wiring to that; onAdd's own `immediate` replay then covers anything
        // already present by that point.
        room.onStateChange.once(() => {
          const $ = Colyseus.getStateCallbacks(room);
          $(room.state!).rooms!.onAdd(syncLobbyRooms);
          $(room.state!).rooms!.onRemove(syncLobbyRooms);
          syncLobbyRooms();
        });
      })
      .catch((error) => {
        if (!disposed && !lobbyRetries.current) console.error("Failed to connect to lobby:", error);
        offline();
      });

    return () => {
      disposed = true;
      lobbyRoomRef.current?.leave();
      lobbyRoomRef.current = null;
      clearTimeout(timer);
    };
  }, [lobbyAttempt]);

  const resolveRoomCode = useCallback((roomCode: string): Promise<string> => {
    const lobby = lobbyRoomRef.current;
    if (!lobby) return Promise.reject(new Error("Not connected to lobby"));

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error("Lobby timed out"));
      }, 8000);
      const handler = (payload: { success: boolean; roomCode?: string; roomId?: string; error?: string }) => {
        if (payload.roomCode !== roomCode.trim().toUpperCase()) return;
        clearTimeout(timer);
        off();
        if (payload.success && payload.roomId) {
          resolve(payload.roomId);
        } else {
          reject(new Error(payload.error ?? "Room not found"));
        }
      };
      const off = lobby.onMessage("room_code_resolved", handler);
      lobby.send("resolve_room_code", { roomType: "blocker_rush", roomCode });
    });
  }, []);

  // --- Game room connection: message handlers, schema sync ---

  const attachGameRoom = useCallback(function attach(room: GameRoom, name: string) {
    const ticket = ++generation.current;
    let removed = false;
    gameRoomRef.current?.removeAllListeners();
    gameRoomRef.current?.leave();
    gameRoomRef.current = room;
    clientSeqRef.current = 0;

    const syncPlayersFromSchema = () => {
      if (!room.state?.players) return;
      setState((prev) => {
        const nextPlayers: Record<string, TrackedPlayer> = {};
        room.state.players.forEach((p: any, sessionId: string) => {
          const previous = prev.players[sessionId];
          nextPlayers[sessionId] = {
            playerId: sessionId,
            name: p.playerName,
            avatar: p.avatar ?? "",
            connected: p.isConnected,
            ready: p.isReady,
            currentRoundIndex: previous?.currentRoundIndex ?? 0,
            splitsMs: previous?.splitsMs ?? [],
            lastAppliedSeq: previous?.lastAppliedSeq ?? 0,
            round: previous?.round,
          };
        });
        return { ...prev, players: nextPlayers };
      });
    };

    const syncRoomMeta = () => {
      if (!room.state?.difficulties) return;
      setState((prev) => ({
        ...prev,
        roomCode: room.state.roomCode,
        reconnectRoomCode: room.state.roomCode,
        roomVisibility: room.state.visibility,
        status: room.state.status,
        hostId: room.state.hostId,
        settings: {
          rounds: room.state.rounds,
          difficulties: Array.from(room.state.difficulties) as MatchSettings["difficulties"],
          advanceMode: "solo",
          lockInMs: room.state.lockInMs,
        },
        selfPlayerId: room.sessionId,
        lastConnectionLostAt: undefined,
        leftRoomCode: undefined,
        error: undefined,
      }));
    };

    // Same getStateCallbacks + deferred-wiring requirement as the lobby
    // connection above — see the comment there. Deliberately NOT
    // `onStateChange.once`: colyseus.js@0.16's signal removes a `once`
    // handler mid-forEach by swapping the last handler into its slot, so the
    // handler registered right after it (syncRoomMeta below) is skipped on
    // the initial full-state dispatch — the room joins but roomCode never
    // reaches React state until some later patch happens to arrive.
    let schemaCallbacksWired = false;
    room.onStateChange(() => {
      if (schemaCallbacksWired) return;
      schemaCallbacksWired = true;
      const $ = Colyseus.getStateCallbacks(room);
      $(room.state!).players!.onAdd((player: any, sessionId: string) => {
        $(player).listen("isConnected", () => syncPlayersFromSchema());
        $(player).listen("isReady", () => syncPlayersFromSchema());
        $(player).listen("playerName", () => syncPlayersFromSchema());
        $(player).listen("avatar", () => syncPlayersFromSchema());
        syncPlayersFromSchema();
      });
      // Rebuilding the full map from `room.state.players.forEach(...)` here
      // (like syncPlayersFromSchema does elsewhere) is unsafe: colyseus.js's
      // MapSchema onRemove callback fires while `.size`/`.forEach()` are
      // still stale for that synchronous tick (`.has(sessionId)` already
      // correctly reports false, but a forEach snapshot re-adds the
      // just-removed player). Apply the removal directly against the
      // previous React state instead of re-deriving it from the collection.
      $(room.state!).players!.onRemove((_player: any, sessionId: string) => {
        setState((prev) => {
          if (!(sessionId in prev.players)) return prev;
          const nextPlayers = { ...prev.players };
          delete nextPlayers[sessionId];
          return { ...prev, players: nextPlayers };
        });
      });
    });
    // `.listen(field, cb)` only fires on *future* mutations — roomCode/status/etc
    // are already set by the time this room resolves, so a per-field listen
    // registered now would miss that initial value. onStateChange fires on
    // every incoming patch (including the first), so it catches the initial
    // snapshot too; re-deriving all of syncRoomMeta's fields each time is cheap.
    room.onStateChange(syncRoomMeta);

    room.onMessage("match_start", (data: ServerMessages["match_start"]) => {
      clientSeqRef.current = 0;
      setState((prev) => applyMatchStart(prev, data));
    });

    room.onMessage("round_start", (data: ServerMessages["round_start"]) => {
      setState((prev) => applyRoundStart(prev, data));
    });

    room.onMessage("player_state", (data: ServerMessages["player_state"]) => {
      if (data.playerId === room.sessionId) {
        // One local move sends remove + place. Its first echo is not the
        // final board and must not rewind the sequence or reset local Undo.
        if (data.lastAppliedSeq < clientSeqRef.current && !data.finishedAt) return;
        clientSeqRef.current = Math.max(clientSeqRef.current, data.lastAppliedSeq);
      }
      setState((prev) => applyPlayerState(prev, data));
    });

    room.onMessage("action_rejected", (data: ServerMessages["action_rejected"]) => {
      setState((prev) => applyActionRejected(prev, data));
      if (typeof data.authoritativeState?.lastAppliedSeq === "number") {
        clientSeqRef.current = data.authoritativeState.lastAppliedSeq;
      }
    });

    room.onMessage("player_finished", (data: ServerMessages["player_finished"]) => {
      setState((prev) => applyPlayerFinished(prev, data));
    });

    room.onMessage("match_result", (data: ServerMessages["match_result"]) => {
      setState((prev) => applyMatchResult(prev, data));
    });

    room.onMessage("state_sync", (data: ServerMessages["state_sync"]) => {
      setState((prev) => applyStateSync(prev, data));
      const self = data.players.find((p) => p.playerId === room.sessionId);
      if (self) {
        clientSeqRef.current = self.lastAppliedSeq;
      }
    });

    room.onMessage("error", (data: ServerMessages["error"]) => {
      setState((prev) => applyError(prev, data));
    });

    room.onMessage("player_removed", (data: ServerMessages["player_removed"]) => {
      if (data.sessionId === room.sessionId) {
        removed = true;
        setState((prev) => applySelfRemoved(prev, data));
      }
    });

    room.onMessage("kicked", () => { removed = true; });
    room.onLeave(async (reason) => {
      if (gameRoomRef.current !== room) return;
      gameRoomRef.current = null;
      const client = clientRef.current;
      if (client && !removed && reason !== 1000 && reason !== 4000) {
        setState((prev) => ({ ...prev, error: "Reconnecting to your game…" }));
        for (const delay of delays) {
          await new Promise((resolve) => setTimeout(resolve, delay + Math.random() * 300));
          if (ticket !== generation.current) return;
          try {
            const identity = await joinIdentity(name);
            if (ticket !== generation.current) return;
            const next = await client.joinById(room.roomId, { playerName: name, playerId, ...identity });
            if (ticket !== generation.current) return void next.leave();
            attach(next, name);
            return;
          } catch {
            // The previous server can still own this id during a deploy.
          }
        }
      }
      if (ticket !== generation.current) return;
      setState((prev) => ({
        ...applyRoomLeft(prev),
        // Do not let the lobby's URL effect undo a kick or restart this loop.
        leftRoomCode: prev.roomCode ?? prev.leftRoomCode,
        error: removed ? "You were removed from the room."
          : reason === 1000 || reason === 4000 ? "The connection closed."
          : "Connection lost. Join again to resume.",
      }));
    });

    // BaseGameRoom protocol messages we don't consume — players/host/status are
    // derived from schema state instead. Registered as no-ops so colyseus.js
    // doesn't log "onMessage() not registered" for each one.
    for (const type of [
      "welcome",
      "player_list",
      "player_joined",
      "player_reconnected",
      "player_disconnected",
      "host_changed",
      "spectator_joined",
      "spectator_left",
      "chat",
      "chat_history",
      "pong",
      "stats_recorded",
    ]) {
      room.onMessage(type, () => {});
    }

    room.send("client_ready");
    if (typeof window !== "undefined") {
      // Expose only chat operations. The shared panel can load before or after the room.
      const events = new EventTarget();
      for (const type of ["chat", "chat_sync", "chat_notice"]) {
        room.onMessage(type, (detail) => events.dispatchEvent(new CustomEvent(type, { detail })));
      }
      const shareChat = () => window.dispatchEvent(new CustomEvent("tg:chat-room", {
        detail: {
          id: room.roomId,
          events,
          sync: () => room.send("chat_sync", {}),
          send: (text: string) => room.send("chat", { text }),
        },
      }));
      window.addEventListener("tg:chat-ready", shareChat);
      room.onLeave(() => {
        window.removeEventListener("tg:chat-ready", shareChat);
        events.dispatchEvent(new Event("leave"));
      });
      shareChat();
    }
  }, [playerId]);

  // --- Actions ---

  /** Connects to the lobby again after it failed (lobbyOffline). */
  const retryLobby = useCallback(() => {
    setState((prev) => ({ ...prev, lobbyOffline: false, error: undefined }));
    setLobbyAttempt((attempt) => attempt + 1);
  }, []);

  const requestLobby = useCallback(() => {
    lobbyRoomRef.current?.send("list_rooms", {});
  }, []);

  const joinPublic = useCallback(
    async (name: string) => {
      const client = clientRef.current;
      if (!client) return;
      try {
        const identity = await joinIdentity(name);
        // Left the page (or the lobby reconnected) meanwhile.
        if (clientRef.current !== client) return;
        const room = await client.joinOrCreate("blocker_rush", { playerName: name, playerId, ...identity });
        if (clientRef.current !== client) return void room.leave();
        attachGameRoom(room, name);
        track("Multiplayer Join Public");
      } catch (error) {
        setState((prev) => ({
          ...prev,
          error: error instanceof Error ? error.message : "Failed to join room",
        }));
      }
    },
    [attachGameRoom, playerId],
  );

  const joinByCode = useCallback(
    async (name: string, roomCode: string) => {
      const client = clientRef.current;
      if (!client || !roomCode.trim()) return;
      try {
        const [roomId, identity] = await Promise.all([resolveRoomCode(roomCode), joinIdentity(name)]);
        if (clientRef.current !== client) return;
        const room = await client.joinById(roomId, { playerName: name, playerId, ...identity });
        if (clientRef.current !== client) return void room.leave();
        attachGameRoom(room, name);
        track("Multiplayer Join Code");
      } catch (error) {
        setState((prev) => ({
          ...prev,
          error: error instanceof Error ? error.message : "Failed to join room",
        }));
      }
    },
    [attachGameRoom, playerId, resolveRoomCode],
  );

  const createPrivate = useCallback(
    async (name: string, settings: MatchSettings) => {
      const client = clientRef.current;
      if (!client) return;
      try {
        const identity = await joinIdentity(name);
        if (clientRef.current !== client) return;
        const room = await client.create("blocker_rush", { playerName: name, playerId, settings, private: true, ...identity });
        if (clientRef.current !== client) return void room.leave();
        attachGameRoom(room, name);
        track("Multiplayer Create Private", { rounds: settings.rounds });
      } catch (error) {
        setState((prev) => ({
          ...prev,
          error: error instanceof Error ? error.message : "Failed to create room",
        }));
      }
    },
    [attachGameRoom, playerId],
  );

  const leaveRoom = useCallback(() => {
    generation.current++;
    clientSeqRef.current = 0;
    gameRoomRef.current?.leave();
    gameRoomRef.current = null;
    setState((prev) => ({
      ...createInitialState(),
      connected: prev.connected,
      lastConnectionLostAt: prev.lastConnectionLostAt,
      reconnectRoomCode: prev.reconnectRoomCode,
      leftRoomCode: prev.roomCode ?? prev.leftRoomCode,
      lobbyRooms: prev.lobbyRooms,
      clockOffsetMs: prev.clockOffsetMs,
      settings: prev.settings,
    }));
  }, []);

  // Server toggles readiness on each `ready` message rather than taking an
  // explicit boolean — callers already always pass the negated current value,
  // so the parameter is accepted (to avoid touching call sites) but unused.
  const setReady = useCallback((_ready: boolean) => {
    gameRoomRef.current?.send("ready");
  }, []);

  const setDisplayName = useCallback((name: string) => {
    gameRoomRef.current?.send("update_player_name", { newName: name });
  }, []);

  const setAvatar = useCallback((avatar: string) => {
    gameRoomRef.current?.send("update_avatar", { avatar });
  }, []);

  const startMatch = useCallback(() => {
    gameRoomRef.current && sendGame(gameRoomRef.current, "start_match", undefined);
  }, []);

  const updateSettings = useCallback((settings: MatchSettings) => {
    gameRoomRef.current && sendGame(gameRoomRef.current, "update_settings", { settings });
  }, []);

  const requestSync = useCallback(() => {
    const room = gameRoomRef.current;
    const matchId = state.match?.matchId;
    if (!room || !matchId) return;
    sendGame(room, "request_sync", { matchId });
  }, [state.match?.matchId]);

  const sendPlace = useCallback(
    (input: { roundIndex: number; pieceId: PieceId; transformId: string; x: number; y: number }) => {
      const room = gameRoomRef.current;
      const matchId = state.match?.matchId;
      if (!room || !matchId) return null;
      const clientSeq = nextSeq();
      sendGame(room, "place_piece", {
        matchId,
        roundIndex: input.roundIndex,
        pieceId: input.pieceId,
        transform: input.transformId,
        x: input.x,
        y: input.y,
        clientSeq,
      });
      return clientSeq;
    },
    [nextSeq, state.match?.matchId],
  );

  const sendRemove = useCallback(
    (input: { roundIndex: number; pieceId: PieceId }) => {
      const room = gameRoomRef.current;
      const matchId = state.match?.matchId;
      if (!room || !matchId) return null;
      const clientSeq = nextSeq();
      sendGame(room, "remove_piece", {
        matchId,
        roundIndex: input.roundIndex,
        pieceId: input.pieceId,
        clientSeq,
      });
      return clientSeq;
    },
    [nextSeq, state.match?.matchId],
  );

  const sendUndo = useCallback(
    (roundIndex: number) => {
      const room = gameRoomRef.current;
      const matchId = state.match?.matchId;
      if (!room || !matchId) return null;
      const clientSeq = nextSeq();
      sendGame(room, "undo", { matchId, roundIndex, clientSeq });
      return clientSeq;
    },
    [nextSeq, state.match?.matchId],
  );

  const submitFinish = useCallback(
    (roundIndex: number) => {
      const room = gameRoomRef.current;
      const matchId = state.match?.matchId;
      if (!room || !matchId) return null;
      const clientSeq = nextSeq();
      sendGame(room, "submit_finish", { matchId, roundIndex, clientSeq });
      return clientSeq;
    },
    [nextSeq, state.match?.matchId],
  );

  const kickPlayer = useCallback((playerId: string) => {
    gameRoomRef.current?.send("kick_player", { sessionId: playerId });
  }, []);

  return useMemo(
    () => ({
      state,
      requestLobby,
      retryLobby,
      joinPublic,
      joinByCode,
      createPrivate,
      leaveRoom,
      setReady,
      setDisplayName,
      setAvatar,
      startMatch,
      updateSettings,
      requestSync,
      sendPlace,
      sendRemove,
      sendUndo,
      submitFinish,
      kickPlayer,
    }),
    [
      state,
      requestLobby,
      retryLobby,
      joinPublic,
      joinByCode,
      createPrivate,
      leaveRoom,
      setReady,
      setDisplayName,
      setAvatar,
      startMatch,
      updateSettings,
      requestSync,
      sendPlace,
      sendRemove,
      sendUndo,
      submitFinish,
      kickPlayer,
    ],
  );
}

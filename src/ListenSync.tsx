import { useEffect, useRef } from "react";
import { ApiError, api } from "./client";
import { useChat } from "./chatStore";
import { useApp } from "./state";
import { control, play, usePlayer } from "./player";
import type { ChatListenState } from "./chatTypes";
import {
  listenLocalAction,
  listenSeekTarget,
  listenTrack,
  roomPosition,
} from "./chatListen";
import { loadRoomCache, saveRoomCache } from "./roomCache";
import {
  flushRoomOutbox,
  hasPendingRoomActions,
  queueRoomAction,
} from "./roomSync";
import { applyLocalPlayback } from "./roomOptimistic";

/**
 * Keeps the local mobile player attached to the active group listening room.
 * Polling runs only while a room is connected; local play/pause changes are
 * pushed upstream with a short debounce so headphone and notification controls
 * also propagate to everyone in the group.
 */
export function ListenSync() {
  const me = useApp((s) => s.me);
  const ownerId = useChat((s) => s.ownerId);
  const groupId = useChat((s) => s.listenGroupId);
  const roomRef = useRef<ChatListenState | null>(null);
  const applied = useRef({ groupId: 0, revision: -1 });
  const applying = useRef(false);
  const pending = useRef<ChatListenState | null>(null);
  const ignoreLocalUntil = useRef(0);
  const localTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    roomRef.current = null;
    applied.current = { groupId: 0, revision: -1 };
    pending.current = null;
    ignoreLocalUntil.current = 0;
    if (localTimer.current) {
      clearTimeout(localTimer.current);
      localTimer.current = null;
    }
  }, [groupId, ownerId]);

  const sameRoom = (room: ChatListenState) =>
    room.groupId === useChat.getState().listenGroupId;

  const applyRoom = async (room: ChatListenState) => {
    const local = usePlayer.getState().state;
    if (!room.current) {
      if (!room.isPlaying && local.playing && local.queue.length)
        await control("pause");
      return;
    }
    const track = listenTrack(room.current);
    const currentId = local.queue[local.index]?.id ?? null;
    if (currentId !== track.id) {
      await play([track], 0);
      const position = roomPosition(room, Date.now());
      if (position > 0) await control("seek", position);
      if (!room.isPlaying) await control("pause");
      return;
    }
    const fresh = usePlayer.getState().state;
    const position = roomPosition(room, Date.now());
    if (Math.abs(fresh.positionMs - position) > 700)
      await control("seek", position);
    if (fresh.playing !== room.isPlaying)
      await control(room.isPlaying ? "play" : "pause");
  };

  const drain = async () => {
    try {
      while (pending.current) {
        const room = pending.current;
        pending.current = null;
        if (!sameRoom(room)) continue;
        if (applied.current.groupId !== room.groupId)
          applied.current = { groupId: room.groupId, revision: -1 };
        if (applied.current.groupId === room.groupId && applied.current.revision === room.revision)
          continue;
        applied.current = { groupId: room.groupId, revision: room.revision };
        if (localTimer.current) {
          clearTimeout(localTimer.current);
          localTimer.current = null;
        }
        ignoreLocalUntil.current = Date.now() + 2500;
        try {
          await applyRoom(room);
          ignoreLocalUntil.current = Math.max(
            ignoreLocalUntil.current,
            Date.now() + 1800,
          );
        } catch {
          if (
            applied.current.groupId === room.groupId &&
            applied.current.revision === room.revision
          )
            applied.current.revision = -1;
        }
      }
    } finally {
      applying.current = false;
    }
  };

  const queueRoom = (room: ChatListenState) => {
    if (!sameRoom(room)) return;
    pending.current = room;
    if (applying.current) return;
    applying.current = true;
    void drain();
  };

  const schedulePlayback = (action: "play" | "pause") => {
    if (!groupId || localTimer.current) return;
    const roomId = groupId;
    const expectedTrack = roomRef.current?.current?.id ?? null;
    localTimer.current = setTimeout(() => {
      localTimer.current = null;
      const latest = roomRef.current;
      const current = usePlayer.getState().state;
      if (
        !latest?.current ||
        latest.groupId !== roomId ||
        latest.current.id !== expectedTrack ||
        useChat.getState().listenGroupId !== roomId
      )
        return;
      if (Date.now() < ignoreLocalUntil.current) return;
      const pendingAction = listenLocalAction(current.playing, latest.isPlaying);
      if (!pendingAction || pendingAction !== action) return;
      ignoreLocalUntil.current = Date.now() + 2500;
      void api
        .chat<ChatListenState>(`groups/${roomId}/listen/playback`, "POST", {
          action: pendingAction,
        })
        .then((next) => {
          if (useChat.getState().listenGroupId !== roomId) return;
          roomRef.current = next;
          saveRoomCache(roomId, next);
          queueRoom(next);
        })
        .catch((cause) => {
          if (useChat.getState().listenGroupId !== roomId) return;
          const latest = roomRef.current;
          if (!latest) return;
          if (cause instanceof ApiError && cause.status < 500) {
            // Host-only mode or a locked seek: snap the local player back.
            ignoreLocalUntil.current = 0;
            applied.current = { groupId: roomId, revision: -1 };
            queueRoom(latest);
            return;
          }
          queueRoomAction(roomId, `groups/${roomId}/listen/playback`, {
            action: pendingAction,
          });
          const optimistic = applyLocalPlayback(
            latest,
            pendingAction,
            Date.now(),
          );
          roomRef.current = optimistic;
          saveRoomCache(roomId, optimistic);
          applied.current = {
            groupId: roomId,
            revision: optimistic.revision,
          };
        });
    }, 850);
  };

  const syncUpstream = (room: ChatListenState) => {
    if (!groupId || document.hidden) return;
    if (Date.now() < ignoreLocalUntil.current) return;
    const local = usePlayer.getState().state;
    if (local.loading || !room.current) return;
    const localId = local.queue[local.index]?.id ?? null;
    if (localId !== room.current.id) return;
    const action = listenLocalAction(local.playing, room.isPlaying);
    if (action) schedulePlayback(action);
  };

  const reconcileDrift = (room: ChatListenState) => {
    if (!groupId || document.hidden || applying.current) return;
    if (Date.now() < ignoreLocalUntil.current) return;
    if (!room.current) return;
    const local = usePlayer.getState().state;
    const localId = local.queue[local.index]?.id ?? null;
    if (localId !== room.current.id) {
      // While connected, the room owns the active track. Returning to the
      // room after browsing another song snaps playback back to the room.
      ignoreLocalUntil.current = Date.now() + 2500;
      void applyRoom(room).catch(() => {
        ignoreLocalUntil.current = 0;
      });
      return;
    }
    if (local.loading || local.playing !== room.isPlaying) return;
    const target = listenSeekTarget(
      room,
      localId,
      local.positionMs,
      Date.now(),
      2800,
    );
    if (target == null) return;
    ignoreLocalUntil.current = Date.now() + 2200;
    void control("seek", target).catch(() => {});
  };

  useEffect(() => {
    if (!me || !ownerId || groupId == null) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const poll = async () => {
      if (alive && !document.hidden) {
        try {
          if (typeof navigator !== "undefined" && navigator.onLine === false)
            throw new TypeError("offline");
          if (hasPendingRoomActions(groupId))
            await flushRoomOutbox(groupId).catch(() => false);
          const next = await api.chat<ChatListenState>(
            `groups/${groupId}/listen`,
          );
          if (!alive || useChat.getState().listenGroupId !== groupId) return;
          failures = 0;
          saveRoomCache(groupId, next);
          roomRef.current = next;
          queueRoom(next);
          syncUpstream(next);
          reconcileDrift(next);
        } catch {
          failures += 1;
          const cached = loadRoomCache(groupId);
          if (cached && alive) {
            roomRef.current = cached;
            queueRoom(cached);
          }
        }
      }
      if (alive)
        timer = setTimeout(
          poll,
          document.hidden
            ? 4000
            : failures
              ? Math.min(5000, 1500 + failures * 900)
              : 1500,
        );
    };
    const visibility = () => {
      if (document.hidden) return;
      if (timer) clearTimeout(timer);
      failures = 0;
      void poll();
    };
    const wake = () => {
      if (document.hidden) return;
      if (timer) clearTimeout(timer);
      failures = 0;
      void poll();
    };
    timer = setTimeout(poll, 0);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", wake);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", wake);
    };
    // Room helpers only read refs and the current group captured above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, ownerId, groupId]);

  useEffect(() => {
    if (!me || !ownerId || groupId == null) return;
    let previous = usePlayer.getState().state;
    const unsubscribe = usePlayer.subscribe((snapshot) => {
      const player = snapshot.state;
      const before = previous;
      previous = player;
      if (Date.now() < ignoreLocalUntil.current) return;
      const room = roomRef.current;
      if (!room?.current || room.groupId !== groupId) return;
      const id = player.queue[player.index]?.id ?? null;
      if (id !== room.current.id) return;
      if (player.playing === before.playing) return;
      const action = listenLocalAction(player.playing, room.isPlaying);
      if (action) schedulePlayback(action);
    });
    const roomUpdate = (event: Event) => {
      const detail = (event as CustomEvent<ChatListenState>).detail;
      if (!detail || detail.groupId !== groupId) return;
      roomRef.current = detail;
      queueRoom(detail);
    };
    window.addEventListener("veirune:room", roomUpdate);
    return () => {
      unsubscribe();
      window.removeEventListener("veirune:room", roomUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, ownerId, groupId]);

  return null;
}

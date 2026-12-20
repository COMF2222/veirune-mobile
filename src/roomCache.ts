import type { ChatListenState, ChatQueueItem } from "./chatTypes";

export type RoomOutboxEntry = {
  id: string;
  path: string;
  method: string;
  body: unknown;
  createdAt: number;
};

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

const cacheKey = (groupId: number) => `veirune:room:${groupId}:cache`;
const outboxKey = (groupId: number) => `veirune:room:${groupId}:outbox`;

export function normalizeQueueItem(item: ChatQueueItem): ChatQueueItem {
  return {
    ...item,
    votes: Number.isFinite(item.votes) ? item.votes : 0,
    voted: Boolean(item.voted),
    likes: Number.isFinite(item.likes) ? item.likes : 0,
    liked: Boolean(item.liked),
  };
}

export function normalizeRoom(room: ChatListenState): ChatListenState {
  const ownerId = Number(room.ownerId) || 0;
  const controllerId = Number(room.controllerId) || ownerId;
  return {
    ...room,
    ownerId,
    controllerId,
    controller: room.controller ?? null,
    hostOnly: Boolean(room.hostOnly),
    seekLocked: Boolean(room.seekLocked),
    sessionId: room.sessionId ?? null,
    reactions: Array.isArray(room.reactions) ? room.reactions : [],
    queue: Array.isArray(room.queue)
      ? room.queue.map(normalizeQueueItem)
      : [],
  };
}

export function isListenState(value: unknown): value is ChatListenState {
  if (!value || typeof value !== "object") return false;
  const room = value as Partial<ChatListenState>;
  return (
    typeof room.groupId === "number" &&
    typeof room.revision === "number" &&
    typeof room.isPlaying === "boolean" &&
    typeof room.positionMs === "number" &&
    Array.isArray(room.queue)
  );
}

export function saveRoomCache(groupId: number, room: ChatListenState): void {
  if (room.groupId !== groupId) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(cacheKey(groupId), JSON.stringify(room));
  } catch {
    /* Storage can be full or unavailable in private mode. */
  }
}

export function loadRoomCache(groupId: number): ChatListenState | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(cacheKey(groupId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isListenState(parsed) || parsed.groupId !== groupId) return null;
    return normalizeRoom(parsed);
  } catch {
    return null;
  }
}

export function clearRoomCache(groupId: number): void {
  const storage = getStorage();
  try {
    storage?.removeItem(cacheKey(groupId));
  } catch {}
}

export function loadRoomOutbox(groupId: number): RoomOutboxEntry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(outboxKey(groupId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is RoomOutboxEntry =>
        !!entry &&
        typeof entry === "object" &&
        typeof (entry as RoomOutboxEntry).id === "string" &&
        typeof (entry as RoomOutboxEntry).path === "string" &&
        typeof (entry as RoomOutboxEntry).method === "string",
    );
  } catch {
    return [];
  }
}

export function saveRoomOutbox(
  groupId: number,
  entries: RoomOutboxEntry[],
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (!entries.length) storage.removeItem(outboxKey(groupId));
    else storage.setItem(outboxKey(groupId), JSON.stringify(entries.slice(-80)));
  } catch {}
}

export function appendRoomOutbox(
  groupId: number,
  entry: Omit<RoomOutboxEntry, "id" | "createdAt">,
): RoomOutboxEntry {
  const full: RoomOutboxEntry = {
    ...entry,
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: Date.now(),
  };
  const entries = loadRoomOutbox(groupId);
  entries.push(full);
  saveRoomOutbox(groupId, entries);
  return full;
}

export function removeRoomOutbox(groupId: number, id: string): void {
  saveRoomOutbox(
    groupId,
    loadRoomOutbox(groupId).filter((entry) => entry.id !== id),
  );
}

export function clearRoomOutbox(groupId: number): void {
  saveRoomOutbox(groupId, []);
}

/** Removes cached rooms/outboxes from all groups on explicit sign-out. */
export function clearRoomStorage(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith("veirune:room:")) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {}
}

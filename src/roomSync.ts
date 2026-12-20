import { ApiError, api } from "./client";
import {
  appendRoomOutbox,
  isListenState,
  loadRoomOutbox,
  removeRoomOutbox,
  saveRoomCache,
} from "./roomCache";
import type { RoomOutboxEntry } from "./roomCache";

const flushing = new Map<number, Promise<boolean>>();

export function queueRoomAction(
  groupId: number,
  path: string,
  body: unknown,
  method = "POST",
): RoomOutboxEntry {
  return appendRoomOutbox(groupId, { path, method, body });
}

export function hasPendingRoomActions(groupId: number): boolean {
  return loadRoomOutbox(groupId).length > 0;
}

/**
 * Sends queued room mutations in order. Network or server errors keep the
 * remaining outbox for the next reconnect; rejected 4xx actions are dropped so
 * a stale command cannot block the queue forever.
 */
export function flushRoomOutbox(groupId: number): Promise<boolean> {
  const running = flushing.get(groupId);
  if (running) return running;
  const task = (async () => {
    let changed = false;
    for (const entry of loadRoomOutbox(groupId)) {
      try {
        const result = await api.chat<unknown>(
          entry.path,
          entry.method,
          entry.body,
        );
        removeRoomOutbox(groupId, entry.id);
        changed = true;
        if (isListenState(result) && result.groupId === groupId)
          saveRoomCache(groupId, result);
      } catch (cause) {
        if (
          cause instanceof ApiError &&
          cause.status >= 400 &&
          cause.status < 500
        ) {
          removeRoomOutbox(groupId, entry.id);
          changed = true;
          continue;
        }
        break;
      }
    }
    return changed;
  })();
  flushing.set(groupId, task);
  try {
    return task;
  } finally {
    void task.finally(() => {
      if (flushing.get(groupId) === task) flushing.delete(groupId);
    });
  }
}

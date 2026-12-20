import type { PlayerState } from "./types.ts";

/** Avoid notifying the whole UI when the native bridge returns the same state. */
export function samePlayerState(a: PlayerState, b: PlayerState): boolean {
  if (
    a.index !== b.index ||
    a.playing !== b.playing ||
    a.loading !== b.loading ||
    a.positionMs !== b.positionMs ||
    a.durationMs !== b.durationMs ||
    a.shuffle !== b.shuffle ||
    a.repeat !== b.repeat ||
    a.speed !== b.speed ||
    Boolean(a.radioLoading) !== Boolean(b.radioLoading) ||
    Boolean(a.radioError) !== Boolean(b.radioError) ||
    (a.error || "") !== (b.error || "") ||
    a.sleepRemainingMs !== b.sleepRemainingMs ||
    Boolean(a.offline) !== Boolean(b.offline) ||
    a.queue.length !== b.queue.length
  )
    return false;
  for (let i = 0; i < a.queue.length; i += 1)
    if (a.queue[i].id !== b.queue[i].id) return false;
  return true;
}

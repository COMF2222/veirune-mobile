import type { ChatListenState, ChatListenTrack } from "./chatTypes.ts";
import type { Track } from "./types.ts";

/** Builds the minimal track payload native playback needs from a room snapshot. */
export function listenTrack(track: ChatListenTrack): Track {
  return {
    id: track.id,
    title: track.title,
    metadata_artist: track.artist,
    artwork_url: track.artworkUrl,
    duration: track.durationMs ?? 0,
    full_duration_ms: track.durationMs ?? 0,
    permalink_url: track.url,
  };
}

/** Interpolates the room position between polls and clamps it to the track. */
export function roomPosition(room: ChatListenState, now = Date.now()): number {
  const base = Math.max(0, room.positionMs);
  const duration = Math.max(0, room.current?.durationMs || 0);
  const next = room.isPlaying
    ? base + Math.max(0, now - room.serverNow)
    : base;
  return duration > 0 ? Math.min(next, duration) : next;
}

/** Returns the target position when the local player drifted far enough. */
export function listenSeekTarget(
  room: ChatListenState,
  localTrackId: number | null,
  localPositionMs: number,
  now = Date.now(),
  thresholdMs = 2000,
): number | null {
  if (!room.current || room.current.id !== localTrackId) return null;
  const target = roomPosition(room, now);
  if (Math.abs(target - Math.max(0, localPositionMs)) < thresholdMs) return null;
  return target;
}

/** State transition to push upstream when the local player changes state. */
export function listenLocalAction(
  localPlaying: boolean,
  roomPlaying: boolean,
): "play" | "pause" | null {
  if (localPlaying === roomPlaying) return null;
  return localPlaying ? "play" : "pause";
}

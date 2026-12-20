import test from "node:test";
import assert from "node:assert/strict";
import type { ChatListenState, ChatQueueItem } from "../src/chatTypes.ts";
import {
  applyLocalPlayback,
  applyLocalQueueAdd,
  applyLocalQueueLike,
  applyLocalQueueVote,
  canControlRoom,
  canManageRoom,
  emptyRoom,
  sortRoomQueue,
} from "../src/roomOptimistic.ts";
import {
  buildGroupMix,
  recommendGroupTracks,
  sharedLikes,
} from "../src/groupMix.ts";
import type { Track } from "../src/types.ts";
import {
  appendRoomOutbox,
  loadRoomCache,
  loadRoomOutbox,
  normalizeRoom,
  removeRoomOutbox,
  saveRoomCache,
} from "../src/roomCache.ts";

const track = (id: number, overrides: Partial<Track> = {}): Track => ({
  id,
  title: `Track ${id}`,
  duration: 180_000,
  genre: "Electronic",
  user: { id: 1, username: "Artist" },
  access: "playable",
  ...overrides,
});

const item = (
  id: number,
  votes = 0,
  overrides: Partial<ChatQueueItem> = {},
): ChatQueueItem => ({
  id,
  track: {
    id: 100 + id,
    kind: "track",
    title: `Queued ${id}`,
    artist: "Artist",
    url: "",
    artworkUrl: null,
    album: false,
    durationMs: 60_000,
  },
  addedBy: null,
  addedAt: 1,
  votes,
  voted: false,
  likes: 0,
  liked: false,
  ...overrides,
});

test("queue sorting honours votes, keeps pending items at the tail and preserves order on ties", () => {
  const sorted = sortRoomQueue([item(5, 1), item(-1, 0), item(2, 2), item(1, 1)]);
  assert.deepEqual(
    sorted.map((row) => row.id),
    [2, 1, 5, -1],
  );
});

test("optimistic playback handles play, pause, seek, next and jump", () => {
  const room = {
    ...emptyRoom(9, 1, 1, 1_000),
    active: true,
    current: {
      id: 10,
      kind: "track" as const,
      title: "Current",
      artist: "A",
      url: "",
      artworkUrl: null,
      album: false,
      durationMs: 100_000,
    },
    isPlaying: true,
    positionMs: 10_000,
    updatedAt: 1_000,
    serverNow: 1_000,
    queue: [item(2, 1), item(1, 0)],
    revision: 3,
  } satisfies ChatListenState;
  const paused = applyLocalPlayback(room, "pause", 6_000);
  assert.equal(paused.isPlaying, false);
  assert.equal(paused.positionMs, 15_000);
  assert.equal(paused.revision, 4);
  const sought = applyLocalPlayback(paused, "seek", 6_000, { positionMs: 40_000 });
  assert.equal(sought.positionMs, 40_000);
  const next = applyLocalPlayback(room, "next", 6_000);
  assert.equal(next.current?.id, 102);
  assert.deepEqual(next.queue.map((row) => row.id), [1]);
  const jumped = applyLocalPlayback(room, "jump", 6_000, { itemId: 1 });
  assert.equal(jumped.current?.id, 101);
  assert.deepEqual(jumped.queue.map((row) => row.id), [2]);
  const restarted = applyLocalPlayback(
    { ...room, isPlaying: false, positionMs: 100_000, updatedAt: 6_000, serverNow: 6_000 },
    "play",
    6_000,
  );
  assert.equal(restarted.isPlaying, true);
  assert.equal(restarted.positionMs, 0);
});

test("optimistic queue additions, votes, likes and host permissions update state", () => {
  const base = emptyRoom(9, 1, 1, 1_000);
  const added = applyLocalQueueAdd(
    base,
    {
      id: 55,
      kind: "track",
      title: "Song",
      artist: "Artist",
      url: "",
      artworkUrl: null,
      album: false,
      durationMs: 90_000,
    },
    { id: 1, username: "Me", avatarUrl: null, permalinkUrl: null },
    5_000,
  );
  assert.equal(added.current?.id, 55);
  assert.equal(added.isPlaying, true);
  assert.equal(added.revision, 1);
  const queued = applyLocalQueueAdd(added, added.current!, null, 5_000);
  assert.equal(queued.queue.length, 1);
  assert.ok(queued.queue[0].id < 0);
  assert.equal(queued.revision, added.revision);
  const voted = applyLocalQueueVote(
    { ...base, queue: [item(1, 2, { voted: false }), item(2, 2)] },
    1,
    true,
  );
  assert.equal(voted.queue[0].id, 1);
  assert.equal(voted.queue[0].votes, 3);
  assert.equal(voted.queue[0].voted, true);
  const liked = applyLocalQueueLike(voted, 2, true);
  assert.equal(liked.queue.find((row) => row.id === 2)?.likes, 1);
  assert.equal(liked.queue.find((row) => row.id === 2)?.liked, true);
  const controlled = { ...base, hostOnly: true, controllerId: 2, ownerId: 1 };
  assert.equal(canControlRoom(controlled, 1), false);
  assert.equal(canControlRoom(controlled, 2), true);
  assert.equal(canManageRoom(controlled, 1), true);
  assert.equal(canManageRoom(controlled, 3), false);
});

test("group taste finds shared likes and scores candidate tracks", () => {
  const a1 = track(1, { genre: "Ambient" });
  const a2 = track(2, { genre: "Electronic" });
  const a3 = track(3, { genre: "Ambient" });
  const a4 = track(4, { genre: "Ambient" });
  const sets = [
    { member: { id: 1, username: "A" }, likes: [a1, a2, a3] },
    { member: { id: 2, username: "B" }, likes: [a1, a2, a4] },
    { member: { id: 3, username: "C" }, likes: [a1] },
  ];
  const shared = sharedLikes(sets);
  assert.equal(shared[0].track.id, 1);
  assert.equal(shared[0].count, 3);
  assert.deepEqual(shared.slice(1).map((row) => row.track.id).sort(), [2]);
  const candidate = track(10, { genre: "Ambient", playback_count: 100 });
  const other = track(11, { genre: "Metal", playback_count: 100 });
  const likedCandidate = track(12, { genre: "Ambient", playback_count: 9999 });
  const suggestions = recommendGroupTracks({
    sets,
    relatedGroups: [
      [candidate, other, a1],
      [candidate, likedCandidate],
    ],
    excludeIds: new Set([11, 12]),
  });
  assert.deepEqual(
    suggestions.map((row) => row.id),
    [10],
  );
  const mix = buildGroupMix({
    sets,
    relatedGroups: [[candidate]],
    excludeIds: new Set(),
  });
  assert.equal(mix.loadedMembers, 3);
  assert.ok(mix.topGenres.includes("ambient"));
  assert.equal(mix.suggestions[0].id, 10);
});

test("room cache and outbox tolerate storage and older snapshots", () => {
  const data = new Map<string, string>();
  const fake = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  } as unknown as Storage;
  const previous = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = fake;
  try {
    const old = {
      ...emptyRoom(7, 1, 1, 1000),
      queue: [{ id: 1, track: item(1).track, addedBy: null, addedAt: 1 }],
      ownerId: undefined,
    } as unknown as ChatListenState;
    const normalized = normalizeRoom(old);
    assert.equal(normalized.controllerId, 1);
    assert.equal(normalized.queue[0].votes, 0);
    assert.equal(normalized.queue[0].voted, false);
    assert.deepEqual(normalized.reactions, []);
    saveRoomCache(7, old);
    const loaded = loadRoomCache(7);
    assert.equal(loaded?.groupId, 7);
    assert.equal(loaded?.queue[0].votes, 0);
    assert.equal(loadRoomCache(8), null);
    const entry = appendRoomOutbox(7, {
      path: "groups/7/listen/playback",
      method: "POST",
      body: { action: "pause" },
    });
    assert.equal(loadRoomOutbox(7).length, 1);
    removeRoomOutbox(7, entry.id);
    assert.equal(loadRoomOutbox(7).length, 0);
  } finally {
    if (previous) (globalThis as { localStorage?: Storage }).localStorage = previous;
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

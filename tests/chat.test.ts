import test from "node:test";
import assert from "node:assert/strict";
import {
  chatTimeLabel,
  conversationCounts,
  conversationPreview,
  conversationTitle,
  conversationsFor,
} from "../src/chatHelpers.ts";
import {
  listenLocalAction,
  listenSeekTarget,
  listenTrack,
  roomPosition,
} from "../src/chatListen.ts";
import type { ChatListenState, Conversation } from "../src/chatTypes.ts";

const rows: Conversation[] = [
  {
    id: 1,
    kind: "direct",
    peer: { id: 2, username: "harlow2k", avatarUrl: null, permalinkUrl: null },
    lastMessage: {
      id: 10,
      threadId: 1,
      senderId: 2,
      text: "Послушай этот трек",
      attachment: null,
      nonce: "a".repeat(32),
      createdAt: 1000,
    },
    unread: 2,
    blocked: false,
  },
  {
    id: 900,
    kind: "group",
    title: "Night Drive Club",
    ownerId: 2,
    memberCount: 3,
    lastMessage: {
      id: 20,
      threadId: 900,
      senderId: 3,
      sender: { id: 3, username: "Luna", avatarUrl: null, permalinkUrl: null },
      text: "",
      attachment: {
        id: 1002,
        kind: "track",
        title: "Northern Lights",
        artist: "Luna",
        url: "https://soundcloud.com/demo/1002",
        artworkUrl: null,
        album: false,
      },
      nonce: "b".repeat(32),
      createdAt: 2000,
    },
    unread: 0,
    blocked: false,
  },
];

test("conversation titles and previews work for direct chats and groups", () => {
  assert.equal(conversationTitle(rows[0]), "harlow2k");
  assert.equal(conversationTitle(rows[1]), "Night Drive Club");
  assert.equal(conversationTitle({ ...rows[0], peer: null }, "Диалог"), "Диалог");
  assert.equal(conversationPreview(rows[0], 1, "Новый диалог"), "Послушай этот трек");
  assert.equal(
    conversationPreview(rows[1], 1, "Новая группа"),
    "Luna: Northern Lights",
  );
  assert.equal(
    conversationPreview({ ...rows[0], lastMessage: null }, 1, "Новый диалог"),
    "Новый диалог",
  );
  assert.equal(
    conversationPreview(
      {
        ...rows[1],
        lastMessage: { ...rows[1].lastMessage!, senderId: 1 },
      },
      1,
      "Новая группа",
    ),
    "Northern Lights",
  );
});

test("chat filters count and search names, previews and group senders", () => {
  assert.deepEqual(conversationCounts(rows), {
    all: 2,
    direct: 1,
    group: 1,
    unread: 1,
  });
  assert.deepEqual(
    conversationsFor(rows, "all", "").map((row) => row.id),
    [1, 900],
  );
  assert.deepEqual(
    conversationsFor(rows, "group", "").map((row) => row.id),
    [900],
  );
  assert.deepEqual(
    conversationsFor(rows, "unread", "").map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    conversationsFor(rows, "all", "luna").map((row) => row.id),
    [900],
  );
  assert.deepEqual(
    conversationsFor(rows, "all", "послушай").map((row) => row.id),
    [1],
  );
  assert.deepEqual(conversationsFor(rows, "direct", "luna"), []);
});

test("chat time labels distinguish today, yesterday and older dates", () => {
  const now = new Date(2026, 0, 15, 18, 30).getTime();
  const today = new Date(2026, 0, 15, 9, 5).getTime();
  const yesterday = new Date(2026, 0, 14, 23, 59).getTime();
  const older = new Date(2026, 0, 10, 12, 0).getTime();
  assert.match(chatTimeLabel(today, now, "ru-RU"), /^\d{2}:\d{2}$/);
  assert.equal(chatTimeLabel(yesterday, now, "ru-RU"), "Вчера");
  assert.equal(chatTimeLabel(yesterday, now, "en-US"), "Yesterday");
  const old = chatTimeLabel(older, now, "ru-RU");
  assert.ok(old.includes("10"));
  assert.ok(!old.includes("2025"));
});

const room: ChatListenState = {
  groupId: 900,
  active: true,
  current: {
    id: 1000,
    kind: "track",
    title: "October",
    artist: "Lil Peep",
    url: "https://soundcloud.com/demo/1000",
    artworkUrl: null,
    album: false,
    durationMs: 180_000,
  },
  positionMs: 42_000,
  isPlaying: true,
  updatedAt: 0,
  revision: 2,
  queue: [],
  serverNow: 1_000_000,
  ownerId: 1,
  controllerId: 1,
  controller: null,
  hostOnly: false,
  seekLocked: false,
  sessionId: null,
  reactions: [],
};

test("shared room tracks map to the native player payload", () => {
  const track = listenTrack(room.current!);
  assert.equal(track.id, 1000);
  assert.equal(track.title, "October");
  assert.equal(track.metadata_artist, "Lil Peep");
  assert.equal(track.duration, 180_000);
  assert.equal(track.full_duration_ms, 180_000);
});

test("room position interpolates while playing, clamps and remains stable when paused", () => {
  assert.equal(roomPosition(room, 1_005_000), 47_000);
  assert.equal(roomPosition(room, 1_500_000), 180_000);
  assert.equal(
    roomPosition({ ...room, isPlaying: false }, 2_000_000),
    42_000,
  );
  assert.equal(
    roomPosition({ ...room, current: null, isPlaying: false }, 2_000_000),
    42_000,
  );
});

test("local drift correction only targets the room track beyond the threshold", () => {
  assert.equal(listenSeekTarget(room, 1002, 42_000, 1_005_000), null);
  assert.equal(listenSeekTarget(room, 1000, 45_500, 1_005_000), null);
  assert.equal(listenSeekTarget(room, 1000, 30_000, 1_005_000), 47_000);
  assert.equal(
    listenSeekTarget({ ...room, current: null }, 1000, 0, 1_005_000),
    null,
  );
});

test("local playback transitions produce the matching upstream room action", () => {
  assert.equal(listenLocalAction(true, false), "play");
  assert.equal(listenLocalAction(false, true), "pause");
  assert.equal(listenLocalAction(true, true), null);
  assert.equal(listenLocalAction(false, false), null);
});

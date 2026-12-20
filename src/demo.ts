import { emptyCloud, type Track, type Playlist } from "./types";
import type {
  ChatAttachment,
  ChatGroup,
  ChatListenState,
  ChatMessage,
  ChatPerson,
  Conversation,
} from "./chatTypes";
import type { ChatListenTrack } from "./chatTypes";
import { messageNonce } from "./chatTypes";
export const demoTracks: Track[] = Array.from({ length: 12 }, (_, index) => ({
  id: 1000 + index,
  title: [
    "October",
    "White Wine",
    "Northern Lights",
    "Sunset Drive",
    "Origami",
    "Afterglow",
  ][index % 6],
  duration: 180000 + index * 8000,
  user: {
    id: (index % 4) + 1,
    username: ["Lil Peep", "CUPSIZE", "JESUS", "Luna"][index % 4],
  },
  genre: ["Hip-hop & Rap", "Alternative Rock", "Ambient", "Electronic"][
    index % 4
  ],
}));
export const demoPlaylists: Playlist[] = [
  {
    id: 2001,
    title: "Поздний вечер",
    track_count: 12,
    tracks: demoTracks,
    user: { id: 1, username: "enchanted" },
  },
  {
    id: 2002,
    title: "В дороге",
    track_count: 8,
    tracks: demoTracks.slice(0, 8),
    user: { id: 1, username: "enchanted" },
  },
];
let cloud = emptyCloud();
const demoMe: ChatPerson = {
  id: 1,
  username: "enchanted",
  avatarUrl: null,
  permalinkUrl: null,
};
const demoFriends: ChatPerson[] = [
  { id: 2, username: "harlow2k", avatarUrl: null, permalinkUrl: null },
  { id: 3, username: "Luna", avatarUrl: null, permalinkUrl: null },
];
function demoAttachment(
  raw: { kind: "track" | "playlist"; id: number } | null,
): ChatAttachment | null {
  if (!raw) return null;
  if (raw.kind === "track") {
    const track = demoTracks.find((row) => row.id === raw.id) || demoTracks[0];
    return {
      id: track.id,
      kind: "track",
      title: track.title,
      artist: track.user?.username || "Artist",
      url: `https://soundcloud.com/demo/${track.id}`,
      artworkUrl: null,
      album: false,
      durationMs: track.duration || 180000,
    };
  }
  const list =
    demoPlaylists.find((row) => row.id === raw.id) || demoPlaylists[0];
  return {
    id: list.id,
    kind: "playlist",
    title: list.title,
    artist: list.user?.username || "Artist",
    url: `https://soundcloud.com/demo/sets/${list.id}`,
    artworkUrl: null,
    album: false,
    durationMs: 0,
  };
}
const demoStarted = Date.now();
let demoGroups: ChatGroup[] = [
  {
    id: 900,
    kind: "group",
    title: "Night Drive Club",
    ownerId: demoFriends[0].id,
    createdAt: demoStarted - 86_400_000,
    members: [demoFriends[0], demoMe, demoFriends[1]],
    memberCount: 3,
  },
];
let demoGroupMessageId = 2;
let demoGroupMessages: ChatMessage[] = [
  {
    id: 1,
    threadId: 900,
    senderId: demoFriends[1].id,
    sender: demoFriends[1],
    text: "Включаю ночной плейлист. Добавляйте свои треки в общую очередь!",
    attachment: null,
    nonce: "a".repeat(32),
    createdAt: demoStarted - 3_600_000,
  },
  {
    id: 2,
    threadId: 900,
    senderId: demoFriends[0].id,
    sender: demoFriends[0],
    text: "",
    attachment: demoAttachment({ kind: "track", id: 1002 }),
    nonce: "b".repeat(32),
    createdAt: demoStarted - 3_500_000,
  },
];
let demoDirectMessages: ChatMessage[] = [
  {
    id: 1,
    threadId: 1,
    senderId: demoFriends[0].id,
    text: "Привет! Отправь трек, который зацепил.",
    attachment: null,
    nonce: "c".repeat(32),
    createdAt: demoStarted - 7_200_000,
  },
];
let demoDirectRead = 0;
const demoGroupRead = new Map<number, number>();
let demoQueueId = 1;
let demoReactionId = 1;
const demoListens = new Map<number, ChatListenState>();
const demoHistory = new Map<
  number,
  { track: ChatListenTrack; startedAt: number; addedBy: ChatPerson | null }[]
>();
const demoInvites = new Map<
  string,
  { groupId: number; createdBy: number; expiresAt: number }
>();
function demoStateBase(
  groupId: number,
  ownerId: number,
  controllerId: number,
  now: number,
): ChatListenState {
  return {
    groupId,
    active: false,
    current: null,
    positionMs: 0,
    isPlaying: false,
    updatedAt: now,
    revision: 0,
    queue: [],
    serverNow: now,
    ownerId,
    controllerId,
    controller:
      [demoMe, ...demoFriends].find((person) => person.id === controllerId) ||
      null,
    hostOnly: false,
    seekLocked: false,
    sessionId: null,
    reactions: [],
  };
}
demoListens.set(900, {
  ...demoStateBase(900, demoFriends[0].id, demoMe.id, demoStarted),
  active: true,
  current: demoAttachment({ kind: "track", id: 1000 }),
  positionMs: 42_000,
  isPlaying: false,
  updatedAt: demoStarted,
  revision: 1,
  queue: [
    {
      id: demoQueueId++,
      track: demoAttachment({ kind: "track", id: 1001 })!,
      addedBy: demoFriends[1],
      addedAt: demoStarted - 1_000_000,
      votes: 1,
      voted: true,
      likes: 2,
      liked: true,
    },
  ],
  sessionId: 1,
  reactions: [
    {
      id: demoReactionId++,
      groupId: 900,
      userId: demoFriends[1].id,
      user: demoFriends[1],
      emoji: "🔥",
      text: null,
      positionMs: 12_000,
      trackId: 1000,
      createdAt: demoStarted - 500_000,
    },
  ],
  serverNow: demoStarted,
});
demoHistory.set(900, [
  {
    track: demoAttachment({ kind: "track", id: 1002 })!,
    startedAt: demoStarted - 3_600_000,
    addedBy: demoFriends[0],
  },
  {
    track: demoAttachment({ kind: "track", id: 1000 })!,
    startedAt: demoStarted - 3_500_000,
    addedBy: demoFriends[1],
  },
]);
function demoListenFor(groupId: number): ChatListenState {
  let state = demoListens.get(groupId);
  if (!state) {
    const group = demoGroups.find((row) => row.id === groupId);
    const ownerId = group?.ownerId || demoMe.id;
    state = demoStateBase(groupId, ownerId, ownerId, Date.now());
    demoListens.set(groupId, state);
  }
  return state;
}
function demoListenSnapshot(groupId: number): ChatListenState {
  const now = Date.now();
  let state = demoListenFor(groupId);
  if (state.current && state.isPlaying) {
    const duration = state.current.durationMs || 0;
    const position =
      state.positionMs + Math.max(0, now - state.updatedAt);
    if (duration > 0 && position >= duration) {
      if (state.queue.length) {
        const next = state.queue[0];
        state = {
          ...state,
          current: next.track,
          queue: state.queue.slice(1),
          positionMs: Math.max(0, position - duration),
          updatedAt: now,
          revision: state.revision + 1,
        };
      } else {
        state = {
          ...state,
          positionMs: duration,
          isPlaying: false,
          updatedAt: now,
          revision: state.revision + 1,
        };
      }
      demoListens.set(groupId, state);
    }
  }
  const positionMs =
    state.current && state.isPlaying
      ? state.positionMs + Math.max(0, now - state.updatedAt)
      : state.positionMs;
  return {
    ...state,
    positionMs,
    serverNow: now,
    active: !!state.current || state.queue.length > 0 || state.isPlaying,
  };
}
function demoRecordStart(
  groupId: number,
  track: ChatListenTrack,
  addedBy: ChatPerson | null = demoMe,
) {
  const rows = demoHistory.get(groupId) || [];
  rows.push({ track, startedAt: Date.now(), addedBy });
  demoHistory.set(groupId, rows.slice(-100));
}
function demoChat(
  pathname: string,
  query: URLSearchParams,
  method: string,
  body: unknown,
): unknown {
  const action = pathname.slice("/v1/chat/".length);
  if (action === "activate" && method === "POST") return demoMe;
  if (action === "contacts")
    return { contacts: demoFriends, blocked: [], degraded: false };
  const inviteMatch = action.match(/^invites\/([A-Za-z0-9]+)(\/join)?$/);
  if (inviteMatch) {
    const code = inviteMatch[1].toUpperCase();
    const invite = demoInvites.get(code);
    if (!invite || invite.expiresAt <= Date.now()) throw Error("invite_not_found");
    const group = demoGroups.find((row) => row.id === invite.groupId);
    if (!group) throw Error("invite_not_found");
    if (inviteMatch[2]) {
      if (!group.members.some((person) => person.id === demoMe.id)) {
        const members = [...group.members, demoMe];
        const updated = { ...group, members, memberCount: members.length };
        demoGroups = demoGroups.map((row) =>
          row.id === group.id ? updated : row,
        );
        return updated;
      }
      return group;
    }
    return {
      code,
      groupId: group.id,
      title: group.title,
      ownerId: group.ownerId,
      memberCount: group.memberCount,
      expiresAt: invite.expiresAt,
      joined: group.members.some((person) => person.id === demoMe.id),
    };
  }
  const queueItemMatch = action.match(
    /^groups\/(\d+)\/listen\/queue\/(\d+)\/(vote|like)$/,
  );
  if (queueItemMatch && method === "POST") {
    const groupId = Number(queueItemMatch[1]);
    const itemId = Number(queueItemMatch[2]);
    const kind = queueItemMatch[3];
    const input = body as { active: boolean };
    demoListenSnapshot(groupId);
    const state = demoListenFor(groupId);
    const found = state.queue.find((item) => item.id === itemId);
    if (!found) throw Error("not_found");
    const queue = state.queue
      .map((item) => {
        if (item.id !== itemId) return item;
        if (kind === "vote")
          return {
            ...item,
            voted: input.active,
            votes: Math.max(0, item.votes + (input.active ? 1 : -1)),
          };
        return {
          ...item,
          liked: input.active,
          likes: Math.max(0, item.likes + (input.active ? 1 : -1)),
        };
      })
      .sort((a, b) => b.votes - a.votes || a.id - b.id);
    demoListens.set(groupId, { ...state, queue });
    return demoListenSnapshot(groupId);
  }
  if (action === "inbox") {
    const lastDirect = demoDirectMessages.at(-1) || null;
    const unreadDirect = demoDirectMessages.filter(
      (row) => row.senderId !== demoMe.id && row.id > demoDirectRead,
    ).length;
    const groups: Conversation[] = demoGroups.map((group) => {
      const rows = demoGroupMessages.filter((row) => row.threadId === group.id);
      const read = demoGroupRead.get(group.id) || 0;
      return {
        id: group.id,
        kind: "group",
        peer: null,
        title: group.title,
        ownerId: group.ownerId,
        memberCount: group.memberCount,
        lastMessage: rows.at(-1) || null,
        unread: rows.filter((row) => row.senderId !== demoMe.id && row.id > read)
          .length,
        blocked: false,
      };
    });
    return {
      conversations: [
        {
          id: 1,
          kind: "direct",
          peer: demoFriends[0],
          lastMessage: lastDirect,
          unread: unreadDirect,
          blocked: false,
        },
        ...groups,
      ].sort(
        (a, b) =>
          (b.lastMessage?.createdAt || 0) - (a.lastMessage?.createdAt || 0),
      ),
      unread:
        unreadDirect + groups.reduce((sum, group) => sum + group.unread, 0),
      meId: demoMe.id,
    };
  }
  if (action === "threads" && method === "POST") {
    const input = body as { peerId: number };
    const peer =
      demoFriends.find((person) => person.id === input.peerId) ||
      demoFriends[0];
    return { id: 1, peer };
  }
  if (action === "threads/1/messages") {
    if (method === "POST") {
      const input = body as {
        text: string;
        nonce: string;
        attachment: { kind: "track" | "playlist"; id: number } | null;
      };
      const message: ChatMessage = {
        id: (demoDirectMessages.at(-1)?.id || 0) + 1,
        threadId: 1,
        senderId: demoMe.id,
        text: input.text.trim(),
        nonce: input.nonce,
        attachment: demoAttachment(input.attachment),
        createdAt: Date.now(),
      };
      demoDirectMessages = [...demoDirectMessages, message];
      return message;
    }
    return {
      messages: demoDirectMessages,
      hasMore: false,
      peerReadId: 0,
      peer: demoFriends[0],
      blocked: false,
      canSend: true,
      kind: "direct",
    };
  }
  if (action === "threads/1/read") {
    demoDirectRead = Math.max(
      demoDirectRead,
      Number((body as { through?: number })?.through || 0),
    );
    return { ok: true };
  }
  if (action === "threads/1/archive" || action === "block") return { ok: true };
  if (action === "threads/1/report") return { ok: true };
  if (action === "groups" && method === "POST") {    const input = body as { name: string; memberIds: number[] };
    const members = [
      demoMe,
      ...demoFriends.filter((person) => input.memberIds.includes(person.id)),
    ];
    if (!String(input.name || "").trim() || members.length < 2)
      throw Error("invalid");
    const group: ChatGroup = {
      id: Math.max(900, ...demoGroups.map((row) => row.id)) + 1,
      kind: "group",
      title: String(input.name).trim().slice(0, 80),
      ownerId: demoMe.id,
      createdAt: Date.now(),
      members,
      memberCount: members.length,
    };
    demoGroups = [...demoGroups, group];
    demoGroupMessages = [
      ...demoGroupMessages,
      {
        id: ++demoGroupMessageId,
        threadId: group.id,
        senderId: demoMe.id,
        sender: demoMe,
        text: "Группа создана. Давайте слушать вместе!",
        attachment: null,
        nonce: messageNonce(),
        createdAt: Date.now(),
      },
    ];
    return group;
  }
  const inviteCreate = action.match(/^groups\/(\d+)\/invites$/);
  if (inviteCreate && method === "POST") {
    const groupId = Number(inviteCreate[1]);
    const group = demoGroups.find((row) => row.id === groupId);
    if (!group) throw Error("not_found");
    const code = "A1B2C3D4E5";
    const expiresAt = Date.now() + 24 * 3600 * 1000;
    demoInvites.set(code, { groupId, createdBy: demoMe.id, expiresAt });
    return { code, groupId, expiresAt };
  }
  const groupMatch = action.match(
    /^groups\/(\d+)(?:\/(messages|read|leave|listen)(?:\/(queue|playback|settings|host|history|save|reactions))?)?$/,
  );
  if (groupMatch) {
    const groupId = Number(groupMatch[1]);
    const section = groupMatch[2];
    const sub = groupMatch[3];
    const group = demoGroups.find((row) => row.id === groupId);
    if (!group) throw Error("not_found");
    if (!section) return group;
    if (section === "messages") {
      if (method === "POST") {
        const input = body as {
          text: string;
          nonce: string;
          attachment: { kind: "track" | "playlist"; id: number } | null;
        };
        const message: ChatMessage = {
          id: ++demoGroupMessageId,
          threadId: groupId,
          senderId: demoMe.id,
          sender: demoMe,
          text: input.text.trim(),
          nonce: input.nonce,
          attachment: demoAttachment(input.attachment),
          createdAt: Date.now(),
        };
        demoGroupMessages = [...demoGroupMessages, message];
        return message;
      }
      const after = Number(query.get("after") || 0);
      const before = Number(query.get("before") || 0);
      const rows = demoGroupMessages.filter(
        (row) =>
          row.threadId === groupId &&
          (!after || row.id > after) &&
          (!before || row.id < before),
      );
      return {
        messages: rows,
        hasMore: false,
        peerReadId: 0,
        peer: null,
        blocked: false,
        canSend: true,
        kind: "group",
        group,
      };
    }
    if (section === "read") {
      demoGroupRead.set(
        groupId,
        Math.max(
          demoGroupRead.get(groupId) || 0,
          Number((body as { through?: number })?.through || 0),
        ),
      );
      return { ok: true };
    }
    if (section === "leave") {
      demoGroups = demoGroups.filter((row) => row.id !== groupId);
      demoGroupMessages = demoGroupMessages.filter(
        (row) => row.threadId !== groupId,
      );
      demoListens.delete(groupId);
      return { ok: true };
    }
    if (section === "listen") {
      if (!sub && method === "GET") return demoListenSnapshot(groupId);
      if (sub === "queue" && method === "POST") {
        const input = body as { trackId: number };
        demoListenSnapshot(groupId);
        let state = demoListenFor(groupId);
        const track = demoAttachment({ kind: "track", id: input.trackId });
        if (!track) throw Error("private_attachment");
        const now = Date.now();
        if (!state.current) {
          state = {
            ...state,
            current: track,
            positionMs: 0,
            isPlaying: true,
            updatedAt: now,
            revision: state.revision + 1,
          };
          demoRecordStart(groupId, track);
        } else
          state = {
            ...state,
            queue: [
              ...state.queue,
              {
                id: demoQueueId++,
                track,
                addedBy: demoMe,
                addedAt: now,
                votes: 0,
                voted: false,
                likes: 0,
                liked: false,
              },
            ],
          };
        demoListens.set(groupId, state);
        return demoListenSnapshot(groupId);
      }
      if (sub === "settings" && method === "POST") {
        const input = body as {
          hostOnly?: boolean;
          seekLocked?: boolean;
          controllerId?: number;
        };
        const state = demoListenFor(groupId);
        const controllerId = input.controllerId ?? state.controllerId;
        const controller =
          [demoMe, ...demoFriends].find(
            (person) => person.id === controllerId,
          ) || state.controller;
        const next = {
          ...state,
          hostOnly: input.hostOnly ?? state.hostOnly,
          seekLocked: input.seekLocked ?? state.seekLocked,
          controllerId,
          controller,
          revision: state.revision + 1,
        };
        demoListens.set(groupId, next);
        return demoListenSnapshot(groupId);
      }
      if (sub === "host" && method === "POST") {
        const input = body as { userId: number };
        const state = demoListenFor(groupId);
        const controller =
          [demoMe, ...demoFriends].find(
            (person) => person.id === input.userId,
          ) || null;
        const next = {
          ...state,
          controllerId: input.userId,
          controller,
          revision: state.revision + 1,
        };
        demoListens.set(groupId, next);
        return demoListenSnapshot(groupId);
      }
      if (sub === "history" && method === "GET") {
        const rows = demoHistory.get(groupId) || [];
        return {
          sessions: rows.length
            ? [
                {
                  id: 1,
                  groupId,
                  startedAt: rows[0].startedAt,
                  endedAt: null,
                  createdBy: demoFriends[0],
                  participants: [demoFriends[0], demoMe, demoFriends[1]],
                  tracks: rows,
                },
              ]
            : [],
        };
      }
      if (sub === "reactions" && method === "GET") {
        const trackId = query.get("trackId");
        const state = demoListenFor(groupId);
        return {
          reactions: state.reactions.filter(
            (row) => !trackId || row.trackId === Number(trackId),
          ),
        };
      }
      if (sub === "reactions" && method === "POST") {
        const input = body as {
          emoji?: string;
          text?: string;
          positionMs?: number;
        };
        const state = demoListenFor(groupId);
        const trackId = state.current?.id ?? null;
        const duration = state.current?.durationMs || 0;
        const position =
          input.positionMs === undefined
            ? null
            : duration > 0
              ? Math.min(duration, Math.max(0, input.positionMs))
              : Math.max(0, input.positionMs);
        const reaction = {
          id: demoReactionId++,
          groupId,
          userId: demoMe.id,
          user: demoMe,
          emoji: input.emoji ?? null,
          text: input.text?.trim() || null,
          positionMs: position,
          trackId,
          createdAt: Date.now(),
        };
        demoListens.set(groupId, {
          ...state,
          reactions: [...state.reactions.slice(-29), reaction],
        });
        return reaction;
      }
      if (sub === "save" && method === "POST") {
        const input = body as { title: string; includeQueue?: boolean };
        const state = demoListenFor(groupId);
        const rows = (demoHistory.get(groupId) || []).map(
          (row) => row.track,
        );
        const count =
          rows.length + (input.includeQueue ? state.queue.length : 0);
        return {
          id: 7000 + groupId,
          title: input.title,
          permalinkUrl: "https://soundcloud.com/demo/sets/room",
          trackCount: count,
        };
      }
      if (sub === "playback" && method === "POST") {
        const input = body as {
          action: string;
          positionMs?: number;
          itemId?: number;
        };
        const current = demoListenSnapshot(groupId);
        let state = demoListenFor(groupId);
        if (state.seekLocked && input.action === "seek")
          throw Error("seek_locked");
        if (state.hostOnly && state.controllerId !== demoMe.id)
          throw Error("host_only");
        const now = Date.now();
        if (input.action === "play") {
          if (!state.current && state.queue.length) {
            const next = state.queue[0];
            state = {
              ...state,
              current: next.track,
              queue: state.queue.slice(1),
              positionMs: 0,
              isPlaying: true,
              updatedAt: now,
              revision: state.revision + 1,
            };
            demoRecordStart(groupId, next.track);
          } else if (state.current) {
            state = {
              ...state,
              positionMs:
                (state.current.durationMs || 0) > 0 &&
                current.positionMs >= (state.current.durationMs || 0)
                  ? 0
                  : current.positionMs,
              isPlaying: true,
              updatedAt: now,
              revision: state.revision + 1,
            };
          }
        }
        if (input.action === "pause")
          state = {
            ...state,
            positionMs: current.positionMs,
            isPlaying: false,
            updatedAt: now,
            revision: state.revision + 1,
          };
        if (input.action === "seek")
          state = {
            ...state,
            positionMs: Math.max(
              0,
              Math.min(
                Number(input.positionMs || 0),
                state.current?.durationMs || Number(input.positionMs || 0),
              ),
            ),
            updatedAt: now,
            revision: state.revision + 1,
          };
        if (input.action === "next") {
          if (state.queue.length) {
            const next = state.queue[0];
            state = {
              ...state,
              current: next.track,
              queue: state.queue.slice(1),
              positionMs: 0,
              isPlaying: true,
              updatedAt: now,
              revision: state.revision + 1,
            };
            demoRecordStart(groupId, next.track);
          } else
            state = {
              ...state,
              positionMs: state.current?.durationMs || current.positionMs,
              isPlaying: false,
              updatedAt: now,
              revision: state.revision + 1,
            };
        }
        if (input.action === "jump") {
          const item = state.queue.find(
            (row) => row.id === Number(input.itemId),
          );
          if (item) {
            state = {
              ...state,
              current: item.track,
              queue: state.queue.filter((row) => row.id !== item.id),
              positionMs: 0,
              isPlaying: true,
              updatedAt: now,
              revision: state.revision + 1,
            };
            demoRecordStart(groupId, item.track);
          }
        }
        demoListens.set(groupId, state);
        return demoListenSnapshot(groupId);
      }
    }
  }
  throw Error("not_found");
}
export async function demoRequest(
  path: string,
  method: string,
  body: unknown,
): Promise<unknown> {
  path = decodeURIComponent(path);
  const pathname = path.split("?")[0];
  const query = new URLSearchParams(path.split("?")[1] || "");
  const route = pathname.replace("/v1/soundcloud/api", "");
  if (pathname.startsWith("/v1/chat/"))
    return demoChat(pathname, query, method, body);
  if (path.startsWith("/v1/community/") || path.startsWith("/v1/admin/")) {
    const owner = new URLSearchParams(location.search).get("owner") === "1";
    if (path === "/v1/admin/users")
      return {
        users: [
          { id: 1, username: "enchanted", status: "approved" },
          { id: 2, username: "harlow2k", status: "approved" },
          { id: 3, username: "Luna", status: "approved" },
        ],
      };
    if (path === "/v1/admin/settings")
      return { approval_required: false, admin: owner };
    if (path === "/v1/community/home") {
      const rows = demoTracks
        .slice(0, 3)
        .map((track, index) => ({
          trackId: track.id,
          track,
          listeners: 5 - index,
        }));
      return {
        today: rows,
        yesterday: rows.slice(1),
        week: rows,
        day: "2026-10-19",
        timezone: "UTC",
      };
    }
    return { admin: owner };
  }
  const userId = Number(route.match(/^\/users\/soundcloud:users:(\d+)$/)?.[1]);
  if (userId)
    return {
      id: userId,
      username:
        ["Lil Peep", "CUPSIZE", "JESUS", "Luna"][userId - 1] || "Artist",
    };
  const tracksUser = Number(
    route.match(/^\/users\/soundcloud:users:(\d+)\/tracks$/)?.[1],
  );
  if (tracksUser)
    return {
      collection: demoTracks.filter((track) => track.user?.id === tracksUser),
    };
  if (/^\/users\/soundcloud:users:\d+\/(likes|reposts)\/tracks$/.test(route))
    return { collection: demoTracks.slice(2, 5).map((track) => ({ track })) };
  if (/^\/users\/soundcloud:users:\d+\/reposts\/playlists$/.test(route))
    return { collection: [{ playlist: demoPlaylists[1] }] };
  const listsUser = Number(
    route.match(/^\/users\/soundcloud:users:(\d+)\/playlists$/)?.[1],
  );
  if (listsUser)
    return {
      collection: [
        {
          ...demoPlaylists[0],
          user: {
            id: listsUser,
            username:
              ["Lil Peep", "CUPSIZE", "JESUS", "Luna"][listsUser - 1] ||
              "Artist",
          },
        },
        {
          ...demoPlaylists[1],
          id: 2101,
          title: "Evening Tapes",
          is_album: true,
          playlist_type: "album",
          user: {
            id: listsUser,
            username:
              ["Lil Peep", "CUPSIZE", "JESUS", "Luna"][listsUser - 1] ||
              "Artist",
          },
        },
      ],
    };
  if (route.endsWith("/comments"))
    return {
      collection: [
        {
          id: 5001,
          body: "Love this track",
          user: { id: 2, username: "harlow2k" },
        },
      ],
    };
  const trackId = Number(
    route.match(/^\/tracks\/soundcloud:tracks:(\d+)$/)?.[1],
  );
  if (trackId)
    return demoTracks.find((track) => track.id === trackId) || demoTracks[0];
  if (path.includes("/playlists/") && path.includes("/tracks"))
    return { collection: demoTracks };
  if (path === "/v1/me/personal") {
    if (method === "POST") {
      const patch = body as Record<string, Record<string, unknown>>;
      for (const [key, value] of Object.entries(patch))
        if (key in cloud && key !== "stats")
          Object.assign(cloud[key as keyof typeof cloud], value);
    }
    return structuredClone(cloud);
  }
  if (path.includes("/leaderboard"))
    return {
      entries: [
        {
          rank: 1,
          name: "enchanted",
          isMe: true,
          anonymous: false,
          ms: 12345678,
          plays: 128,
          artists: [{ name: "Lil Peep", ms: 6000000 }],
        },
      ],
      participants: 1,
    };
  if (path === "/v1/soundcloud/api/me") return { id: 1, username: "enchanted" };
  if (route === "/resolve") {
    const requested = query.get("url") || "";
    return /\/sets\//.test(requested) ? demoPlaylists[0] : demoTracks[0];
  }
  if (path === "/v1/mobile/lyrics")
    return {
      id: 1,
      trackName: "Preview",
      artistName: "Preview",
      plainLyrics:
        "A quiet road beneath the stars\nA new day waiting where we are",
      syncedLyrics:
        "[00:00.00]A quiet road beneath the stars\n[00:10.00]A new day waiting where we are",
      instrumental: false,
    };
  if (path.includes("playlists/")) return demoPlaylists[0];
  if (path.includes("playlists")) return { collection: demoPlaylists };
  if (
    path.includes("users") ||
    (path.includes("followings") && !path.includes("tracks"))
  )
    return {
      collection: [
        { id: 2, username: "harlow2k" },
        { id: 3, username: "Luna" },
      ],
    };
  if (path.includes("/tracks/") && !path.includes("/related"))
    return demoTracks[0];
  return { collection: demoTracks };
}

import { useEffect, useState } from "react";
import { Share } from "@capacitor/share";
import {
  Check,
  Copy,
  Crown,
  History,
  LoaderCircle,
  Lock,
  LockOpen,
  Music2,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import { api } from "./client";
import { useCloud } from "./cloud";
import {
  chatError,
  type ChatGroup,
  type ChatHistory,
  type ChatInvite,
  type ChatInvitePreview,
  type ChatListenState,
  type ChatPerson,
  type ChatSavedPlaylist,
  type ChatSession,
} from "./chatTypes";
import { preview } from "./native";
import { notify, refreshLibrary } from "./state";
import { Empty, RemoteImage, Sheet, Status, useText } from "./ui";
import { buildGroupMix, sharedLikes, type GroupLikeSet, type GroupMix } from "./groupMix";
import type { MusicPickerSelection } from "./MusicPicker";
import { canManageRoom, type LocalPlaybackAction } from "./roomOptimistic";
import { artist, type Track } from "./types";

function trackSelection(track: Track): MusicPickerSelection {
  return {
    kind: "track",
    id: track.id,
    title: track.title,
    artist: artist(track),
    artworkUrl:
      track.artwork_url ||
      track.artwork?.["500x500"] ||
      track.user?.avatar_url ||
      null,
    durationMs: track.full_duration_ms || track.duration || 0,
    url: track.permalink_url || undefined,
  };
}

function useEnglish() {
  return useCloud((s) => s.cloud.preferences.language) === "English";
}

function Avatar({ person, pixels = 80 }: { person: ChatPerson; pixels?: number }) {
  return person.avatarUrl ? (
    <RemoteImage src={person.avatarUrl} className="avatar" pixels={pixels} />
  ) : (
    <span className="avatar image-placeholder">
      {person.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function InviteSheet({
  groupId,
  groupTitle,
  onClose,
}: {
  groupId: number;
  groupTitle: string;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [invite, setInvite] = useState<ChatInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await api.chat<ChatInvite>(
        `groups/${groupId}/invites`,
        "POST",
        { expiresInHours: 24 },
      );
      setInvite(next);
    } catch (cause) {
      setError(chatError(cause, english));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void create();
    // Create one invite when the sheet opens; manual refresh creates a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  const link = invite ? `veirune://join/${invite.code}` : "";
  const expires = invite
    ? new Date(invite.expiresAt).toLocaleString(english ? "en-US" : "ru-RU", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const share = async () => {
    if (!invite) return;
    const text = t(
      `Слушаем музыку вместе в Veirune — вступай в группу «${groupTitle}»`,
      `Listening together on Veirune — join the group “${groupTitle}”`,
    );
    try {
      if (preview) notify(link);
      else
        await Share.share({
          title: "Veirune",
          text: `${text}\n${link}`,
          url: link,
          dialogTitle: "Veirune",
        });
    } catch (cause) {
      if (String(cause).toLowerCase().includes("cancel")) return;
      notify(cause instanceof Error ? cause.message : String(cause));
    }
  };
  const copy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(link);
      notify(t("Ссылка скопирована", "Link copied"));
    } catch {
      notify(link);
    }
  };

  return (
    <Sheet title={t("Пригласить в группу", "Invite to group")} onClose={onClose}>
      <div className="invite-card">
        <p className="picker-hint">
          {t(
            "Отправь другу ссылку или код — он вступит в группу и попадёт в общую комнату.",
            "Send a friend the link or code — they will join the group and the shared room.",
          )}
        </p>
        <Status loading={busy && !invite} error={error} />
        {invite && (
          <>
            <div className="invite-code" aria-label={t("Код приглашения", "Invite code")}>
              {invite.code}
            </div>
            <small className="invite-expiry">
              {t("Действует до", "Valid until")} {expires}
            </small>
            <div className="invite-link">{link}</div>
            <div className="invite-actions">
              <button className="primary" type="button" onClick={() => void share()}>
                <Share2 size={16} />
                {t("Поделиться", "Share")}
              </button>
              <button type="button" onClick={() => void copy()}>
                <Copy size={16} />
                {t("Копировать", "Copy")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void create()}
              >
                <RefreshCw size={15} />
                {t("Новый код", "New code")}
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function JoinInviteSheet({
  initialCode = "",
  onClose,
  onJoined,
}: {
  initialCode?: string;
  onClose: () => void;
  onJoined: (group: ChatGroup) => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [invite, setInvite] = useState<ChatInvitePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");

  const lookup = async (raw = code) => {
    const clean = raw.replace(/\s+/g, "").toUpperCase().slice(0, 10);
    setCode(clean);
    if (clean.length !== 10) {
      setInvite(null);
      if (clean) setIssue(t("Код состоит из 10 символов.", "The code has 10 characters."));
      return;
    }
    setLoading(true);
    setIssue("");
    setInvite(null);
    try {
      const value = await api.chat<ChatInvitePreview>(
        `invites/${encodeURIComponent(clean)}`,
        "GET",
      );
      setInvite(value);
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (initialCode.trim()) void lookup(initialCode);
    // Run once for a deep-linked code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  const join = async () => {
    if (busy || !invite) return;
    setBusy(true);
    setIssue("");
    try {
      const group = await api.chat<ChatGroup>(
        `invites/${encodeURIComponent(invite.code)}/join`,
        "POST",
        {},
      );
      notify(
        invite.joined
          ? t("Группа открыта", "Group opened")
          : t("Ты вступил в группу", "You joined the group"),
      );
      onJoined(group);
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("Войти по коду", "Join with a code")} onClose={onClose}>
      <p className="picker-hint">
        {t(
          "Введи код приглашения или открой ссылку veirune://join/… — друг получит доступ к группе и комнате.",
          "Enter the invite code or open a veirune://join/… link — a friend gets access to the group and room.",
        )}
      </p>
      <form
        className="invite-form"
        onSubmit={(event) => {
          event.preventDefault();
          void lookup();
        }}
      >
        <input
          value={code}
          maxLength={10}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          placeholder="A1B2C3D4E5"
          aria-label={t("Код приглашения", "Invite code")}
          onChange={(event) =>
            setCode(event.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
          }
        />
        <button className="primary" disabled={loading || code.length !== 10}>
          {loading ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}
          {t("Проверить", "Check")}
        </button>
      </form>
      <Status loading={loading} />
      {invite && (
        <div className="invite-preview">
          <span className="conversation-avatar group">
            <Users size={20} />
          </span>
          <span className="user-copy">
            <strong>{invite.title}</strong>
            <small>
              {invite.memberCount} {t("участников", "members")} ·{" "}
              {invite.joined
                ? t("ты уже в группе", "you are already a member")
                : t("приглашение активно", "invite is active")}
            </small>
          </span>
          <button className="primary" disabled={busy} onClick={() => void join()}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
            {invite.joined ? t("Открыть", "Open") : t("Вступить", "Join")}
          </button>
        </div>
      )}
      {issue && (
        <div className="error-card" role="alert">
          {issue}
        </div>
      )}
    </Sheet>
  );
}

export function RoomManageSheet({
  room,
  members,
  me,
  onSettings,
  onTransfer,
  onClose,
}: {
  room: ChatListenState;
  members: ChatPerson[];
  me: ChatPerson;
  onSettings: (patch: {
    hostOnly?: boolean;
    seekLocked?: boolean;
  }) => Promise<ChatListenState>;
  onTransfer: (userId: number) => Promise<ChatListenState>;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [busy, setBusy] = useState<string | null>(null);
  const [issue, setIssue] = useState("");
  const manage = canManageRoom(room, me.id);
  const update = async (
    key: string,
    task: () => Promise<ChatListenState>,
  ) => {
    if (busy) return;
    setBusy(key);
    setIssue("");
    try {
      await task();
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setBusy(null);
    }
  };
  const host =
    members.find((person) => person.id === room.controllerId) ||
    room.controller;
  return (
    <Sheet title={t("Ведущий и управление", "Host & controls")} onClose={onClose}>
      <div className="room-manage">
        <div className="room-host-card">
          <Crown size={18} />
          <span className="user-copy">
            <small>{t("Ведущий комнаты", "Room host")}</small>
            <strong>{host?.username || t("Создатель группы", "Group creator")}</strong>
          </span>
        </div>
        {!manage && (
          <p className="picker-hint">
            {t(
              "Менять настройки и передавать пульт может только ведущий или создатель группы.",
              "Only the host or group creator can change settings and transfer the remote.",
            )}
          </p>
        )}
        <div className="room-setting-list">
          <button
            type="button"
            className={"room-setting " + (room.hostOnly ? "on" : "")}
            disabled={!manage || !!busy}
            aria-pressed={room.hostOnly}
            onClick={() =>
              void update("hostOnly", () =>
                onSettings({ hostOnly: !room.hostOnly }),
              )
            }
          >
            <span className="room-setting-icon">
              {room.hostOnly ? <Lock size={17} /> : <LockOpen size={17} />}
            </span>
            <span className="room-setting-copy">
              <strong>{t("Только ведущий управляет", "Host controls playback")}</strong>
              <small>
                {t(
                  "Пауза, перемотка и переключение треков доступны только ведущему.",
                  "Only the host can pause, seek or skip tracks.",
                )}
              </small>
            </span>
            <span className="room-switch" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={"room-setting " + (room.seekLocked ? "on" : "")}
            disabled={!manage || !!busy}
            aria-pressed={room.seekLocked}
            onClick={() =>
              void update("seekLocked", () =>
                onSettings({ seekLocked: !room.seekLocked }),
              )
            }
          >
            <span className="room-setting-icon">
              {room.seekLocked ? <Lock size={17} /> : <LockOpen size={17} />}
            </span>
            <span className="room-setting-copy">
              <strong>{t("Заблокировать перемотку", "Lock seeking")}</strong>
              <small>
                {t(
                  "Ползунок позиции отключается для всех участников.",
                  "The position slider is disabled for everyone.",
                )}
              </small>
            </span>
            <span className="room-switch" aria-hidden="true" />
          </button>
        </div>
        <div className="share-section-title">
          {t("Передать пульт", "Transfer remote")}
        </div>
        <div className="user-list modern room-host-list">
          {members.map((person) => {
            const active = person.id === room.controllerId;
            return (
              <button
                key={person.id}
                type="button"
                disabled={!manage || !!busy || active}
                className={active ? "selected" : ""}
                onClick={() =>
                  void update(`host:${person.id}`, () =>
                    onTransfer(person.id),
                  )
                }
              >
                <Avatar person={person} />
                <span className="user-copy">
                  <strong>{person.username}</strong>
                  <small>
                    {person.id === me.id
                      ? t("Это ты", "This is you")
                      : active
                        ? t("Сейчас ведёт", "Currently hosting")
                        : t("Сделать ведущим", "Make host")}
                  </small>
                </span>
                {active ? (
                  <Crown size={17} />
                ) : busy === `host:${person.id}` ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <Radio size={16} />
                )}
              </button>
            );
          })}
        </div>
        {issue && (
          <div className="error-card" role="alert">
            {issue}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function formatSessionDate(ms: number, english: boolean) {
  return new Date(ms).toLocaleString(english ? "en-US" : "ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RoomHistorySheet({
  groupId,
  groupTitle,
  onSave,
  onClose,
}: {
  groupId: number;
  groupTitle: string;
  onSave: (sessionId?: number) => void;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [history, setHistory] = useState<ChatHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const next = await api.chat<ChatHistory>(
        `groups/${groupId}/listen/history?limit=20`,
      );
      setHistory(next);
    } catch (cause) {
      setError(chatError(cause, english));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);
  return (
    <Sheet title={`${t("История комнаты", "Room history")} · ${groupTitle}`} onClose={onClose}>
      <div className="room-history">
        <div className="room-history-toolbar">
          <p className="picker-hint">
            {t(
              "Что слушали вместе: обложки, участники и сохранение сессии в плейлист.",
              "What you listened to together: covers, participants and saving a session as a playlist.",
            )}
          </p>
          <button
            type="button"
            className="icon-button"
            aria-label={t("Обновить", "Refresh")}
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? <LoaderCircle className="spin" size={17} /> : <RefreshCw size={17} />}
          </button>
        </div>
        <Status loading={loading && !history} error={error} />
        {history?.sessions.map((session: ChatSession) => (
          <article className="room-history-card" key={session.id}>
            <header>
              <div>
                <strong>{formatSessionDate(session.startedAt, english)}</strong>
                <small>
                  {session.endedAt
                    ? t("Сессия завершена", "Session ended")
                    : t("Идёт сейчас", "Ongoing")}{" "}
                  · {session.tracks.length} {t("треков", "tracks")}
                </small>
              </div>
              <button
                type="button"
                className="room-history-save"
                onClick={() => onSave(session.id)}
              >
                <Plus size={14} />
                {t("В плейлист", "Save")}
              </button>
            </header>
            <div className="room-history-people">
              {session.participants.map((person) => (
                <span className="room-person" key={person.id}>
                  <Avatar person={person} pixels={60} />
                  {person.username}
                </span>
              ))}
            </div>
            {session.tracks.length ? (
              <div className="room-history-tracks">
                {session.tracks.map((entry, index) => (
                  <div
                    className="room-history-track"
                    key={`${session.id}:${index}:${entry.track.id}`}
                  >
                    {entry.track.artworkUrl ? (
                      <RemoteImage
                        src={entry.track.artworkUrl}
                        className="artwork"
                        pixels={140}
                      />
                    ) : (
                      <span className="artwork image-placeholder">
                        <Music2 size={18} />
                      </span>
                    )}
                    <span>
                      <strong>{entry.track.title}</strong>
                      <small>{entry.track.artist}</small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="picker-hint">
                {t("В этой сессии ещё не было треков.", "No tracks in this session yet.")}
              </p>
            )}
          </article>
        ))}
        {history && !history.sessions.length && !loading && (
          <Empty>
            {t(
              "Пока нет совместных сессий. Добавь первый трек в комнату.",
              "No listening sessions yet. Add the first track to the room.",
            )}
          </Empty>
        )}
      </div>
    </Sheet>
  );
}

export function SaveRoomSheet({
  groupId,
  groupTitle,
  sessionId,
  hasQueue,
  onClose,
}: {
  groupId: number;
  groupTitle: string;
  sessionId?: number;
  hasQueue: boolean;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [title, setTitle] = useState(
    `${t("Совместное прослушивание", "Listening together")} · ${groupTitle}`,
  );
  const [includeQueue, setIncludeQueue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [saved, setSaved] = useState<ChatSavedPlaylist | null>(null);
  const save = async () => {
    if (busy || !title.trim()) return;
    setBusy(true);
    setIssue("");
    try {
      const result = await api.chat<ChatSavedPlaylist>(
        `groups/${groupId}/listen/save`,
        "POST",
        {
          title: title.trim(),
          ...(sessionId ? { sessionId } : {}),
          includeQueue,
        },
      );
      setSaved(result);
      notify(t("Плейлист сохранён в SoundCloud", "Playlist saved to SoundCloud"));
      void refreshLibrary().catch(() => {});
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t("Сохранить комнату в плейлист", "Save room as playlist")} onClose={onClose}>
      <div className="save-room">
        {saved ? (
          <div className="save-room-done">
            <span className="save-room-icon">
              <Check size={24} />
            </span>
            <h3>{saved.title}</h3>
            <p>
              {saved.trackCount} {t("треков сохранено в приватный плейлист SoundCloud", "tracks saved to a private SoundCloud playlist")}
            </p>
            <button className="primary" type="button" onClick={onClose}>
              {t("Готово", "Done")}
            </button>
          </div>
        ) : (
          <>
            <p className="picker-hint">
              {t(
                "Треки сессии попадут в новый приватный плейлист твоего аккаунта SoundCloud.",
                "Session tracks will be saved to a new private playlist in your SoundCloud account.",
              )}
            </p>
            <input
              value={title}
              maxLength={80}
              placeholder={t("Название плейлиста", "Playlist title")}
              aria-label={t("Название плейлиста", "Playlist title")}
              onChange={(event) => setTitle(event.target.value)}
            />
            {hasQueue && (
              <label className="room-check">
                <input
                  type="checkbox"
                  checked={includeQueue}
                  onChange={(event) => setIncludeQueue(event.target.checked)}
                />
                <span>
                  {t(
                    "Добавить треки, оставшиеся в очереди",
                    "Also include tracks still in the queue",
                  )}
                </span>
              </label>
            )}
            {issue && (
              <div className="error-card" role="alert">
                {issue}
              </div>
            )}
            <button
              type="button"
              className="primary save-room-submit"
              disabled={busy || !title.trim()}
              onClick={() => void save()}
            >
              {busy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}
              {t("Сохранить плейлист", "Save playlist")}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function GroupMixSheet({
  groupId,
  groupTitle,
  members,
  room,
  onAdd,
  onClose,
}: {
  groupId: number;
  groupTitle: string;
  members: ChatPerson[];
  room: ChatListenState | null;
  onAdd: (selection: MusicPickerSelection) => Promise<void>;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [mix, setMix] = useState<GroupMix | null>(null);
  const [loadedMembers, setLoadedMembers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [issue, setIssue] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    let alive = true;
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const results = await Promise.allSettled(
          members.map((member) => api.userLikes(member.id, 400)),
        );
        if (!alive) return;
        const sets: GroupLikeSet[] = [];
        results.forEach((result, index) => {
          if (result.status === "fulfilled" && result.value.length)
            sets.push({
              member: {
                id: members[index].id,
                username: members[index].username,
              },
              likes: result.value,
            });
        });
        if (!sets.length) {
          setError(
            t(
              "Не удалось загрузить лайки участников. Возможно, они закрыты в SoundCloud.",
              "Could not load members’ likes. They may be private on SoundCloud.",
            ),
          );
          setLoading(false);
          return;
        }
        const seeds = sharedLikes(sets, 3).map((row) => row.track);
        if (!seeds.length) {
          const seen = new Set<number>();
          for (const set of sets) {
            for (const track of set.likes) {
              if (seen.has(track.id)) continue;
              seen.add(track.id);
              seeds.push(track);
              break;
            }
            if (seeds.length >= 3) break;
          }
        }
        const relatedResults = await Promise.allSettled(
          seeds.map((seed) => api.related(seed.id)),
        );
        if (!alive) return;
        const related = relatedResults
          .filter(
            (result): result is PromiseFulfilledResult<Track[]> =>
              result.status === "fulfilled",
          )
          .map((result) => result.value);
        const disliked = Object.values(
          useCloud.getState().cloud.trackFeedback,
        )
          .filter((row) => row.disliked)
          .map((row) => row.track.id);
        const exclude = new Set<number>([
          ...disliked,
          ...(room?.current ? [room.current.id] : []),
          ...(room?.queue || []).map((item) => item.track.id),
        ]);
        const result = buildGroupMix({
          sets,
          relatedGroups: related,
          excludeIds: exclude,
          limit: 24,
        });
        setLoadedMembers(sets.length);
        setMix(result);
        setLoading(false);
      } catch (cause) {
        if (!alive) return;
        setError(chatError(cause, english));
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // room is only used as the initial exclusion snapshot for this sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  const addTrack = async (track: Track, key?: string) => {
    const busyKey = key || `track:${track.id}`;
    if (adding) return;
    setAdding(busyKey);
    setIssue("");
    try {
      await onAdd(trackSelection(track));
      setAdded((current) => new Set(current).add(track.id));
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setAdding(null);
    }
  };
  const addWave = async () => {
    if (!mix || adding) return;
    const pool: Track[] = [];
    const seen = new Set<number>();
    for (const row of mix.shared.slice(0, 5))
      if (!added.has(row.track.id) && !seen.has(row.track.id)) {
        seen.add(row.track.id);
        pool.push(row.track);
      }
    for (const track of mix.suggestions.slice(0, 7))
      if (!added.has(track.id) && !seen.has(track.id)) {
        seen.add(track.id);
        pool.push(track);
      }
    if (!pool.length) return;
    setAdding("wave");
    setIssue("");
    let count = 0;
    for (const track of pool) {
      try {
        await onAdd(trackSelection(track));
        setAdded((current) => new Set(current).add(track.id));
        count += 1;
      } catch {
        /* Skip unavailable tracks in a batch. */
      }
    }
    setAdding(null);
    if (count)
      notify(
        `${t("Добавлено в общую очередь", "Added to shared queue")}: ${count}`,
      );
    else setIssue(t("Не удалось добавить треки в очередь.", "Could not add tracks to the queue."));
  };
  const rows = (track: Track, badge?: string) => {
    const isAdded = added.has(track.id);
    const key = `track:${track.id}`;
    return (
      <button
        type="button"
        className="picker-row"
        key={track.id}
        disabled={!!adding || isAdded}
        onClick={() => void addTrack(track)}
      >
        {track.artwork_url || track.artwork?.["500x500"] ? (
          <RemoteImage
            src={track.artwork_url || track.artwork?.["500x500"]}
            className="artwork"
            pixels={120}
          />
        ) : (
          <span className="artwork image-placeholder">
            <Music2 size={20} />
          </span>
        )}
        <span className="picker-copy">
          <strong>{track.title}</strong>
          <small>
            {artist(track)}
            {badge ? ` · ${badge}` : ""}
          </small>
        </span>
        <span className={"picker-action " + (isAdded ? "added" : "")}>
          {adding === key ? (
            <LoaderCircle className="spin" size={17} />
          ) : isAdded ? (
            <Check size={17} />
          ) : (
            <Plus size={17} />
          )}
        </span>
      </button>
    );
  };

  return (
    <Sheet title={`${t("Общий вкус", "Group taste")} · ${groupTitle}`} onClose={onClose}>
      <div className="group-mix">
        <p className="picker-hint">
          {t(
            "Смотрим лайки участников: что нравится всем и что может зайти всей группе.",
            "We look at members’ likes: tracks everyone loves and tracks the whole group may enjoy.",
          )}
        </p>
        <Status loading={loading} error={error} />
        {loading && !mix && (
          <div className="group-mix-loading">
            <Sparkles size={18} />
            <span>
              {t(
                "Собираем общие лайки участников…",
                "Collecting members’ shared likes…",
              )}
            </span>
          </div>
        )}
        {mix && (
          <>
            {loadedMembers < members.length && (
              <p className="group-mix-note">
                {t(
                  `Удалось загрузить лайки ${loadedMembers} из ${members.length} участников.`,
                  `Loaded likes for ${loadedMembers} of ${members.length} members.`,
                )}
              </p>
            )}
            {!!mix.topGenres.length && (
              <div className="chips group-mix-genres">
                {mix.topGenres.map((genre) => (
                  <span key={genre}>{genre}</span>
                ))}
              </div>
            )}
            {(mix.shared.length > 0 || mix.suggestions.length > 0) && (
              <button
                type="button"
                className="primary group-mix-wave"
                disabled={!!adding}
                onClick={() => void addWave()}
              >
                {adding === "wave" ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <Sparkles size={17} />
                )}
                {t("Включить общую волну", "Start group wave")}
              </button>
            )}
            {issue && (
              <div className="error-card" role="alert">
                {issue}
              </div>
            )}
            {!!mix.shared.length && (
              <section>
                <div className="share-section-title">
                  {t("Нравится нескольким", "Liked by several")}
                </div>
                <div className="picker-list">
                  {mix.shared.map((row) =>
                    rows(
                      row.track,
                      row.members.length === members.length
                        ? t("всем", "everyone")
                        : `❤ ${row.count}`,
                    ),
                  )}
                </div>
              </section>
            )}
            {!!mix.suggestions.length && (
              <section>
                <div className="share-section-title">
                  {t("Может понравиться всем", "Suggested for the group")}
                </div>
                <div className="picker-list">
                  {mix.suggestions.map((track) => rows(track))}
                </div>
              </section>
            )}
            {!mix.shared.length && !mix.suggestions.length && (
              <Empty>
                {t(
                  "Пока не удалось подобрать общий трек. Добавьте музыку в очередь вручную.",
                  "No group picks yet. Add music to the queue manually.",
                )}
              </Empty>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

export function ActiveHostLabel({
  host,
  hostOnly,
}: {
  host: string;
  hostOnly: boolean;
}) {
  return (
    <span className={"room-host-label " + (hostOnly ? "locked" : "")}>
      {hostOnly ? <Lock size={11} /> : <Crown size={11} />}
      {host}
    </span>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowUp,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Flag,
  Headphones,
  Heart,
  History,
  LoaderCircle,
  Lock,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Settings2,
  SkipForward,
  Sparkles,
  Ticket,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ApiError, api } from "./client";
import { change, useCloud } from "./cloud";
import { useChat, type ActiveThread } from "./chatStore";
import {
  chatTimeLabel,
  conversationCounts,
  conversationPreview,
  conversationTitle,
  conversationsFor,
  type ChatFilter,
} from "./chatHelpers";
import { roomPosition } from "./chatListen";
import { MusicPicker, type MusicPickerSelection } from "./MusicPicker";
import {
  GroupMixSheet,
  InviteSheet,
  JoinInviteSheet,
  RoomHistorySheet,
  RoomManageSheet,
  SaveRoomSheet,
} from "./RoomTools";
import { loadRoomCache, saveRoomCache } from "./roomCache";
import {
  applyLocalPlayback,
  applyLocalQueueAdd,
  applyLocalQueueLike,
  applyLocalQueueVote,
  applyLocalReaction,
  canControlRoom,
  canManageRoom,
  emptyRoom,
  sortRoomQueue,
} from "./roomOptimistic";
import { flushRoomOutbox, queueRoomAction } from "./roomSync";
import { useApp, run, notify } from "./state";
import { play } from "./player";
import {
  RemoteImage,
  Status,
  Empty,
  Sheet,
  TrackList,
  useResource,
  useText,
} from "./ui";
import { formatTime } from "./formatTime";
import {
  chatError,
  messageNonce,
  mergeChatMessages,
  type ChatAttachment,
  type ChatContacts,
  type ChatGroup,
  type ChatInbox,
  type ChatListenReaction,
  type ChatListenState,
  type ChatListenTrack,
  type ChatMessage,
  type ChatPage,
  type ChatPerson,
  type Conversation as ConversationRow,
} from "./chatTypes";

function useEnglish() {
  return useCloud((s) => s.cloud.preferences.language) === "English";
}

function memberLabel(count: number, english: boolean) {
  if (english) return `${count} ${count === 1 ? "member" : "members"}`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word =
    mod10 === 1 && mod100 !== 11
      ? "участник"
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? "участника"
        : "участников";
  return `${count} ${word}`;
}

export function Messages() {
  const t = useText();
  const english = useEnglish();
  const me = useApp((s) => s.me);
  const thread = useChat((s) => s.thread);
  const inviteCode = useChat((s) => s.inviteCode);
  const [revision, setRevision] = useState(0);
  const [people, setPeople] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [peopleQuery, setPeopleQuery] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [issue, setIssue] = useState("");
  const [opening, setOpening] = useState<number | null>(null);
  const inbox = useResource(() => api.chat<ChatInbox>("inbox"), [revision]);
  const contacts = useResource(
    () => api.chat<ChatContacts>("contacts"),
    [revision],
  );
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setRevision((v) => v + 1);
    }, 10000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (me?.id) useChat.getState().setOwner(me.id);
  }, [me?.id]);
  useEffect(() => {
    if (inviteCode) setJoinOpen(true);
  }, [inviteCode]);
  if (thread)
    return (
      <ConversationView
        key={`${thread.kind}:${thread.id}`}
        thread={thread}
        meId={me!.id}
        onClose={() => {
          useChat.getState().closeThread();
          setRevision((v) => v + 1);
        }}
      />
    );
  const conversations = inbox.value?.conversations || [];
  const counts = conversationCounts(conversations);
  const filtered = conversationsFor(conversations, filter, query);
  const meId = me?.id || inbox.value?.meId || 0;
  const directPeers = new Set(
    conversations
      .filter((row) => row.kind !== "group" && row.peer)
      .map((row) => row.peer!.id),
  );
  const contactNeedle = query.trim().toLocaleLowerCase();
  const matchingContacts = contactNeedle
    ? (contacts.value?.contacts || []).filter(
        (person) =>
          !directPeers.has(person.id) &&
          person.username.toLocaleLowerCase().includes(contactNeedle),
      )
    : [];
  const peopleMatches = (contacts.value?.contacts || []).filter((person) =>
    person.username
      .toLocaleLowerCase()
      .includes(peopleQuery.trim().toLocaleLowerCase()),
  );

  const openConversation = (row: ConversationRow) => {
    const group = row.kind === "group";
    useChat.getState().openThread({
      id: row.id,
      kind: group ? "group" : "direct",
      title: conversationTitle(
        row,
        group ? t("Группа", "Group") : t("Диалог", "Conversation"),
      ),
      person: row.peer || null,
    });
  };
  const openPerson = async (person: ChatPerson) => {
    if (opening !== null) return;
    setOpening(person.id);
    setIssue("");
    try {
      const value = await api.chat<{ id: number; peer: ChatPerson }>(
        "threads",
        "POST",
        { peerId: person.id },
      );
      useChat.getState().openThread({
        id: value.id,
        kind: "direct",
        title: value.peer?.username || person.username,
        person: value.peer || person,
      });
      setPeople(false);
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setOpening(null);
    }
  };

  return (
    <>
      <div className="page-heading messages-heading">
        <div>
          <p className="eyebrow">VEIRUNE / TOGETHER</p>
          <h1>{t("Сообщения", "Messages")}</h1>
          <p className="page-subtitle">
            {t(
              "Диалоги, группы и совместное прослушивание",
              "Chats, groups and listening together",
            )}
          </p>
        </div>
        <div className="messages-actions">
          <button
            className="icon-button messages-join-code"
            aria-label={t("Войти по коду приглашения", "Join with an invite code")}
            onClick={() => {
              setIssue("");
              setJoinOpen(true);
            }}
          >
            <Ticket size={19} />
          </button>
          <button
            className="icon-button messages-new-chat"
            aria-label={t("Новый диалог", "New conversation")}
            onClick={() => {
              setIssue("");
              setPeopleQuery("");
              setPeople(true);
            }}
          >
            <Plus />
          </button>
          <button
            className="messages-new-group"
            onClick={() => {
              setIssue("");
              setGroupOpen(true);
            }}
          >
            <Users size={16} />
            {t("Группа", "Group")}
          </button>
        </div>
      </div>
      <div className="search-input messages-search">
        <Search size={18} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            "Найти друга, группу или сообщение…",
            "Find a friend, group or message…",
          )}
          aria-label={t("Поиск по чатам и друзьям", "Search chats and friends")}
          enterKeyHint="search"
        />
        {query && (
          <button
            type="button"
            className="icon-button"
            aria-label={t("Очистить поиск", "Clear search")}
            onClick={() => setQuery("")}
          >
            <X size={17} />
          </button>
        )}
      </div>
      <Status
        loading={inbox.loading && !inbox.value}
        error={inbox.error ? chatError(inbox.error, english) : ""}
      />
      {conversations.length > 0 && (
        <div className="chips chat-filters" role="tablist">
          {(
            [
              ["all", "Все", "All", counts.all],
              ["direct", "Личные", "Direct", counts.direct],
              ["group", "Группы", "Groups", counts.group],
              ["unread", "Непрочитанные", "Unread", counts.unread],
            ] as [ChatFilter, string, string, number][]
          ).map(([key, ru, en, count]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {t(ru, en)}
              {count > 0 && <small>{count}</small>}
            </button>
          ))}
        </div>
      )}
      {!!filtered.length && (
        <div className="conversation-list modern">
          {filtered.map((row) => {
            const group = row.kind === "group";
            const title = conversationTitle(
              row,
              group ? t("Группа", "Group") : t("Диалог", "Conversation"),
            );
            const preview = conversationPreview(
              row,
              meId,
              group
                ? t("Новая группа", "New group")
                : t("Новый диалог", "New conversation"),
            );
            return (
              <button
                key={`${group ? "g" : "d"}:${row.id}`}
                className={row.unread > 0 ? "unread" : ""}
                onClick={() => openConversation(row)}
              >
                <span
                  className={"conversation-avatar " + (group ? "group" : "")}
                >
                  {group ? (
                    <Users size={20} />
                  ) : (
                    <RemoteImage
                      src={row.peer?.avatarUrl}
                      className="avatar"
                      pixels={120}
                    />
                  )}
                </span>
                <span className="conversation-copy">
                  <span className="conversation-top">
                    <strong className="conversation-name">{title}</strong>
                    {row.lastMessage && (
                      <time className="conversation-time">
                        {chatTimeLabel(
                          row.lastMessage.createdAt,
                          Date.now(),
                          english ? "en-US" : "ru-RU",
                        )}
                      </time>
                    )}
                  </span>
                  <span className="conversation-bottom">
                    <small className="conversation-preview">{preview}</small>
                    <span className="conversation-meta">
                      {group && !!row.memberCount && (
                        <small className="group-count">
                          <Users size={11} />
                          {row.memberCount}
                        </small>
                      )}
                      {row.unread > 0 && (
                        <b className="badge">
                          {row.unread > 99 ? "99+" : row.unread}
                        </b>
                      )}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {!!contactNeedle && (
        <section className="chat-search-people">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                {t("ДРУЗЬЯ", "FRIENDS")}
              </span>
              <h2>{t("Найти собеседника", "Find someone")}</h2>
            </div>
          </div>
          <Status
            loading={contacts.loading && !contacts.value}
            error={contacts.error ? chatError(contacts.error, english) : ""}
          />
          {!!matchingContacts.length && (
            <div className="user-list modern">
              {matchingContacts.map((person) => (
                <button
                  key={person.id}
                  disabled={opening !== null}
                  onClick={() => void openPerson(person)}
                >
                  <RemoteImage
                    src={person.avatarUrl}
                    className="avatar"
                    pixels={100}
                  />
                  <span className="user-copy">
                    <strong>{person.username}</strong>
                    <small>{t("Написать в Veirune", "Message on Veirune")}</small>
                  </span>
                  {opening === person.id ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Send size={16} />
                  )}
                </button>
              ))}
            </div>
          )}
          {!contacts.loading && !contacts.error && !matchingContacts.length && (
            <p className="picker-hint">
              {t(
                "Среди друзей ничего не нашлось. Возможно, диалог уже есть в списке выше.",
                "No friends matched. The conversation may already be in the list above.",
              )}
            </p>
          )}
        </section>
      )}
      {inbox.value && !filtered.length && !contactNeedle && (
        <div className="messages-empty">
          <span className="messages-empty-icon">
            <MessageCircle size={28} />
          </span>
          <Empty>
            {conversations.length
              ? t(
                  "В этом фильтре пока нет диалогов.",
                  "No conversations match this filter yet.",
                )
              : t(
                  "Пока нет диалогов. Напиши другу или создай группу, чтобы слушать музыку вместе.",
                  "No chats yet. Message a friend or create a group to listen together.",
                )}
          </Empty>
          {!conversations.length && (
            <div className="messages-empty-actions">
              <button onClick={() => setPeople(true)}>
                <Send size={15} />
                {t("Написать другу", "Message a friend")}
              </button>
              <button className="primary" onClick={() => setGroupOpen(true)}>
                <Users size={15} />
                {t("Создать группу", "Create a group")}
              </button>
            </div>
          )}
        </div>
      )}
      {issue && !people && !groupOpen && (
        <div className="error-card" role="alert">
          {issue}
        </div>
      )}
      {people && (
        <Sheet
          title={t("Новый диалог", "New conversation")}
          onClose={() => setPeople(false)}
        >
          <div className="search-input picker-search">
            <Search size={18} />
            <input
              value={peopleQuery}
              onChange={(event) => setPeopleQuery(event.target.value)}
              placeholder={t("Найти друга…", "Find a friend…")}
              aria-label={t("Поиск друзей", "Search friends")}
              enterKeyHint="search"
            />
          </div>
          <Status
            loading={contacts.loading && !contacts.value}
            error={contacts.error ? chatError(contacts.error, english) : ""}
          />
          <div className="user-list modern">
            {peopleMatches.map((person) => (
              <button
                key={person.id}
                disabled={opening !== null}
                onClick={() => void openPerson(person)}
              >
                <RemoteImage
                  src={person.avatarUrl}
                  className="avatar"
                  pixels={100}
                />
                <span className="user-copy">
                  <strong>{person.username}</strong>
                  <small>{t("Личный диалог", "Direct chat")}</small>
                </span>
                {opening === person.id ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <MessageCircle size={17} />
                )}
              </button>
            ))}
          </div>
          {!contacts.loading &&
            !contacts.error &&
            !peopleMatches.length && (
              <Empty>
                {t(
                  "Здесь появятся взаимные подписчики, которые пользуются Veirune.",
                  "Your mutual followers who use Veirune will appear here.",
                )}
              </Empty>
            )}
          {contacts.value?.degraded && (
            <p className="picker-hint">
              {t(
                "Часть друзей не удалось проверить. Попробуй обновить позже.",
                "Some friends could not be checked. Try refreshing later.",
              )}
            </p>
          )}
          {issue && (
            <div className="error-card" role="alert">
              {issue}
            </div>
          )}
        </Sheet>
      )}
      {groupOpen && (
        <GroupCreator
          contacts={contacts.value}
          loading={contacts.loading}
          error={contacts.error ? chatError(contacts.error, english) : ""}
          onClose={() => setGroupOpen(false)}
          onCreated={(group) => {
            setGroupOpen(false);
            useChat.getState().openThread({
              id: group.id,
              kind: "group",
              title: group.title,
              group,
            });
          }}
        />
      )}
      {joinOpen && (
        <JoinInviteSheet
          initialCode={inviteCode || ""}
          onClose={() => {
            setJoinOpen(false);
            useChat.getState().setInviteCode(null);
          }}
          onJoined={(group) => {
            setJoinOpen(false);
            useChat.getState().setInviteCode(null);
            useChat.getState().openThread({
              id: group.id,
              kind: "group",
              title: group.title,
              group,
            });
          }}
        />
      )}
    </>
  );
}

function GroupCreator({
  contacts,
  loading,
  error,
  onClose,
  onCreated,
}: {
  contacts?: ChatContacts;
  loading: boolean;
  error: string;
  onClose: () => void;
  onCreated: (group: ChatGroup) => void;
}) {
  const t = useText();
  const english = useEnglish();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const toggle = (id: number) => {
    if (selected.includes(id)) {
      setSelected((list) => list.filter((value) => value !== id));
      setIssue("");
      return;
    }
    if (selected.length >= 9) {
      setIssue(
        t(
          "В группу можно добавить не более 9 друзей.",
          "A group can include up to 9 friends.",
        ),
      );
      return;
    }
    setIssue("");
    setSelected((list) => [...list, id]);
  };
  const create = async () => {
    if (busy) return;
    if (!name.trim() || !selected.length) {
      setIssue(
        t(
          "Введи название и выбери хотя бы одного друга.",
          "Enter a name and choose at least one friend.",
        ),
      );
      return;
    }
    setBusy(true);
    setIssue("");
    try {
      const group = await api.chat<ChatGroup>("groups", "POST", {
        name: name.trim(),
        memberIds: selected,
      });
      notify(t("Группа создана", "Group created"));
      onCreated(group);
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setBusy(false);
    }
  };
  const rows = contacts?.contacts || [];
  return (
    <Sheet title={t("Новая группа", "New group")} onClose={onClose}>
      <form
        className="group-form"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <p className="picker-hint">
          {t(
            "Создай группу с друзьями и слушайте музыку вместе в общей комнате.",
            "Create a group with friends and listen together in a shared room.",
          )}
        </p>
        <input
          value={name}
          maxLength={80}
          placeholder={t("Название группы…", "Group name…")}
          aria-label={t("Название группы", "Group name")}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="group-members-head">
          <span>{t("Участники", "Members")}</span>
          <small>
            {selected.length
              ? `${t("выбрано", "selected")}: ${selected.length}`
              : t("выбери друзей", "choose friends")}
          </small>
        </div>
        <Status loading={loading && !contacts} error={error} />
        <div className="group-members">
          {rows.map((person) => {
            const active = selected.includes(person.id);
            return (
              <label
                key={person.id}
                className={"group-member " + (active ? "selected" : "")}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggle(person.id)}
                />
                <RemoteImage
                  src={person.avatarUrl}
                  className="avatar"
                  pixels={100}
                />
                <span>{person.username}</span>
                <span className="check">
                  <Check size={15} />
                </span>
              </label>
            );
          })}
        </div>
        {!loading && !error && !rows.length && (
          <Empty>
            {t(
              "Пока нет друзей, которых можно добавить в группу.",
              "There are no friends to add to a group yet.",
            )}
          </Empty>
        )}
        {issue && (
          <div className="error-card" role="alert">
            {issue}
          </div>
        )}
        <div className="group-form-actions">
          <button type="button" onClick={onClose}>
            {t("Отмена", "Cancel")}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={busy || !name.trim() || !selected.length}
          >
            {busy ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Users size={16} />
            )}
            {t("Создать группу", "Create group")}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function ConversationView({
  thread,
  meId,
  onClose,
}: {
  thread: ActiveThread;
  meId: number;
  onClose: () => void;
}) {
  const t = useText();
  const english = useEnglish();
  const profile = useApp((s) => s.me);
  const isGroup = thread.kind === "group";
  const base = `${isGroup ? "groups" : "threads"}/${thread.id}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<MusicPickerSelection | null>(
    null,
  );
  const [pending, setPending] = useState<{
    text: string;
    nonce: string;
    attachment: { kind: string; id: number } | null;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [canSend, setCanSend] = useState(true);
  const [more, setMore] = useState(false);
  const [actions, setActions] = useState(false);
  const [members, setMembers] = useState(false);
  const [leave, setLeave] = useState(false);
  const [attach, setAttach] = useState(false);
  const [actionIssue, setActionIssue] = useState("");
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [peer, setPeer] = useState<ChatPerson | null>(thread.person || null);
  const [group, setGroup] = useState<ChatGroup | null>(thread.group || null);
  const input = useRef<HTMLTextAreaElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);
  const alive = useRef(true);
  const loadingRef = useRef(false);

  const load = async (before = 0) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const initial = lastId.current === 0;
    try {
      const data = await api.chat<ChatPage>(
        `${base}/messages?${before ? "before=" + before : "after=" + lastId.current}`,
      );
      if (!alive.current) return;
      setMessages((current) => mergeChatMessages(current, data.messages));
      if (initial || before) setMore(data.hasMore);
      setCanSend(data.canSend);
      if (data.kind === "group" && data.group) setGroup(data.group);
      if (data.peer) setPeer(data.peer);
      if (data.messages.length && !before) {
        const through = Math.max(
          lastId.current,
          ...data.messages.map((message) => message.id),
        );
        lastId.current = through;
        void api.chat(`${base}/read`, "POST", { through }).catch(() => {});
      }
      setError("");
    } catch (cause) {
      if (alive.current) setError(chatError(cause, english));
    } finally {
      loadingRef.current = false;
      if (alive.current) setLoading(false);
    }
  };

  useEffect(() => {
    alive.current = true;
    lastId.current = 0;
    setMessages([]);
    setLoading(true);
    void load();
    const focus = !isGroup
      ? setTimeout(() => input.current?.focus(), 150)
      : undefined;
    const timer = setInterval(
      () => {
        if (!document.hidden) void load();
      },
      isGroup ? 3500 : 4000,
    );
    return () => {
      alive.current = false;
      if (focus) clearTimeout(focus);
      clearInterval(timer);
    };
    // Conversation is keyed by kind:id, so the session bindings stay fixed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.id, thread.kind]);

  useEffect(() => {
    tail.current?.scrollIntoView({ block: "end" });
  }, [messages[messages.length - 1]?.id]);

  const deliver = async (
    payload: {
      text: string;
      nonce: string;
      attachment: { kind: string; id: number } | null;
    },
    rememberDraft: boolean,
  ) => {
    if (!canSend || sending) return;
    setSending(true);
    setError("");
    if (rememberDraft) setPending(payload);
    try {
      const received = await api.chat<ChatMessage>(
        `${base}/messages`,
        "POST",
        payload,
      );
      if (!alive.current) return;
      setMessages((current) => mergeChatMessages(current, [received]));
      if (rememberDraft) {
        setText("");
        setAttachment(null);
      }
      setPending(null);
      setError("");
      input.current?.focus();
    } catch (cause) {
      if (alive.current) setError(chatError(cause, english));
    } finally {
      if (alive.current) setSending(false);
    }
  };

  const send = () => {
    const attachmentPayload = attachment
      ? { kind: attachment.kind, id: attachment.id }
      : null;
    if (!canSend || sending || (!text.trim() && !attachmentPayload)) return;
    void deliver(
      {
        text: text.trim(),
        nonce: messageNonce(),
        attachment: attachmentPayload,
      },
      true,
    );
  };

  const playAttachment = async (item: ChatAttachment, key: number) => {
    if (playingId !== null) return;
    setPlayingId(key);
    try {
      if (item.kind === "track") await play([await api.track(item.id)]);
      else {
        const list = await api.playlist(item.id);
        await play(list.tracks || []);
      }
    } catch (cause) {
      notify(chatError(cause, english));
    } finally {
      if (alive.current) setPlayingId(null);
    }
  };

  const archive = async () => {
    setActionIssue("");
    try {
      await api.chat(`${base}/archive`, "POST", {});
      setActions(false);
      onClose();
    } catch (cause) {
      setActionIssue(chatError(cause, english));
    }
  };
  const block = async () => {
    const peerId = peer?.id || thread.person?.id;
    if (!peerId) return;
    setActionIssue("");
    try {
      await api.chat("block", "POST", { peerId, blocked: true });
      setActions(false);
      notify(t("Пользователь заблокирован", "User blocked"));
      onClose();
    } catch (cause) {
      setActionIssue(chatError(cause, english));
    }
  };
  const report = async () => {
    setActionIssue("");
    try {
      await api.chat(`${base}/report`, "POST", { reason: "spam" });
      notify(t("Жалоба отправлена", "Report sent"));
      setActions(false);
      onClose();
    } catch (cause) {
      setActionIssue(chatError(cause, english));
    }
  };
  const leaveGroup = async () => {
    if (!isGroup) return;
    setActionIssue("");
    try {
      await api.chat(`${base}/leave`, "POST", {});
      const chat = useChat.getState();
      if (chat.listenGroupId === thread.id) chat.setListenGroup(null);
      if (chat.listenIgnoredGroupId === thread.id)
        chat.setListenIgnoredGroup(null);
      setLeave(false);
      notify(t("Ты вышел из группы", "You left the group"));
      onClose();
    } catch (cause) {
      setActionIssue(chatError(cause, english));
    }
  };

  const groupTitle = group?.title || thread.title || t("Группа", "Group");
  const title = isGroup
    ? groupTitle
    : peer?.username || thread.title || t("Диалог", "Conversation");
  const subtitle = isGroup
    ? memberLabel(group?.memberCount || 0, english)
    : t("Личный диалог", "Direct chat");

  return (
    <div className="chat-screen">
      <header className="chat-heading">
        <button
          className="icon-button"
          aria-label={t("Назад", "Back")}
          onClick={onClose}
        >
          <ArrowLeft />
        </button>
        {isGroup ? (
          <span className="chat-avatar group">
            <Users size={19} />
          </span>
        ) : (
          <RemoteImage src={peer?.avatarUrl} className="avatar" pixels={120} />
        )}
        <span className="chat-heading-copy">
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </span>
        <button
          className="icon-button"
          aria-label={t("Действия", "Actions")}
          onClick={() => {
            setActionIssue("");
            setActions(true);
          }}
        >
          <MoreHorizontal />
        </button>
      </header>
      {isGroup && (
        <GroupListen
          key={thread.id}
          groupId={thread.id}
          group={group}
          groupTitle={groupTitle}
          members={group?.members || []}
          english={english}
          me={{
            id: meId,
            username: profile?.username || "You",
            avatarUrl: profile?.avatar_url || null,
            permalinkUrl: profile?.permalink_url || null,
          }}
        />
      )}
      <div className="chat-messages">
        {loading && !messages.length && (
          <div
            className="skeleton"
            aria-label={t("Загрузка сообщений", "Loading messages")}
          />
        )}
        {more && (
          <button
            className="text-button chat-more"
            onClick={() => void load(messages[0]?.id)}
          >
            {t("Предыдущие сообщения", "Older messages")}
          </button>
        )}
        {!loading && !messages.length && !error && (
          <div className="chat-empty-thread">
            <Headphones size={26} />
            <p>
              {isGroup
                ? t(
                    "Начни разговор или добавь трек в общую очередь — группа услышит его одновременно.",
                    "Start the conversation or add a track to the shared queue — everyone will hear it together.",
                  )
                : t(
                    "Начни разговор или прикрепи трек из поиска, лайков или плейлистов.",
                    "Start the conversation or attach a track from search, likes or playlists.",
                  )}
            </p>
          </div>
        )}
        {messages.map((message) => {
          const mine = message.senderId === meId;
          const senderName =
            isGroup && !mine ? message.sender?.username || null : null;
          const senderAvatar =
            isGroup && !mine ? message.sender?.avatarUrl || null : null;
          return (
            <div
              key={message.id}
              className={"chat-message-row " + (mine ? "mine" : "")}
            >
              {isGroup &&
                !mine &&
                (senderAvatar ? (
                  <RemoteImage
                    src={senderAvatar}
                    className="chat-message-avatar"
                    pixels={80}
                  />
                ) : (
                  <span className="chat-message-avatar placeholder">
                    {(senderName || "?").slice(0, 1).toUpperCase()}
                  </span>
                ))}
              <div className="chat-message-stack">
                {senderName && (
                  <span className="chat-sender-name">{senderName}</span>
                )}
                <div className={"message-bubble " + (mine ? "mine" : "")}>
                  {!!message.text && <p>{message.text}</p>}
                  {message.attachment && (
                    <button
                      className="message-music"
                      disabled={playingId !== null}
                      onClick={() =>
                        void playAttachment(message.attachment!, message.id)
                      }
                    >
                      {message.attachment.artworkUrl ? (
                        <RemoteImage
                          src={message.attachment.artworkUrl}
                          className="message-music-art"
                          pixels={100}
                        />
                      ) : (
                        <span className="message-music-art image-placeholder">
                          <Music2 size={18} />
                        </span>
                      )}
                      <span className="message-music-copy">
                        <small>
                          {message.attachment.kind === "track"
                            ? t("ТРЕК", "TRACK")
                            : message.attachment.album
                              ? t("АЛЬБОМ", "ALBUM")
                              : t("ПЛЕЙЛИСТ", "PLAYLIST")}
                        </small>
                        <strong>{message.attachment.title}</strong>
                        <small>{message.attachment.artist}</small>
                      </span>
                      <span className="message-music-play">
                        {playingId === message.id ? (
                          <LoaderCircle className="spin" size={16} />
                        ) : (
                          <Play size={16} fill="currentColor" />
                        )}
                      </span>
                    </button>
                  )}
                  <time>
                    {new Date(message.createdAt).toLocaleTimeString(
                      english ? "en-US" : "ru-RU",
                      { hour: "2-digit", minute: "2-digit" },
                    )}
                  </time>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={tail} />
      </div>
      {!canSend && (
        <p className="chat-disabled-note">
          {t(
            "Сейчас нельзя отправлять сообщения в этот диалог.",
            "You cannot send messages here right now.",
          )}
        </p>
      )}
      {attachment && (
        <div className="chat-pending">
          {attachment.artworkUrl ? (
            <RemoteImage
              src={attachment.artworkUrl}
              className="artwork"
              pixels={90}
            />
          ) : (
            <span className="artwork image-placeholder">
              <Music2 size={18} />
            </span>
          )}
          <span className="chat-pending-copy">
            <small>
              {attachment.kind === "track"
                ? t("Трек", "Track")
                : t("Плейлист", "Playlist")}
            </small>
            <strong>{attachment.title}</strong>
          </span>
          <button
            className="icon-button"
            aria-label={t("Убрать вложение", "Remove attachment")}
            onClick={() => setAttachment(null)}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {error && (
        <div className="error-card" role="alert">
          {error}
          {pending ? (
            <button disabled={sending} onClick={() => void deliver(pending, false)}>
              {t("Повторить отправку", "Retry sending")}
            </button>
          ) : (
            <button disabled={loadingRef.current} onClick={() => void load()}>
              {t("Повторить", "Retry")}
            </button>
          )}
        </div>
      )}
      <form
        className="chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <button
          type="button"
          className="icon-button"
          disabled={!canSend}
          aria-label={t("Прикрепить музыку", "Attach music")}
          onClick={() => setAttach(true)}
        >
          <Plus />
        </button>
        <textarea
          aria-label={t("Сообщение", "Message")}
          ref={input}
          value={text}
          maxLength={4000}
          onChange={(event) => setText(event.target.value)}
          placeholder={
            isGroup
              ? t("Напиши группе…", "Message the group…")
              : t("Напиши сообщение…", "Write a message…")
          }
          disabled={!canSend}
          rows={1}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              send();
            }
          }}
        />
        <button
          className="icon-button send-button"
          disabled={
            !canSend ||
            sending ||
            (!text.trim() && !attachment)
          }
          aria-label={t("Отправить", "Send")}
        >
          {sending ? (
            <LoaderCircle className="spin" size={20} />
          ) : (
            <Send size={22} />
          )}
        </button>
      </form>
      {attach && (
        <MusicPicker
          mode="message"
          onClose={() => setAttach(false)}
          onSelect={(selection) => {
            setAttachment(selection);
            setAttach(false);
            setTimeout(() => input.current?.focus(), 80);
          }}
        />
      )}
      {actions && (
        <Sheet title={title} onClose={() => setActions(false)}>
          <div className="menu-list">
            {isGroup ? (
              <>
                <button
                  onClick={() => {
                    setActions(false);
                    setMembers(true);
                  }}
                >
                  <Users />
                  {t("Участники группы", "Group members")}
                  <small>{group?.memberCount || 0}</small>
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    setActions(false);
                    setActionIssue("");
                    setLeave(true);
                  }}
                >
                  <LogOut />
                  {t("Выйти из группы", "Leave group")}
                </button>
              </>
            ) : (
              <>
                <button onClick={() => void archive()}>
                  <Archive />
                  {t("Архивировать диалог", "Archive conversation")}
                </button>
                <button className="danger" onClick={() => void block()}>
                  <Ban />
                  {t("Заблокировать", "Block")}
                </button>
                <button className="danger" onClick={() => void report()}>
                  <Flag />
                  {t("Пожаловаться", "Report")}
                </button>
              </>
            )}
          </div>
          {actionIssue && (
            <div className="error-card" role="alert">
              {actionIssue}
            </div>
          )}
        </Sheet>
      )}
      {members && (
        <Sheet
          title={t("Участники группы", "Group members")}
          onClose={() => setMembers(false)}
        >
          <div className="members-list">
            {(group?.members || []).map((person) => (
              <div key={person.id} className="member-row">
                <RemoteImage
                  src={person.avatarUrl}
                  className="avatar"
                  pixels={100}
                />
                <span className="user-copy">
                  <strong>{person.username}</strong>
                  {group?.ownerId === person.id && (
                    <small>
                      {t("Создатель группы", "Group creator")}
                    </small>
                  )}
                </span>
                {person.id === meId && (
                  <span className="member-badge">{t("Ты", "You")}</span>
                )}
              </div>
            ))}
          </div>
          {!group?.members?.length && (
            <Empty>
              {t(
                "Список участников обновится при следующей загрузке сообщений.",
                "The member list will update on the next message refresh.",
              )}
            </Empty>
          )}
        </Sheet>
      )}
      {leave && (
        <Sheet
          title={t("Выйти из группы?", "Leave group?")}
          onClose={() => setLeave(false)}
        >
          <p className="picker-hint">
            {t(
              "История группы останется у остальных участников, а общая комната перестанет быть тебе доступна.",
              "The group history stays with the other members and the shared room will no longer be available to you.",
            )}
          </p>
          {actionIssue && (
            <div className="error-card" role="alert">
              {actionIssue}
            </div>
          )}
          <div className="confirm-actions">
            <button onClick={() => setLeave(false)}>
              {t("Остаться", "Stay")}
            </button>
            <button className="danger" onClick={() => void leaveGroup()}>
              <LogOut size={15} />
              {t("Выйти", "Leave")}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function selectionTrack(selection: MusicPickerSelection): ChatListenTrack {
  return {
    id: selection.id,
    kind: "track",
    title: selection.title,
    artist: selection.artist || "",
    url: selection.url || "",
    artworkUrl: selection.artworkUrl || null,
    album: false,
    durationMs: selection.durationMs || 0,
  };
}

function isNetworkFailure(cause: unknown) {
  return !(cause instanceof ApiError) || cause.status >= 500;
}

function GroupListen({
  groupId,
  group,
  groupTitle,
  members,
  english,
  me,
}: {
  groupId: number;
  group: ChatGroup | null;
  groupTitle: string;
  members: ChatPerson[];
  english: boolean;
  me: ChatPerson;
}) {
  const t = useText();
  const [room, setRoom] = useState<ChatListenState | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [sheet, setSheet] = useState<
    null | "picker" | "manage" | "invite" | "history" | "save" | "mix"
  >(null);
  const [saveSessionId, setSaveSessionId] = useState<number | undefined>(
    undefined,
  );
  const [seek, setSeek] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [comment, setComment] = useState("");
  const [reactionBusy, setReactionBusy] = useState(false);
  const [itemBusy, setItemBusy] = useState<string | null>(null);
  const [trackComments, setTrackComments] = useState<ChatListenReaction[]>([]);
  const alive = useRef(true);
  const loadingRef = useRef(false);
  const listenGroupId = useChat((s) => s.listenGroupId);
  const ignored = useChat((s) => s.listenIgnoredGroupId);

  const publish = (next: ChatListenState) => {
    if (!alive.current) return;
    setRoom(next);
    saveRoomCache(groupId, next);
    window.dispatchEvent(new CustomEvent("veirune:room", { detail: next }));
  };
  const currentRoom = (at = Date.now()) =>
    room ??
    loadRoomCache(groupId) ??
    emptyRoom(groupId, group?.ownerId || me.id, group?.ownerId || me.id, at);

  useEffect(() => {
    alive.current = true;
    const load = async () => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false)
          throw new TypeError("offline");
        await flushRoomOutbox(groupId).catch(() => false);
        const next = await api.chat<ChatListenState>(
          `groups/${groupId}/listen`,
        );
        if (!alive.current) return;
        setRoom(next);
        saveRoomCache(groupId, next);
        setNow(Date.now());
        setError("");
        setOffline(false);
      } catch (cause) {
        if (!alive.current) return;
        if (isNetworkFailure(cause)) {
          const cached = loadRoomCache(groupId);
          if (cached) setRoom(cached);
          else
            setRoom((previous) =>
              previous ??
              emptyRoom(
                groupId,
                group?.ownerId || me.id,
                group?.ownerId || me.id,
              ),
            );
          setOffline(true);
          setError("");
        } else {
          setError(chatError(cause, english));
        }
      } finally {
        loadingRef.current = false;
      }
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 1500);
    const online = () => {
      loadingRef.current = false;
      void load();
    };
    window.addEventListener("online", online);
    return () => {
      alive.current = false;
      clearInterval(timer);
      window.removeEventListener("online", online);
    };
    // Refresh captures the current group; room helpers use refs/callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, english]);

  useEffect(() => {
    const chat = useChat.getState();
    if (room?.active && ignored !== groupId && listenGroupId !== groupId) {
      chat.setListenGroup(groupId, groupTitle);
    } else if (
      listenGroupId === groupId &&
      groupTitle &&
      chat.listenGroupTitle !== groupTitle
    ) {
      chat.setListenGroup(groupId, groupTitle);
    }
  }, [room?.active, ignored, listenGroupId, groupId, groupTitle]);

  useEffect(() => {
    if (!room?.isPlaying && !room?.reactions.length) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [room?.isPlaying, room?.revision, room?.reactions.length]);

  useEffect(() => {
    const trackId = room?.current?.id;
    if (!trackId) {
      setTrackComments([]);
      return;
    }
    let active = true;
    const load = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setTrackComments(
          (room?.reactions || []).filter((row) => row.trackId === trackId),
        );
        return;
      }
      try {
        const result = await api.chat<{ reactions: ChatListenReaction[] }>(
          `groups/${groupId}/listen/reactions?trackId=${trackId}&limit=100`,
        );
        if (active) setTrackComments(result.reactions);
      } catch {
        if (active)
          setTrackComments(
            (room?.reactions || []).filter((row) => row.trackId === trackId),
          );
      }
    };
    void load();
    return () => {
      active = false;
    };
    // Refresh comments when the track or reaction list changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, room?.current?.id, room?.reactions.length]);

  const canControl = room ? canControlRoom(room, me.id) : true;
  const canManage = room ? canManageRoom(room, me.id) : false;
  const current = room?.current || null;
  const active = !!room?.active;
  const connected = listenGroupId === groupId;
  const duration = current?.durationMs || 0;
  const live = room ? roomPosition(room, now) : 0;
  const hostName =
    room?.controller?.username ||
    members.find((person) => person.id === room?.controllerId)?.username ||
    t("Создатель группы", "Group creator");

  const action = async (
    name: "play" | "pause" | "seek" | "next" | "jump",
    extra: Record<string, unknown> = {},
  ) => {
    if (busy) return;
    if (room && !canControlRoom(room, me.id)) {
      setIssue(chatError("host_only", english));
      return;
    }
    if (room?.seekLocked && name === "seek") {
      setIssue(chatError("seek_locked", english));
      return;
    }
    setBusy(true);
    setIssue("");
    const at = Date.now();
    const optimistic = applyLocalPlayback(currentRoom(at), name, at, {
      positionMs:
        typeof extra.positionMs === "number" ? extra.positionMs : undefined,
      itemId: typeof extra.itemId === "number" ? extra.itemId : undefined,
    });
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false)
        throw new TypeError("offline");
      const next = await api.chat<ChatListenState>(
        `groups/${groupId}/listen/playback`,
        "POST",
        { action: name, ...extra },
      );
      if (!alive.current) return;
      publish(next);
      setNow(Date.now());
      setSeek(null);
      setOffline(false);
    } catch (cause) {
      if (!alive.current) return;
      if (isNetworkFailure(cause)) {
        queueRoomAction(groupId, `groups/${groupId}/listen/playback`, {
          action: name,
          ...extra,
        });
        publish(optimistic);
        setNow(at);
        setSeek(null);
        setOffline(true);
      } else {
        setIssue(chatError(cause, english));
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const updateSettings = async (patch: {
    hostOnly?: boolean;
    seekLocked?: boolean;
  }) => {
    const next = await api.chat<ChatListenState>(
      `groups/${groupId}/listen/settings`,
      "POST",
      patch,
    );
    if (alive.current) {
      publish(next);
      setNow(Date.now());
      setOffline(false);
    }
    return next;
  };
  const transferHost = async (userId: number) => {
    const next = await api.chat<ChatListenState>(
      `groups/${groupId}/listen/host`,
      "POST",
      { userId },
    );
    if (alive.current) {
      publish(next);
      setNow(Date.now());
      setOffline(false);
    }
    return next;
  };

  const addToQueue = async (selection: MusicPickerSelection) => {
    if (selection.kind === "track") {
      const at = Date.now();
      const optimistic = applyLocalQueueAdd(
        currentRoom(at),
        selectionTrack(selection),
        me,
        at,
      );
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false)
          throw new TypeError("offline");
        const next = await api.chat<ChatListenState>(
          `groups/${groupId}/listen/queue`,
          "POST",
          { trackId: selection.id },
        );
        if (!alive.current) return;
        publish(next);
        setNow(Date.now());
        setOffline(false);
      } catch (cause) {
        if (!alive.current) return;
        if (isNetworkFailure(cause)) {
          queueRoomAction(groupId, `groups/${groupId}/listen/queue`, {
            trackId: selection.id,
          });
          publish(optimistic);
          setNow(at);
          setOffline(true);
          return;
        }
        throw cause;
      }
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      throw new TypeError("offline");
    const list = await api.playlist(selection.id);
    const tracks = (list.tracks || []).slice(0, 30);
    if (!tracks.length) throw Error("queue_empty");
    let added = 0;
    let skipped = 0;
    for (const track of tracks) {
      try {
        const next = await api.chat<ChatListenState>(
          `groups/${groupId}/listen/queue`,
          "POST",
          { trackId: track.id },
        );
        if (alive.current) {
          publish(next);
          setNow(Date.now());
        }
        added += 1;
      } catch (cause) {
        if (isNetworkFailure(cause)) {
          skipped += tracks.length - added - skipped;
          break;
        }
        skipped += 1;
      }
    }
    if (!added) throw Error("queue_failed");
    if (skipped)
      notify(
        `${t("Добавлено", "Added")}: ${added} · ${t("пропущено", "skipped")}: ${skipped}`,
      );
    else
      notify(
        `${t("Добавлено в общую очередь", "Added to shared queue")}: ${added}`,
      );
  };

  const toggleQueue = async (
    item: ChatListenState["queue"][number],
    kind: "vote" | "like",
  ) => {
    if (!room || item.id < 0 || itemBusy) return;
    const key = `${kind}:${item.id}`;
    const activeValue = kind === "vote" ? !item.voted : !item.liked;
    const before = room;
    const optimistic =
      kind === "vote"
        ? applyLocalQueueVote(room, item.id, activeValue)
        : applyLocalQueueLike(room, item.id, activeValue);
    setRoom(optimistic);
    setItemBusy(key);
    setIssue("");
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false)
        throw new TypeError("offline");
      const next = await api.chat<ChatListenState>(
        `groups/${groupId}/listen/queue/${item.id}/${kind}`,
        "POST",
        { active: activeValue },
      );
      if (!alive.current) return;
      publish(next);
      setOffline(false);
    } catch (cause) {
      if (!alive.current) return;
      if (isNetworkFailure(cause)) {
        queueRoomAction(
          groupId,
          `groups/${groupId}/listen/queue/${item.id}/${kind}`,
          { active: activeValue },
        );
        saveRoomCache(groupId, optimistic);
        setOffline(true);
      } else {
        setRoom(before);
        saveRoomCache(groupId, before);
        setIssue(chatError(cause, english));
      }
    } finally {
      if (alive.current) setItemBusy(null);
    }
  };

  const sendReaction = async (emoji?: string, text?: string) => {
    if (reactionBusy) return;
    const trimmed = text?.trim();
    if (!emoji && !trimmed) return;
    const at = Date.now();
    const base = currentRoom(at);
    const positionMs =
      !emoji && trimmed && base.current
        ? Math.round(roomPosition(base, at))
        : undefined;
    const payload: Record<string, unknown> = emoji
      ? { emoji }
      : {
          text: trimmed,
          ...(positionMs !== undefined ? { positionMs } : {}),
        };
    const optimistic: ChatListenReaction = {
      id: -at,
      groupId,
      userId: me.id,
      user: me,
      emoji: emoji ?? null,
      text: emoji ? null : trimmed || null,
      positionMs: positionMs ?? null,
      trackId: base.current?.id ?? null,
      createdAt: at,
    };
    setReactionBusy(true);
    setIssue("");
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false)
        throw new TypeError("offline");
      const created = await api.chat<ChatListenReaction>(
        `groups/${groupId}/listen/reactions`,
        "POST",
        payload,
      );
      if (!alive.current) return;
      publish(applyLocalReaction(room ?? base, created));
      setNow(Date.now());
      setOffline(false);
      setComment("");
    } catch (cause) {
      if (!alive.current) return;
      if (isNetworkFailure(cause)) {
        queueRoomAction(groupId, `groups/${groupId}/listen/reactions`, payload);
        publish(applyLocalReaction(room ?? base, optimistic));
        setNow(at);
        setOffline(true);
        setComment("");
      } else {
        setIssue(chatError(cause, english));
      }
    } finally {
      if (alive.current) setReactionBusy(false);
    }
  };

  const commentMap = new Map<number, ChatListenReaction>();
  for (const row of trackComments) commentMap.set(row.id, row);
  for (const row of room?.reactions || [])
    if (row.trackId === current?.id) commentMap.set(row.id, row);
  const shownComments = [...commentMap.values()]
    .filter((row) => row.positionMs != null || row.text)
    .sort((a, b) => (a.positionMs ?? 0) - (b.positionMs ?? 0) || a.id - b.id)
    .slice(-30);
  const floating = (room?.reactions || [])
    .filter(
      (row) =>
        row.createdAt <= now + 4000 && now - row.createdAt < 8000,
    )
    .slice(-5);

  return (
    <>
      <section
        className={
          "chat-listen" +
          (open ? " is-open" : "") +
          (active && connected ? " is-live" : "") +
          (offline ? " is-offline" : "")
        }
      >
        <button
          type="button"
          className="chat-listen-bar"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          <span
            className={
              "chat-listen-icon " + (active && connected ? "is-live" : "")
            }
          >
            <Headphones size={17} />
          </span>
          <span className="chat-listen-summary">
            <strong>
              {active
                ? t("Слушаем вместе", "Listening together")
                : t("Слушать вместе", "Listen together")}
            </strong>
            <small>
              {error
                ? t(
                    "Комната временно недоступна",
                    "The listening room is unavailable",
                  )
                : offline
                  ? t(
                      "Нет сети · сохранённая очередь",
                      "Offline · cached queue",
                    )
                  : current
                    ? `${current.title} · ${current.artist}`
                    : room?.queue.length
                      ? t(
                          "В очереди уже есть треки",
                          "Tracks are waiting in the queue",
                        )
                      : t(
                          "Общая очередь и синхронный плеер для группы",
                          "Shared queue and synced player for the group",
                        )}
            </small>
          </span>
          {(active || offline) && (
            <span
              className={
                "chat-listen-live" + (offline ? " offline" : "")
              }
            >
              {offline
                ? t("Офлайн", "Offline")
                : !connected
                  ? t("Отключено", "Disconnected")
                  : room?.isPlaying
                    ? t("Играет", "Playing")
                    : t("Пауза", "Paused")}
            </span>
          )}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {open && (
          <div className="chat-listen-panel">
            {error ? (
              <p className="chat-listen-error" role="alert">
                {t(
                  "Сервер пока не поддерживает совместное прослушивание или связь потеряна.",
                  "The server does not support listening together yet or the connection was lost.",
                )}
              </p>
            ) : (
              <>
                <div className="room-meta-row">
                  <span className="room-host-line">
                    <Crown size={12} />
                    {t("Ведущий", "Host")}: <strong>{hostName}</strong>
                  </span>
                  {room?.hostOnly && (
                    <span className="room-policy-pill">
                      <Lock size={11} />
                      {t("Только ведущий", "Host only")}
                    </span>
                  )}
                  {room?.seekLocked && (
                    <span className="room-policy-pill">
                      <Lock size={11} />
                      {t("Без перемотки", "Seek locked")}
                    </span>
                  )}
                  {!canControl && (
                    <span className="room-policy-pill">
                      {t("Управляет ведущий", "Host controls")}
                    </span>
                  )}
                </div>
                {offline && (
                  <p className="chat-listen-offline-note" role="status">
                    {t(
                      "Нет сети. Очередь сохранена на устройстве — изменения отправятся автоматически после подключения.",
                      "Offline. The queue is cached on this device — changes will sync automatically when you reconnect.",
                    )}
                  </p>
                )}
                <div className="chat-listen-now">
                  {current ? (
                    <>
                      <span className="chat-listen-art">
                        {current.artworkUrl ? (
                          <RemoteImage src={current.artworkUrl} pixels={140} />
                        ) : (
                          <Music2 size={20} />
                        )}
                      </span>
                      <span className="chat-listen-meta">
                        <strong>{current.title}</strong>
                        <small>{current.artist}</small>
                      </span>
                      <span className="chat-listen-time">
                        {formatTime(seek ?? live)}
                        {duration > 0 ? ` / ${formatTime(duration)}` : ""}
                      </span>
                      <div className="chat-listen-controls">
                        <button
                          type="button"
                          className="icon-button chat-listen-play"
                          disabled={busy || !canControl}
                          aria-label={
                            room?.isPlaying
                              ? t("Пауза", "Pause")
                              : t("Играть", "Play")
                          }
                          onClick={() =>
                            void action(room?.isPlaying ? "pause" : "play")
                          }
                        >
                          {room?.isPlaying ? (
                            <Pause size={17} fill="currentColor" />
                          ) : (
                            <Play size={17} fill="currentColor" />
                          )}
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          disabled={busy || !canControl}
                          aria-label={t("Следующий трек", "Next track")}
                          onClick={() => void action("next")}
                        >
                          <SkipForward size={17} />
                        </button>
                      </div>
                      <label className="chat-listen-seek">
                        <input
                          aria-label={t(
                            "Позиция в общем плеере",
                            "Shared playback position",
                          )}
                          type="range"
                          min={0}
                          max={Math.max(1, duration)}
                          value={Math.min(
                            Math.max(1, duration),
                            Math.max(0, Math.round(seek ?? live)),
                          )}
                          disabled={
                            !duration ||
                            !!room?.seekLocked ||
                            !canControl
                          }
                          onChange={(event) =>
                            setSeek(Number(event.target.value))
                          }
                          onPointerUp={() => {
                            if (seek !== null) {
                              void action("seek", {
                                positionMs: Math.round(seek),
                              });
                              setSeek(null);
                            }
                          }}
                          onKeyUp={() => {
                            if (seek !== null) {
                              void action("seek", {
                                positionMs: Math.round(seek),
                              });
                              setSeek(null);
                            }
                          }}
                        />
                        <span>
                          <time>{formatTime(seek ?? live)}</time>
                          <time>{duration ? formatTime(duration) : "—"}</time>
                        </span>
                      </label>
                      {!!shownComments.length && (
                        <div className="room-comments">
                          {shownComments.slice(-8).map((row) => (
                            <button
                              key={row.id}
                              type="button"
                              className="room-comment"
                              disabled={
                                row.positionMs == null ||
                                !duration ||
                                !!room?.seekLocked ||
                                !canControl
                              }
                              onClick={() => {
                                if (row.positionMs == null) return;
                                void action("seek", {
                                  positionMs: Math.min(
                                    duration,
                                    row.positionMs,
                                  ),
                                });
                              }}
                            >
                              {row.positionMs != null && (
                                <span className="room-comment-time">
                                  {formatTime(row.positionMs)}
                                </span>
                              )}
                              <strong>{row.user?.username || "—"}</strong>
                              <span>{row.emoji || row.text}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="chat-listen-empty">
                      <Headphones size={18} />
                      <span>
                        {room?.queue.length
                          ? t(
                              "Очередь готова. Запусти воспроизведение, и треки пойдут для всех участников.",
                              "The queue is ready. Start playback and it will play for everyone.",
                            )
                          : t(
                              "Добавь первый трек — он включится у всех участников.",
                              "Add the first track and it will start for everyone.",
                            )}
                      </span>
                      {!!room?.queue.length && (
                        <button
                          type="button"
                          className="chat-listen-add"
                          disabled={busy || !canControl}
                          onClick={() => void action("play")}
                        >
                          <Play size={14} fill="currentColor" />
                          {t("Запустить", "Start")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="room-reactions-bar">
                  {["🔥", "❤️", "😂", "🤯", "👏", "🎉"].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="room-emoji"
                      disabled={reactionBusy}
                      aria-label={t(`Реакция ${emoji}`, `React ${emoji}`)}
                      onClick={() => void sendReaction(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <form
                  className="room-comment-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendReaction(undefined, comment);
                  }}
                >
                  <input
                    value={comment}
                    maxLength={140}
                    placeholder={
                      current
                        ? t(
                            `Комментарий к ${formatTime(live)}…`,
                            `Comment at ${formatTime(live)}…`,
                          )
                        : t("Комментарий к комнате…", "Comment on the room…")
                    }
                    aria-label={t("Комментарий к треку", "Track comment")}
                    onChange={(event) => setComment(event.target.value)}
                  />
                  <button
                    type="submit"
                    className="icon-button"
                    disabled={reactionBusy || !comment.trim()}
                    aria-label={t("Отправить комментарий", "Send comment")}
                  >
                    {reactionBusy ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <Send size={16} />
                    )}
                  </button>
                </form>
                {!!room?.queue.length && (
                  <ol className="chat-listen-queue">
                    {sortRoomQueue(room.queue).map((item, index) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="chat-listen-queue-play"
                          disabled={busy || !canControl || item.id < 0}
                          aria-label={t("Включить сейчас", "Play now")}
                          onClick={() =>
                            void action("jump", { itemId: item.id })
                          }
                        >
                          <Play size={13} fill="currentColor" />
                        </button>
                        <span className="chat-listen-queue-art">
                          {item.track.artworkUrl ? (
                            <RemoteImage
                              src={item.track.artworkUrl}
                              pixels={90}
                            />
                          ) : (
                            <Music2 size={15} />
                          )}
                        </span>
                        <span className="chat-listen-queue-meta">
                          <strong>
                            {index + 1}. {item.track.title}
                            {item.id < 0 && (
                              <span className="queue-pending">
                                {" "}
                                · {t("ждёт сети", "pending sync")}
                              </span>
                            )}
                          </strong>
                          <small>
                            {item.track.artist}
                            {item.addedBy?.username
                              ? ` · ${t("добавил", "added by")} ${item.addedBy.username}`
                              : ""}
                          </small>
                        </span>
                        <span className="queue-actions">
                          <button
                            type="button"
                            className={
                              "queue-action " + (item.voted ? "active" : "")
                            }
                            disabled={itemBusy === `vote:${item.id}` || item.id < 0}
                            aria-pressed={item.voted}
                            aria-label={t(
                              "Поднять трек в очереди",
                              "Vote track up",
                            )}
                            onClick={() => void toggleQueue(item, "vote")}
                          >
                            {itemBusy === `vote:${item.id}` ? (
                              <LoaderCircle className="spin" size={12} />
                            ) : (
                              <ArrowUp size={12} />
                            )}
                            <span>{item.votes}</span>
                          </button>
                          <button
                            type="button"
                            className={
                              "queue-action " + (item.liked ? "liked" : "")
                            }
                            disabled={itemBusy === `like:${item.id}` || item.id < 0}
                            aria-pressed={item.liked}
                            aria-label={t(
                              "Нравится трек в очереди",
                              "Like queued track",
                            )}
                            onClick={() => void toggleQueue(item, "like")}
                          >
                            {itemBusy === `like:${item.id}` ? (
                              <LoaderCircle className="spin" size={12} />
                            ) : (
                              <Heart
                                size={12}
                                fill={item.liked ? "currentColor" : "none"}
                              />
                            )}
                            <span>{item.likes}</span>
                          </button>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="chat-listen-actions">
                  <button
                    type="button"
                    className="chat-listen-add"
                    disabled={!!error}
                    onClick={() => setSheet("picker")}
                  >
                    <Plus size={15} />
                    {t("Добавить трек", "Add track")}
                  </button>
                  {active &&
                    (connected ? (
                      <button
                        type="button"
                        className="chat-listen-leave"
                        onClick={() => {
                          useChat.getState().setListenGroup(null);
                          useChat.getState().setListenIgnoredGroup(groupId);
                        }}
                      >
                        <LogOut size={14} />
                        {t("Выйти из комнаты", "Leave room")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="chat-listen-join"
                        onClick={() => {
                          useChat.getState().setListenIgnoredGroup(null);
                          useChat.getState().setListenGroup(groupId, groupTitle);
                        }}
                      >
                        <Headphones size={14} />
                        {t("Подключиться", "Join room")}
                      </button>
                    ))}
                </div>
                <div className="room-tools">
                  <button
                    type="button"
                    onClick={() => setSheet("invite")}
                  >
                    <UserPlus size={15} />
                    {t("Пригласить", "Invite")}
                  </button>
                  <button type="button" onClick={() => setSheet("mix")}>
                    <Sparkles size={15} />
                    {t("Общий вкус", "Group taste")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheet("history")}
                  >
                    <History size={15} />
                    {t("История", "History")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSaveSessionId(undefined);
                      setSheet("save");
                    }}
                  >
                    <Plus size={15} />
                    {t("В плейлист", "Save playlist")}
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setSheet("manage")}
                    >
                      <Settings2 size={15} />
                      {t("Ведущий", "Host")}
                    </button>
                  )}
                </div>
                <p className="chat-listen-note">
                  {room?.hostOnly
                    ? t(
                        "Плеером управляет ведущий. Добавлять треки, голосовать за очередь и ставить лайки могут все участники.",
                        "The host controls playback. Everyone can add tracks, vote on the queue and like tracks.",
                      )
                    : t(
                        "Управлять плеером и добавлять треки может любой участник группы. Голосуй за очередь, чтобы поднять трек выше.",
                        "Anyone in the group can control playback and add tracks. Vote on the queue to move a track up.",
                      )}
                </p>
              </>
            )}
            {issue && (
              <p className="chat-listen-error" role="alert">
                {issue}
              </p>
            )}
          </div>
        )}
        <div className="chat-listen-sheets">
          {sheet === "picker" && (
            <MusicPicker
              mode="queue"
              onClose={() => setSheet(null)}
              onSelect={addToQueue}
            />
          )}
          {sheet === "manage" && room && (
            <RoomManageSheet
              room={room}
              members={members}
              me={me}
              onSettings={updateSettings}
              onTransfer={transferHost}
              onClose={() => setSheet(null)}
            />
          )}
          {sheet === "invite" && (
            <InviteSheet
              groupId={groupId}
              groupTitle={groupTitle}
              onClose={() => setSheet(null)}
            />
          )}
          {sheet === "history" && (
            <RoomHistorySheet
              groupId={groupId}
              groupTitle={groupTitle}
              onClose={() => setSheet(null)}
              onSave={(sessionId) => {
                setSaveSessionId(sessionId);
                setSheet("save");
              }}
            />
          )}
          {sheet === "save" && (
            <SaveRoomSheet
              groupId={groupId}
              groupTitle={groupTitle}
              sessionId={saveSessionId}
              hasQueue={!!room?.queue.length}
              onClose={() => setSheet(null)}
            />
          )}
          {sheet === "mix" && (
            <GroupMixSheet
              groupId={groupId}
              groupTitle={groupTitle}
              members={members}
              room={room}
              onAdd={addToQueue}
              onClose={() => setSheet(null)}
            />
          )}
        </div>
      </section>
      {!!floating.length && (
        <div className="room-reaction-float" aria-hidden="true">
          {floating.map((row) => (
            <span className="room-reaction-bubble" key={row.id}>
              <b>{row.emoji || "💬"}</b>
              {row.text && <em>{row.text}</em>}
              <small>{row.user?.username}</small>
            </span>
          ))}
        </div>
      )}
    </>
  );
}


export function Statistics() {
  const t = useText(),
    cloud = useCloud((s) => s.cloud);
  const [days, setDays] = useState(30);
  const cutoff = days ? Date.now() / 1000 - days * 86400 : 0;
  const daily = cloud.daily.filter(
    (row) => !days || new Date(row.day).getTime() / 1000 >= cutoff,
  );
  const ms = days
    ? daily.reduce((sum, row) => sum + row.ms, 0)
    : cloud.totals.ms;
  const plays = days
    ? daily.reduce((sum, row) => sum + row.plays, 0)
    : cloud.totals.plays;
  const artists = new Map<string, { name: string; ms: number }>();
  for (const row of cloud.tracks) {
    const name = row.artist.replace(/^[\p{S}\s]+|[\p{S}\s]+$/gu, "").trim();
    const key = name.normalize("NFKC").toLocaleLowerCase();
    const value = artists.get(key) || { name, ms: 0 };
    value.ms += row.ms;
    artists.set(key, value);
  }
  const ranked = [...artists.values()].sort((a, b) => b.ms - a.ms).slice(0, 10);
  const max = Math.max(1, ...daily.map((row) => row.ms));
  return (
    <>
      <h1>{t("Моя статистика", "My statistics")}</h1>
      <div className="chips">
        {[7, 30, 0].map((value) => (
          <button
            key={value}
            aria-pressed={days === value}
            onClick={() => setDays(value)}
          >
            {value
              ? `${value} ${t("дней", "days")}`
              : t("Всё время", "All time")}
          </button>
        ))}
      </div>
      <div className="stats-summary">
        <div>
          <strong>
            {Math.floor(ms / 3600000)}
            <small>{t("ч", "h")}</small> {Math.floor(ms / 60000) % 60}
            <small>{t("мин", "min")}</small>
          </strong>
          <p>{t("с музыкой", "with music")}</p>
        </div>
        <div>
          <strong>{plays}</strong>
          <p>{t("прослушиваний", "listens")}</p>
        </div>
      </div>
      <section
        className="stats-chart"
        aria-label={t("Время прослушивания по дням", "Listening time by day")}
      >
        {daily.slice(-30).map((row) => (
          <div
            key={row.day}
            title={`${row.day}: ${Math.round(row.ms / 60000)} ${t("мин", "min")}`}
          >
            <span style={{ height: `${Math.max(2, (row.ms / max) * 100)}%` }} />
          </div>
        ))}
      </section>
      <h2>
        {t("Любимые исполнители за всё время", "Favourite artists — all time")}
      </h2>
      <div className="ranking-list">
        {ranked.map((row, i) => (
          <div key={row.name}>
            <small>{i + 1}</small>
            <strong>{row.name}</strong>
            <span>
              {Math.floor(row.ms / 3600000)} {t("ч", "h")}{" "}
              {Math.floor(row.ms / 60000) % 60} {t("мин", "min")}
            </span>
          </div>
        ))}
      </div>
      <h2>{t("Любимые треки за всё время", "Favourite tracks — all time")}</h2>
      <TrackList
        tracks={[...cloud.tracks]
          .sort((a, b) => b.ms - a.ms)
          .slice(0, 10)
          .map((row) => ({
            id: row.trackId,
            title: row.title,
            metadata_artist: row.artist,
            genre: row.genre,
          }))}
      />
    </>
  );
}

export function Leaderboard() {
  const t = useText();
  const [days, setDays] = useState(7),
    [sort, setSort] = useState("time");
  const data = useResource(() => api.leaderboard(days, sort), [days, sort]);
  const anonymous =
    useCloud((s) => s.cloud.preferences.leaderboard_anonymous) !== false;
  return (
    <>
      <p className="eyebrow">VEIRUNE COMMUNITY</p>
      <h1>{t("Кто слушает больше", "Who listens the most")}</h1>
      <p className="muted">
        {t(
          "Музыка объединяет. Найди своё место в топе.",
          "Music brings us together. Find your place in the chart.",
        )}
      </p>
      <button
        className="privacy-banner"
        onClick={() =>
          void run(() =>
            change("preferences", "leaderboard_anonymous", !anonymous),
          )
        }
      >
        {anonymous
          ? t(
              "Ты в топе анонимно. Показать имя →",
              "You appear anonymously. Show your name →",
            )
          : t("Имя видно в топе. Скрыть →", "Your name is visible. Hide it →")}
      </button>
      <div className="chips">
        {[7, 30, 0].map((value) => (
          <button
            key={value}
            aria-pressed={days === value}
            onClick={() => setDays(value)}
          >
            {value
              ? `${value} ${t("дней", "days")}`
              : t("Всё время", "All time")}
          </button>
        ))}
      </div>
      <div className="chips">
        {[
          ["time", "по часам", "By hours"],
          ["plays", "по трекам", "By listens"],
        ].map((row) => (
          <button
            key={row[0]}
            aria-pressed={sort === row[0]}
            onClick={() => setSort(row[0])}
          >
            {t(row[1], row[2])}
          </button>
        ))}
      </div>
      <Status error={data.error} loading={data.loading} />
      <div className="leaderboard">
        {data.value?.entries.map((row) => (
          <div
            className={"leaderboard-row " + (row.isMe ? "me" : "")}
            key={row.rank}
          >
            <strong className="rank">{row.rank}</strong>
            <span>
              <strong>
                {row.anonymous ? t("Аноним", "Anonymous") : row.name}
                {row.isMe ? " — " + t("ты", "you") : ""}
              </strong>
              <small>{row.artists.map((a) => a.name).join(", ")}</small>
            </span>
            <div>
              <b>
                {Math.floor(row.ms / 3600000)} {t("ч", "h")}
              </b>
              <small>
                {row.plays} {t("треков", "listens")}
              </small>
            </div>
          </div>
        ))}
      </div>
      {!data.loading && !data.value?.entries.length && (
        <Empty>
          {t(
            "Послушай музыку, чтобы появиться в топе",
            "Listen to some music to join the chart",
          )}
        </Empty>
      )}
    </>
  );
}

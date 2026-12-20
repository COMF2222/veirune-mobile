import { useRef, useState } from "react";
import { Share } from "@capacitor/share";
import { Search, Send, Share2, Users, X, LoaderCircle } from "lucide-react";
import { api, sc } from "./client";
import { useCloud } from "./cloud";
import { preview } from "./native";
import {
  chatError,
  messageNonce,
  type ChatContacts,
  type ChatInbox,
} from "./chatTypes";
import { Sheet, RemoteImage, Status, Empty, useResource, useText } from "./ui";
import { notify } from "./state";
import { artist, urn, type Track, type Playlist } from "./types";

type Target = { kind: "direct" | "group"; id: number };

export function ShareMusic({
  item,
  kind,
  onClose,
}: {
  item: Track | Playlist;
  kind: "track" | "playlist";
  onClose: () => void;
}) {
  const t = useText();
  const english = useCloud((s) => s.cloud.preferences.language) === "English";
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pending = useRef<{ target: Target; nonce: string } | null>(null);
  const contacts = useResource(() => api.chat<ChatContacts>("contacts"), []);
  const inbox = useResource(() => api.chat<ChatInbox>("inbox"), []);
  const needle = query.trim().toLocaleLowerCase();
  const matchedContacts = (contacts.value?.contacts || []).filter((person) =>
    person.username.toLocaleLowerCase().includes(needle),
  );
  const matchedGroups = (inbox.value?.conversations || [])
    .filter((row) => row.kind === "group")
    .filter((row) =>
      (row.title || t("Группа", "Group"))
        .toLocaleLowerCase()
        .includes(needle),
    );
  const loading =
    (contacts.loading && !contacts.value) || (inbox.loading && !inbox.value);
  const loadError = contacts.error || inbox.error;

  const send = async (target: Target) => {
    if (busy) return;
    const key = `${target.kind}:${target.id}`;
    const same =
      pending.current &&
      pending.current.target.kind === target.kind &&
      pending.current.target.id === target.id;
    const draft = same
      ? pending.current!
      : { target, nonce: messageNonce() };
    pending.current = draft;
    setBusy(true);
    setActive(key);
    setError("");
    try {
      if (target.kind === "direct") {
        const thread = await api.chat<{ id: number }>("threads", "POST", {
          peerId: target.id,
        });
        await api.chat(`threads/${thread.id}/messages`, "POST", {
          text: "",
          nonce: draft.nonce,
          attachment: { kind, id: item.id },
        });
      } else {
        await api.chat(`groups/${target.id}/messages`, "POST", {
          text: "",
          nonce: draft.nonce,
          attachment: { kind, id: item.id },
        });
      }
      pending.current = null;
      notify(t("Музыка отправлена", "Music shared"));
      onClose();
    } catch (cause) {
      setError(chatError(cause, english));
    } finally {
      setBusy(false);
      setActive(null);
    }
  };

  const shareExternal = async () => {
    try {
      const url =
        item.permalink_url ||
        (
          await (kind === "track"
            ? api.track(item.id)
            : sc<Playlist>(`/playlists/${urn("playlists", item.id)}`))
        ).permalink_url;
      if (!url) throw Error(t("Ссылка недоступна", "Link unavailable"));
      if (preview) notify(url);
      else
        await Share.share({
          title: item.title,
          url,
          dialogTitle: "Veirune",
        });
      onClose();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const cover =
    item.artwork_url ||
    (kind === "playlist" ? (item as Playlist).tracks?.[0]?.artwork_url : null);
  const subtitle =
    kind === "track"
      ? artist(item as Track)
      : `${(item as Playlist).user?.username || t("Плейлист", "Playlist")}`;

  return (
    <Sheet title={t("Поделиться музыкой", "Share music")} onClose={onClose}>
      <div className="share-preview">
        <RemoteImage src={cover} className="artwork" pixels={160} />
        <div className="share-preview-copy">
          <small>
            {kind === "track" ? t("Трек", "Track") : t("Плейлист", "Playlist")}
          </small>
          <strong>{item.title}</strong>
          <small>{subtitle}</small>
        </div>
      </div>
      <div className="search-input picker-search">
        <Search size={18} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            "Найти друга или группу…",
            "Find a friend or group…",
          )}
          aria-label={t("Найти получателя", "Find recipient")}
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
      <Status loading={loading} error={loadError ? chatError(loadError, english) : ""} />
      {!!matchedContacts.length && (
        <>
          <div className="share-section-title">{t("Друзья", "Friends")}</div>
          <div className="user-list modern share-list">
            {matchedContacts.map((person) => {
              const key = `direct:${person.id}`;
              return (
                <button
                  key={person.id}
                  disabled={busy}
                  onClick={() => void send({ kind: "direct", id: person.id })}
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
                  {active === key ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Send size={16} />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      {!!matchedGroups.length && (
        <>
          <div className="share-section-title">{t("Группы", "Groups")}</div>
          <div className="user-list modern share-list">
            {matchedGroups.map((row) => {
              const key = `group:${row.id}`;
              return (
                <button
                  key={row.id}
                  disabled={busy}
                  onClick={() => void send({ kind: "group", id: row.id })}
                >
                  <span className="conversation-avatar group">
                    <Users size={19} />
                  </span>
                  <span className="user-copy">
                    <strong>{row.title || t("Группа", "Group")}</strong>
                    <small>
                      {row.memberCount
                        ? `${row.memberCount} ${t("участников", "members")} · `
                        : ""}
                      {t("Отправить в чат группы", "Send to group chat")}
                    </small>
                  </span>
                  {active === key ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <Send size={16} />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      {!loading &&
        !loadError &&
        !matchedContacts.length &&
        !matchedGroups.length && (
          <Empty>
            {query.trim()
              ? t(
                  "Никто не нашёлся. Попробуй другое имя.",
                  "Nobody matched. Try another name.",
                )
              : t(
                  "Здесь появятся взаимные подписчики, которые пользуются Veirune, и твои группы.",
                  "Your mutual followers who use Veirune and your groups will appear here.",
                )}
          </Empty>
        )}
      {error && (
        <div role="alert" className="error-card">
          {error}
          {pending.current && (
            <button
              disabled={busy}
              onClick={() => {
                if (pending.current) void send(pending.current.target);
              }}
            >
              {t("Повторить отправку", "Retry sending")}
            </button>
          )}
        </div>
      )}
      <button
        className="share-external"
        type="button"
        onClick={() => void shareExternal()}
      >
        <Share2 size={16} />
        {t("Другие приложения", "Other apps")}
      </button>
    </Sheet>
  );
}

import { lockPageScroll } from "./modalScroll";
import { listenerLabel } from "./communityLabels";
import { useEffect, useMemo, useRef, useState, memo, type ReactNode } from "react";
import {
  X,
  MoreHorizontal,
  Heart,
  Play,
  Music2,
  Users,
  Share2,
  Plus,
  ThumbsDown,
  Download,
  ListPlus,
  Radio,
  Headphones,
} from "lucide-react";
import { api, artwork } from "./client";
import { useChat } from "./chatStore";
import { artworkCandidates } from "./artworkQuality";
import { native } from "./native";
import { dislike, useCloud } from "./cloud";
import { useApp, go, run, notify, toggleLike } from "./state";
import { play, enqueue, usePlayer } from "./player";
import { artist, type Track, type Playlist } from "./types";
export const useText = () => {
  const english = useCloud((s) => s.cloud.preferences.language) === "English";
  return (ru: string, en: string) => (english ? en : ru);
};
export function useResource<T>(
  load: () => Promise<T>,
  deps: unknown[],
  initial?: T,
) {
  const [value, setValue] = useState<T | undefined>(initial),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const revision = useApp((s) => s.revision);
  const identity = JSON.stringify(deps);
  const previousIdentity = useRef(identity);
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    let alive = true;
    const changed = previousIdentity.current !== identity;
    if (changed) {
      previousIdentity.current = identity;
      setValue(initial);
      setError("");
      setLoading(true);
    } else {
      setError("");
      if (valueRef.current === undefined) setLoading(true);
    }
    load()
      .then((v) => {
        if (alive) {
          setValue(v);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [...deps, revision]);
  return { value, error, loading };
}
export const RemoteImage = memo(function RemoteImage({
  src,
  alt = "",
  className = "",
  pixels = 200,
}: {
  src?: string | null;
  alt?: string;
  className?: string;
  pixels?: number;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const placeholder = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!placeholder.current || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let highReady = false;
    setUrl(null);
    if (src && pixels > 500)
      void artwork(artworkCandidates(src, 200)[0])
        .then((value) => {
          if (alive && !highReady) setUrl(value);
        })
        .catch(() => {});
    if (src)
      void (async () => {
        for (const candidate of artworkCandidates(src, pixels)) {
          if (!alive) return null;
          try {
            return await artwork(candidate);
          } catch {
            /* Try a supported smaller rendition if the original is absent. */
          }
        }
        return null;
      })()
        .then((value) => {
          highReady = true;
          if (alive && value) setUrl(value);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [src, pixels, visible]);
  return url ? (
    <img
      className={className}
      src={url}
      alt={alt}
      loading={pixels > 500 ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  ) : (
    <span ref={placeholder} className={"image-placeholder " + className} aria-hidden="true">
      <Music2 size={Math.max(16, Math.round(pixels > 300 ? 30 : 20))} />
    </span>
  );
});
export function Sheet({
  title,
  children,
  onClose,
  variant = "sheet",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  variant?: "sheet" | "fullscreen";
}) {
  const close = useRef<HTMLButtonElement>(null);
  const closeAction = useRef(onClose);
  closeAction.current = onClose;
  const t = useText();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const unlockScroll = lockPageScroll();
    close.current?.focus();
    const handler = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (
        close.current?.closest('[role="dialog"]') !==
        dialogs[dialogs.length - 1]
      )
        return;
      if (event.key === "Escape") closeAction.current();
      if (event.key === "Tab") {
        const root = close.current?.closest('[role="dialog"]');
        const targets = root?.querySelectorAll<HTMLElement>(
          "button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex='0']",
        );
        if (targets?.length) {
          const first = targets[0],
            last = targets[targets.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      unlockScroll();
      document.removeEventListener("keydown", handler);
      before?.focus();
    };
  }, []);
  return (
    <div
      className={`sheet-backdrop ${variant === "fullscreen" ? "fullscreen-backdrop" : ""}`}
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet ${variant === "fullscreen" ? "sheet-fullscreen" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        {variant === "sheet" && <div className="sheet-handle" />}
        <header>
          <h2>{title}</h2>
          <button
            ref={close}
            className="icon-button"
            aria-label={t("Закрыть", "Close")}
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function Status({
  error,
  loading,
}: {
  error?: string;
  loading?: boolean;
}) {
  const t = useText();
  return error ? (
    <div role="alert" className="error-card">
      {error}
      <button
        onClick={() => useApp.setState((s) => ({ revision: s.revision + 1 }))}
      >
        {t("Повторить", "Retry")}
      </button>
    </div>
  ) : loading ? (
    <div className="skeleton" aria-label={t("Загрузка", "Loading")} />
  ) : null;
}
export async function share(item: Track | Playlist, kind = "track") {
  useApp.setState({
    shareRequest: { item, kind: kind === "track" ? "track" : "playlist" },
  });
}
export function TrackList({
  tracks,
  listenerCounts,
  onPlay,
  removable,
  onRemove,
  layout = "list",
}: {
  tracks: Track[];
  listenerCounts?: Record<number, number>;
  onPlay?: (index: number) => void;
  removable?: boolean;
  onRemove?: (track: Track) => void;
  layout?: "list" | "horizontal";
}) {
  const t = useText();
  const likes = useApp((s) => s.likes);
  const english = useCloud((s) => s.cloud.preferences.language) === "English";
  const current = usePlayer((s) => s.state.queue[s.state.index]?.id);
  const likedIds = useMemo(() => new Set(likes.map((item) => item.id)), [likes]);
  const [menu, setMenu] = useState<Track | null>(null);
  if (layout === "horizontal")
    return (
      <div className="track-rail" role="list">
        {tracks.map((track, index) => (
          <button
            role="listitem"
            className={"track-card " + (current === track.id ? "current" : "")}
            key={`${track.id}-${index}`}
            aria-label={`${t("Слушать", "Play")} ${track.title}`}
            onClick={() =>
              onPlay ? onPlay(index) : void run(() => play(tracks, index))
            }
          >
            <span className="track-card-art">
              <RemoteImage
                src={track.artwork_url || track.artwork?.["500x500"]}
                pixels={500}
              />
              <span className="track-card-play" aria-hidden="true">
                <Play size={18} fill="currentColor" />
              </span>
            </span>
            <strong>{track.title}</strong>
            <small>{artist(track)}</small>
          </button>
        ))}
      </div>
    );
  return (
    <>
      <div className="track-list">
        {tracks.map((track, index) => (
          <div
            className={"track-row " + (current === track.id ? "current" : "")}
            key={`${track.id}-${index}`}
          >
            <button
              className="track-main"
              onClick={() =>
                onPlay ? onPlay(index) : void run(() => play(tracks, index))
              }
            >
              <span className="track-art">
                <RemoteImage
                  src={track.artwork_url || track.artwork?.["500x500"]}
                  className="artwork"
                />
              </span>
              <span className="track-copy">
                <strong>{track.title}</strong>
                <small>{artist(track)}</small>
                {listenerCounts?.[track.id] != null && (
                  <small className="track-listeners">
                    {listenerLabel(listenerCounts[track.id], english)}
                  </small>
                )}
              </span>
            </button>
            <button
              className={
                "icon-button track-like " + (likedIds.has(track.id) ? "liked" : "")
              }
              aria-label={t("Нравится", "Like")}
              onClick={() => void run(() => toggleLike(track))}
            >
              <Heart
                size={19}
                fill={likedIds.has(track.id) ? "currentColor" : "none"}
              />
            </button>
            <button
              className="icon-button track-more"
              aria-label={t("Действия с треком", "Track actions")}
              onClick={() => setMenu(track)}
            >
              <MoreHorizontal size={20} />
            </button>
          </div>
        ))}
      </div>
      {menu && (
        <TrackMenu
          track={menu}
          onClose={() => setMenu(null)}
          onRemove={removable ? () => onRemove?.(menu) : undefined}
        />
      )}
    </>
  );
}
export function TrackMenu({
  track,
  onClose,
  onRemove,
}: {
  track: Track;
  onClose: () => void;
  onRemove?: () => void;
}) {
  const t = useText();
  const playlists = useApp((s) => s.playlists);
  const listenGroupId = useChat((s) => s.listenGroupId);
  const [choose, setChoose] = useState(false);
  const rated = useCloud(
    (s) => s.cloud.trackFeedback[String(track.id)]?.disliked,
  );
  const action = (task: () => Promise<unknown>) => {
    onClose();
    void run(task);
  };
  return (
    <Sheet title={track.title} onClose={onClose}>
      {choose ? (
        <div className="menu-list">
          {playlists.map((list) => (
            <button
              key={list.id}
              onClick={() =>
                action(async () => {
                  const full = await api.playlist(list.id);
                  await api.editPlaylist(full, [
                    ...new Set([
                      ...(full.tracks || []).map((t) => t.id),
                      track.id,
                    ]),
                  ]);
                  notify(t("Добавлено", "Added"));
                })
              }
            >
              {list.title}
            </button>
          ))}
        </div>
      ) : (
        <div className="menu-list">
          <button
            onClick={() =>
              action(async () => {
                const { openTrack } = await import("./musicNavigation");
                openTrack(track);
              })
            }
          >
            <Music2 />
            {t("Открыть трек", "Open track")}
          </button>
          <button
            onClick={() =>
              action(async () => {
                const { openTrackArtist } = await import("./musicNavigation");
                await openTrackArtist(track);
              })
            }
          >
            <Users />
            {t("Открыть артиста", "Open artist")}
          </button>
          <button onClick={() => action(() => enqueue(track, true))}>
            <ListPlus />
            {t("Играть следующим", "Play next")}
          </button>
          <button onClick={() => action(() => enqueue(track))}>
            <Plus />
            {t("В очередь", "Add to queue")}
          </button>
          {listenGroupId != null && (
            <button
              onClick={() =>
                action(async () => {
                  await api.chat(
                    `groups/${listenGroupId}/listen/queue`,
                    "POST",
                    { trackId: track.id },
                  );
                  notify(
                    t("Трек добавлен в общую очередь", "Track added to shared queue"),
                  );
                })
              }
            >
              <Headphones />
              {t("В общую комнату", "Add to shared room")}
            </button>
          )}
          <button onClick={() => setChoose(true)}>
            <Plus />
            {t("В плейлист", "Add to playlist")}
          </button>
          <button
            onClick={() =>
              action(async () => {
                const { startStation } = await import("./player");
                await startStation([track], "track");
              })
            }
          >
            <Radio />
            {t("Волна по треку", "Track radio")}
          </button>
          <button onClick={() => action(() => share(track))}>
            <Share2 />
            {t("Поделиться", "Share")}
          </button>
          <button
            onClick={() =>
              action(async () => {
                notify(t("Скачиваем…", "Downloading…"));
                await native.download({ track });
                notify(t("Трек сохранён", "Track saved"));
              })
            }
          >
            <Download />
            {t("Сохранить офлайн", "Download")}
          </button>
          <button onClick={() => action(() => dislike(track, !rated))}>
            <ThumbsDown />
            {rated
              ? t("Убрать дизлайк", "Remove dislike")
              : t("Не рекомендовать", "Do not recommend")}
          </button>
          {track.user && artist(track) !== track.user.username && (
            <button
              onClick={() => {
                go("artist", track.user as never);
                onClose();
              }}
            >
              <Music2 />
              {t("Кто загрузил трек", "Uploader profile")}
            </button>
          )}
          {onRemove && (
            <button
              className="danger"
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              {t("Удалить из плейлиста", "Remove from playlist")}
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
export function PlaylistCards({
  lists,
  layout = "grid",
}: {
  lists: Playlist[];
  layout?: "grid" | "rail";
}) {
  const t = useText();
  return (
    <div className={layout === "rail" ? "playlist-rail" : "playlist-grid"}>
      {lists.map((list) => (
        <button
          className={"playlist-card " + layout}
          key={list.id}
          onClick={() => go("playlist", list)}
        >
          <span className="playlist-cover-wrap">
            <RemoteImage
              src={list.artwork_url || list.tracks?.[0]?.artwork_url}
              className="cover"
              pixels={500}
            />
            <span className="playlist-play" aria-hidden="true">
              <Play size={18} fill="currentColor" />
            </span>
          </span>
          <strong>{list.title}</strong>
          <small>
            {list.track_count != null
              ? `${list.track_count} ${t("треков", "tracks")}`
              : list.tracks
                ? `${list.tracks.length} ${t("треков", "tracks")}`
                : t("Плейлист", "Playlist")}{" "}
            · {list.user?.username}
          </small>
        </button>
      ))}
    </div>
  );
}
export { formatTime as time } from "./formatTime";
export function InputDialog({
  title,
  onClose,
  onSubmit,
  initial = "",
  placeholder = "",
}: {
  title: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<unknown>;
  initial?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initial),
    [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const t = useText();
  useEffect(() => {
    setTimeout(() => ref.current?.focus(), 100);
  }, []);
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim() || busy) return;
          setBusy(true);
          void onSubmit(value.trim())
            .then(onClose)
            .catch((e) => notify(String(e)))
            .finally(() => setBusy(false));
        }}
      >
        <input
          ref={ref}
          value={value}
          maxLength={128}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary" disabled={busy || !value.trim()}>
          {t("Сохранить", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

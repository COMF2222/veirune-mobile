import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Cloud,
  Disc3,
  Heart,
  History,
  LoaderCircle,
  Music2,
  Play,
  Plus,
  Search,
  Send,
  X,
} from "lucide-react";
import { api } from "./client";
import { useCloud } from "./cloud";
import { usePlayer } from "./player";
import { useApp } from "./state";
import { chatError } from "./chatTypes";
import { Empty, RemoteImage, Sheet, Status, useText } from "./ui";
import { artist, type Playlist, type Track, type User } from "./types";

export type MusicPickerSelection = {
  kind: "track" | "playlist";
  id: number;
  title: string;
  artist?: string;
  artworkUrl?: string | null;
  trackCount?: number | null;
  durationMs?: number;
  url?: string;
};

type Source = "now" | "likes" | "recent" | "playlists";
type Scope = "local" | "cloud";

function selectionFrom(
  raw: Track | Playlist | User,
  hint?: "track" | "playlist",
): MusicPickerSelection | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as unknown as Record<string, unknown>;
  if ("username" in value && !("title" in value)) return null;
  const playlist =
    hint === "playlist" ||
    "track_count" in value ||
    "playlist_type" in value ||
    "set_type" in value ||
    "is_album" in value;
  const base = raw as Track & Playlist & User;
  if (playlist)
    return {
      kind: "playlist",
      id: Number(base.id),
      title: String(base.title || ""),
      artist: base.user?.username || undefined,
      artworkUrl: base.artwork_url || base.tracks?.[0]?.artwork_url || null,
      trackCount: base.track_count ?? base.tracks?.length ?? null,
      url: base.permalink_url || undefined,
    };
  return {
    kind: "track",
    id: Number(base.id),
    title: String(base.title || ""),
    artist: artist(base as Track),
    artworkUrl:
      base.artwork_url ||
      base.artwork?.["500x500"] ||
      base.user?.avatar_url ||
      null,
    durationMs: base.full_duration_ms || base.duration || 0,
    url: base.permalink_url || undefined,
  };
}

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

function playlistSelection(list: Playlist): MusicPickerSelection {
  return {
    kind: "playlist",
    id: list.id,
    title: list.title,
    artist: list.user?.username || undefined,
    artworkUrl: list.artwork_url || list.tracks?.[0]?.artwork_url || null,
    trackCount: list.track_count ?? list.tracks?.length ?? null,
    url: list.permalink_url || undefined,
  };
}

/**
 * Unified music picker for attaching music to messages and for filling the
 * shared listening queue. Local collections (all likes, history, playlists,
 * current player) are searchable and auto-load as you scroll; a separate
 * scope searches all of SoundCloud or resolves a pasted SoundCloud link.
 */
export function MusicPicker({
  mode,
  onSelect,
  onClose,
}: {
  mode: "message" | "queue";
  onSelect: (selection: MusicPickerSelection) => void | Promise<void>;
  onClose: () => void;
}) {
  const t = useText();
  const english = useCloud((s) => s.cloud.preferences.language) === "English";
  const likes = useApp((s) => s.likes);
  const recent = useApp((s) => s.recent);
  const playlists = useApp((s) => s.playlists);
  const player = usePlayer((s) => s.state);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [scope, setScope] = useState<Scope>("local");
  const [searchKind, setSearchKind] = useState<"tracks" | "playlists">(
    "tracks",
  );
  const [source, setSource] = useState<Source>("likes");
  const [limit, setLimit] = useState(60);
  const [results, setResults] = useState<MusicPickerSelection[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [issue, setIssue] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(
    () => setLimit(60),
    [source, debounced, searchKind, scope],
  );

  const linkQuery = /^https?:\/\/(?:www\.)?soundcloud\.com\//i.test(debounced);
  const remote = debounced && (scope === "cloud" || linkQuery);

  useEffect(() => {
    if (!remote) {
      setResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    let alive = true;
    setSearching(true);
    setSearchError("");
    const task = linkQuery
      ? api.resolve(debounced).then((value) => {
          const found = selectionFrom(value);
          return found ? [found] : [];
        })
      : api
          .search(debounced, searchKind)
          .then((rows) =>
            rows
              .map((row) =>
                selectionFrom(
                  row,
                  searchKind === "playlists" ? "playlist" : "track",
                ),
              )
              .filter((row): row is MusicPickerSelection => !!row),
          );
    task
      .then((rows) => {
        if (alive) setResults(rows);
      })
      .catch((cause) => {
        if (alive) {
          setResults([]);
          setSearchError(chatError(cause, english));
        }
      })
      .finally(() => {
        if (alive) setSearching(false);
      });
    return () => {
      alive = false;
    };
  }, [debounced, searchKind, english, remote, linkQuery]);

  const playing = useMemo(() => {
    const seen = new Set<number>();
    const rows = [player.queue[player.index], ...player.queue.slice(player.index + 1)]
      .filter((track): track is Track => !!track)
      .filter((track) => {
        if (seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
      })
      .slice(0, 40);
    return rows;
  }, [player.queue, player.index]);

  const local: MusicPickerSelection[] = useMemo(() => {
    if (source === "now") return playing.map(trackSelection);
    if (source === "likes") return likes.map(trackSelection);
    if (source === "recent") return recent.map(trackSelection);
    return playlists.map(playlistSelection);
  }, [source, playing, likes, recent, playlists]);

  const localMatches = useMemo(() => {
    const needle = debounced.toLocaleLowerCase();
    if (!needle) return local;
    return local.filter((item) =>
      `${item.title} ${item.artist || ""}`
        .toLocaleLowerCase()
        .includes(needle),
    );
  }, [local, debounced]);
  const localList = remote ? results : localMatches.slice(0, limit);
  const hasMore = !remote && localMatches.length > localList.length;
  const searchingNow = Boolean(remote) && searching;
  const errorNow = remote ? searchError : "";

  useEffect(() => {
    if (!hasMore || !sentinel.current) return;
    if (typeof IntersectionObserver === "undefined") return;
    const root = sentinel.current.closest(".sheet");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          setLimit((value) => value + 120);
      },
      { root, rootMargin: "240px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, localList.length]);

  const sources: [Source, string, string, number][] = [
    ["likes", "Лайки", "Likes", likes.length],
    ["recent", "Недавние", "Recent", recent.length],
    ["playlists", "Плейлисты", "Playlists", playlists.length],
    ...(playing.length
      ? ([["now", "В плеере", "In player", playing.length]] as [
          Source,
          string,
          string,
          number,
        ][])
      : []),
  ];
  const sourceLabel: Record<Source, [string, string]> = {
    likes: ["лайках", "likes"],
    recent: ["недавних", "recent"],
    playlists: ["плейлистах", "playlists"],
    now: ["плеере", "player"],
  };
  const emptyLabel =
    source === "now"
      ? t("Сейчас ничего не играет", "Nothing is playing right now")
      : source === "likes"
        ? t("Лайков пока нет", "No liked tracks yet")
        : source === "recent"
          ? t("История прослушивания пуста", "No listening history yet")
          : t("Плейлистов пока нет", "No playlists yet");

  const pick = async (item: MusicPickerSelection) => {
    const key = `${item.kind}:${item.id}`;
    if (busyKey || (mode === "queue" && added.has(key))) return;
    setBusyKey(key);
    setIssue("");
    try {
      await onSelect(item);
      if (mode === "queue") setAdded((current) => new Set(current).add(key));
    } catch (cause) {
      setIssue(chatError(cause, english));
    } finally {
      setBusyKey(null);
    }
  };

  const subtitle = (item: MusicPickerSelection) => {
    if (item.kind === "playlist") {
      const count = item.trackCount
        ? `${item.trackCount} ${t("треков", "tracks")}`
        : t("Плейлист", "Playlist");
      return item.artist ? `${item.artist} · ${count}` : count;
    }
    return item.artist || t("Трек", "Track");
  };

  const actionIcon = (item: MusicPickerSelection, key: string) => {
    if (busyKey === key) return <LoaderCircle className="spin" size={17} />;
    if (mode === "queue" && added.has(key)) return <Check size={17} />;
    if (item.kind === "playlist") return <Disc3 size={17} />;
    return mode === "queue" ? <Plus size={17} /> : <Send size={16} />;
  };

  return (
    <Sheet
      title={
        mode === "queue"
          ? t("Добавить в общую очередь", "Add to shared queue")
          : t("Прикрепить музыку", "Attach music")
      }
      onClose={onClose}
    >
      <div className="music-picker">
        <div className="search-input picker-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              "Найти в лайках, плейлистах или SoundCloud…",
              "Search likes, playlists or SoundCloud…",
            )}
            aria-label={t("Поиск музыки", "Search music")}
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
        {debounced ? (
          <>
            <div className="picker-sources picker-scope" role="tablist">
              <button
                aria-pressed={scope === "local" && !linkQuery}
                onClick={() => setScope("local")}
              >
                <Search size={13} />
                {t(
                  `В ${sourceLabel[source][0]}`,
                  `In ${sourceLabel[source][1]}`,
                )}
              </button>
              <button
                aria-pressed={scope === "cloud" || linkQuery}
                onClick={() => setScope("cloud")}
              >
                <Cloud size={13} />
                {t("Во всём SoundCloud", "All SoundCloud")}
              </button>
              {localMatches.length > 0 && (
                <small className="picker-local-count">
                  {t("найдено", "found")}: {localMatches.length}
                </small>
              )}
            </div>
            {scope === "cloud" && !linkQuery && (
              <div className="chips picker-kinds" role="tablist">
                {(
                  [
                    ["tracks", "Треки", "Tracks"],
                    ["playlists", "Плейлисты", "Playlists"],
                  ] as const
                ).map((row) => (
                  <button
                    key={row[0]}
                    aria-pressed={searchKind === row[0]}
                    onClick={() => setSearchKind(row[0])}
                  >
                    {t(row[1], row[2])}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="picker-sources" role="tablist">
            {sources.map(([key, ru, en, count]) => (
              <button
                key={key}
                aria-pressed={source === key}
                onClick={() => setSource(key)}
              >
                {key === "likes" ? (
                  <Heart size={13} />
                ) : key === "recent" ? (
                  <History size={13} />
                ) : key === "playlists" ? (
                  <Disc3 size={13} />
                ) : (
                  <Play size={13} />
                )}
                {t(ru, en)}
                <small>{count}</small>
              </button>
            ))}
          </div>
        )}
        {mode === "queue" && (
          <p className="picker-hint">
            {t(
              "Любой участник группы может добавлять треки. Можно выбрать несколько подряд.",
              "Anyone in the group can add tracks. Pick several in a row if you like.",
            )}
          </p>
        )}
        <Status loading={searchingNow} error={errorNow} />
        {issue && (
          <div className="error-card" role="alert">
            {issue}
          </div>
        )}
        {!searchingNow && !errorNow && !localList.length && (
          <Empty>
            {debounced
              ? remote
                ? t(
                    "Ничего не нашлось. Попробуй другой запрос.",
                    "Nothing found. Try another search.",
                  )
                : t(
                    "В выбранной подборке ничего не нашлось. Попробуй поиск по SoundCloud.",
                    "Nothing matched here. Try searching all of SoundCloud.",
                  )
              : emptyLabel}
          </Empty>
        )}
        <div className="picker-list">
          {localList.map((item) => {
            const key = `${item.kind}:${item.id}`;
            return (
              <button
                key={key}
                className="picker-row"
                disabled={!!busyKey || (mode === "queue" && added.has(key))}
                onClick={() => void pick(item)}
              >
                {item.artworkUrl ? (
                  <RemoteImage
                    src={item.artworkUrl}
                    className="artwork"
                    pixels={120}
                  />
                ) : (
                  <span className="artwork image-placeholder">
                    {item.kind === "playlist" ? (
                      <Disc3 size={20} />
                    ) : (
                      <Music2 size={20} />
                    )}
                  </span>
                )}
                <span className="picker-copy">
                  <strong>{item.title}</strong>
                  <small>{subtitle(item)}</small>
                </span>
                <span
                  className={
                    "picker-action " +
                    (mode === "queue" && added.has(key) ? "added" : "")
                  }
                >
                  {actionIcon(item, key)}
                </span>
              </button>
            );
          })}
        </div>
        {hasMore && (
          <>
            <div ref={sentinel} className="picker-sentinel" aria-hidden="true" />
            <button
              className="text-button picker-more"
              onClick={() => setLimit((value) => value + 120)}
            >
              {t(
                `Показано ${localList.length} из ${localMatches.length} · Показать ещё`,
                `Showing ${localList.length} of ${localMatches.length} · Show more`,
              )}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

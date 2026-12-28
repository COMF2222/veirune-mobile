import { useState } from "react";
import { SmartEditor } from "./SmartEditor";
import { StationButton } from "./StationButton";
import {
  Play,
  Search,
  Plus,
  Settings,
  ArrowRight,
  Shuffle,
  Share2,
  Heart,
  Users,
  ThumbsDown,
  Download,
  BarChart3,
  Trophy,
  LogOut,
  Music2,
  Minus,
  X,
  History,
  ListMusic,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { api, request, invalidateRequests } from "./client";
import { useApp, go, run, signOut, refreshLibrary } from "./state";
import { useCloud, dislike, change, syncCloud } from "./cloud";
import { play, myWave, control } from "./player";
import { waveGreeting } from "./waveGreeting";
import {
  TrackList,
  PlaylistCards,
  RemoteImage,
  Status,
  Empty,
  Sheet,
  InputDialog,
  share,
  useResource,
  useText,
} from "./ui";
import { artist, type Track, type Playlist, type User } from "./types";
import { moodQuery } from "./mood";
import { ArtistCatalog } from "./ArtistCatalog";
import { CommunityHomeSection } from "./Community";

export function Home() {
  const t = useText();
  const likes = useApp((s) => s.likes),
    recent = useApp((s) => s.recent),
    lists = useApp((s) => s.playlists);
  const preferences = useCloud((s) => s.cloud.preferences);
  const [busy, setBusy] = useState(false),
    [modeOpen, setModeOpen] = useState(false);
  const [variation] = useState(
    () => crypto.getRandomValues(new Uint32Array(1))[0] % 4,
  );
  const greeting = waveGreeting(
    new Date().getHours(),
    preferences.language === "English",
    variation,
  );
  const modes = [
    ["Balanced", "Моя волна", "My Wave"],
    ["Familiar", "Любимое", "Favourites"],
    ["Discover", "Открытия", "Discovery"],
    ["Mood", "По настроению", "By mood"],
    ["NoRepeats", "Без повторов", "No repeats"],
  ];
  const selected = modes.find(
    (row) => row[0] === (preferences.wave_mode || "Balanced"),
  )!;
  const artists = [
    ...new Map(
      [...recent, ...likes]
        .flatMap((track) => (track.user ? [track.user] : []))
        .filter((user) => user?.username)
        .map((user) => [user.id || user.username, user]),
    ).values(),
  ].slice(0, 10);
  return (
    <>
      <div className="page-heading home-heading">
        <div>
          <p className="eyebrow">VEIRUNE / FOR YOU</p>
          <h1>{greeting}</h1>
          <p className="page-subtitle">
            {t(
              "Музыка, которая подходит твоему настроению",
              "Music that fits your mood",
            )}
          </p>
        </div>
        <div className="home-actions">
          <button
            className="icon-button home-refresh"
            aria-label={t("Обновить данные", "Refresh")}
            onClick={() =>
              void run(async () => {
                invalidateRequests();
                await refreshLibrary();
                await syncCloud();
              })
            }
          >
            <RefreshCw size={18} />
          </button>
          <button
            className="avatar-button"
            aria-label={t("Мой профиль", "My profile")}
            onClick={() => go("profile")}
          >
            <RemoteImage
              src={useApp((s) => s.me?.avatar_url)}
              className="avatar"
              pixels={200}
            />
          </button>
        </div>
      </div>
      <section className="wave-card">
        <div className="wave-art" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="wave-copy">
          <span className="wave-pill">
            <Sparkles size={13} />
            {t("Персонально для тебя", "Made for you")}
          </span>
          <p>{t("Твоя музыка. Твой ритм.", "Your music. Your rhythm.")}</p>
          <h2>{t("Поймай свою волну", "Find your flow")}</h2>
          <small>
            {t(
              "Любимое и новые открытия, под твой вкус",
              "Favourites and discoveries, made for your taste",
            )}
          </small>
          <div className="wave-actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void run(async () =>
                  play(await myWave(likes, recent), 0, true),
                ).finally(() => setBusy(false));
              }}
            >
              <Play size={18} fill="currentColor" />
              {busy
                ? t("Готовим…", "Getting ready…")
                : t("Новая волна", "Start My Wave")}
            </button>
            <button className="wave-mode" onClick={() => setModeOpen(true)}>
              {t(selected[1], selected[2])} <span>⌄</span>
            </button>
          </div>
        </div>
      </section>
      <div className="home-quick" role="navigation" aria-label={t("Быстрый доступ", "Quick access")}>
        <button
          onClick={() => {
            useApp.setState({ libraryTab: "likes" });
            go("library");
          }}
        >
          <span className="quick-icon quick-like">
            <Heart size={20} fill="currentColor" />
          </span>
          <span>
            <strong>{t("Любимое", "Liked")}</strong>
            <small>
              {likes.length
                ? `${likes.length} ${t("треков", "tracks")}`
                : t("Собери коллекцию", "Build a collection")}
            </small>
          </span>
        </button>
        <button
          onClick={() => {
            useApp.setState({ libraryTab: "history" });
            go("library");
          }}
        >
          <span className="quick-icon quick-history">
            <History size={20} />
          </span>
          <span>
            <strong>{t("История", "History")}</strong>
            <small>
              {recent.length
                ? `${recent.length} ${t("недавних", "recent")}`
                : t("Всё, что слушал", "What you played")}
            </small>
          </span>
        </button>
        <button
          onClick={() => {
            useApp.setState({ libraryTab: "playlists" });
            go("library");
          }}
        >
          <span className="quick-icon quick-playlists">
            <ListMusic size={20} />
          </span>
          <span>
            <strong>{t("Плейлисты", "Playlists")}</strong>
            <small>
              {lists.length
                ? `${lists.length} ${t("подборок", "collections")}`
                : t("Создай свою", "Create your own")}
            </small>
          </span>
        </button>
        <button onClick={() => go("offline")}>
          <span className="quick-icon quick-offline">
            <Download size={20} />
          </span>
          <span>
            <strong>{t("Офлайн", "Offline")}</strong>
            <small>{t("Без интернета", "Without internet")}</small>
          </span>
        </button>
      </div>
      {preferences.show_community !== false && <CommunityHomeSection />}
      {recent.length > 0 && (
        <section className="home-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                {t("ПРОДОЛЖИТЬ", "CONTINUE")}
              </span>
              <h2>{t("Продолжить слушать", "Continue listening")}</h2>
            </div>
            <button className="text-button" onClick={() => go("library")}>
              {t("Все", "All")}
              <ArrowRight size={16} />
            </button>
          </div>
          <TrackList tracks={recent.slice(0, 8)} layout="horizontal" />
        </section>
      )}
      {lists.length > 0 && (
        <section className="home-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                {t("КОЛЛЕКЦИЯ", "COLLECTION")}
              </span>
              <h2>
                {t("Твои подборки", "Your playlists")}{" "}
                <small>{lists.length}</small>
              </h2>
            </div>
            <button
              className="text-button"
              onClick={() => {
                useApp.setState({ libraryTab: "playlists" });
                go("library");
              }}
            >
              {t("Все", "All")} <ArrowRight size={16} />
            </button>
          </div>
          <PlaylistCards lists={lists.slice(0, 8)} layout="rail" />
        </section>
      )}
      {artists.length > 0 && (
        <section className="home-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                {t("АРТИСТЫ", "ARTISTS")}
              </span>
              <h2>{t("Твои артисты", "Your artists")}</h2>
            </div>
          </div>
          <div className="artist-rail">
            {artists.map((user) => (
              <button
                key={user!.id || user!.username}
                className="artist-pill"
                onClick={() => go("artist", user as User)}
              >
                <RemoteImage
                  src={user!.avatar_url}
                  className="artist-avatar"
                  pixels={200}
                />
                <strong>{user!.username}</strong>
              </button>
            ))}
          </div>
        </section>
      )}
      {!likes.length && !recent.length && (
        <Empty>
          {t(
            "Найди любимый трек и поставь лайк — волна подстроится под тебя.",
            "Find a favourite track and like it. My Wave will learn your taste.",
          )}
        </Empty>
      )}
      {modeOpen && (
        <Sheet
          title={t("Настроить волну", "My Wave settings")}
          onClose={() => setModeOpen(false)}
        >
          <div className="menu-list">
            {modes.map((row) => (
              <button
                className={
                  row[0] === (preferences.wave_mode || "Balanced")
                    ? "selected"
                    : ""
                }
                key={row[0]}
                onClick={() =>
                  void run(() => change("preferences", "wave_mode", row[0]))
                }
              >
                {t(row[1], row[2])}
                {row[0] === (preferences.wave_mode || "Balanced") ? " ✓" : ""}
              </button>
            ))}
          </div>
          {preferences.wave_mode === "Mood" && (
            <div className="chips">
              {[
                ["Calm", "Спокойно", "Calm"],
                ["Sad", "Грустно", "Sad"],
                ["Happy", "Весело", "Happy"],
                ["Workout", "Тренировка", "Workout"],
                ["Road", "В дороге", "On the road"],
              ].map((row) => (
                <button
                  key={row[0]}
                  aria-pressed={preferences.wave_mood === row[0]}
                  onClick={() =>
                    void run(() => change("preferences", "wave_mood", row[0]))
                  }
                >
                  {t(row[1], row[2])}
                </button>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

import { Identify } from './Identify';
export function SearchPage() {
  const t = useText();
  const [text, setText] = useState(useApp.getState().searchQuery),
    [query, setQuery] = useState(useApp.getState().searchQuery),
    [kind, setKind] = useState("tracks");
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(
        localStorage.getItem("veirune:search-history") || "[]",
      );
      return Array.isArray(raw)
        ? raw
            .filter((v): v is string => typeof v === "string" && !!v.trim())
            .slice(0, 8)
        : [];
    } catch {
      return [];
    }
  });
  const remember = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setHistory((current) => {
      const next = [clean, ...current.filter((v) => v !== clean)].slice(0, 8);
      try {
        localStorage.setItem("veirune:search-history", JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const search = (value: string, nextKind?: string) => {
    const clean = value.trim();
    if (!clean) return;
    remember(clean);
    setText(clean);
    setQuery(clean);
    if (nextKind) setKind(nextKind);
    useApp.setState({ searchQuery: clean });
  };
  const result = useResource(
    async () => {
      if (!query) return [];
      if (query.startsWith("https://soundcloud.com/")) {
        const found = await api.resolve(query);
        return [found];
      }
      if (kind === "lyrics") {
        const matches = await request<{ track: Track; excerpt: string }[]>(
          "/v1/mobile/lyrics",
          "POST",
          { action: "fragment", query },
        );
        return matches.map((v) => ({ ...v.track, lyricExcerpt: v.excerpt }));
      }
      return api.search(moodQuery(query), kind);
    },
    [query, kind],
    [] as (Track | Playlist | User)[],
  );
  return (
    <>
      <div className="page-heading search-heading">
        <div>
          <p className="eyebrow">VEIRUNE / SEARCH</p>
          <h1>{t("Поиск", "Search")}</h1>
        </div>
      </div>
      <form
        className="search-input"
        onSubmit={(e) => {
          e.preventDefault();
          search(text);
        }}
      >
        <Search size={20} />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(
            "Треки, настроение, строчка из песни…",
            "Tracks, mood, a line from a song…",
          )}
          aria-label={t("Поиск музыки", "Search music")}
          enterKeyHint="search"
        />
        <Identify english={t("ru","en")==="en"} search={value=>search(value, "tracks")} />
        {text && (
          <button
            type="button"
            className="icon-button search-clear"
            aria-label={t("Очистить поиск", "Clear search")}
            onClick={() => {
              setText("");
              setQuery("");
              useApp.setState({ searchQuery: "" });
            }}
          >
            <X size={18} />
          </button>
        )}
        <button
          className="icon-button search-submit"
          aria-label={t("Найти", "Search")}
        >
          <ArrowRight size={20} />
        </button>
      </form>
      <div className="chips search-tabs" role="tablist" aria-label={t("Тип поиска", "Search type")}>
        {[
          ["tracks", "Треки", "Tracks"],
          ["playlists", "Плейлисты", "Playlists"],
          ["users", "Люди", "People"],
          ["lyrics", "По тексту", "By lyrics"],
        ].map((row) => (
          <button
            aria-pressed={kind === row[0]}
            key={row[0]}
            onClick={() => setKind(row[0])}
          >
            {t(row[1], row[2])}
          </button>
        ))}
      </div>
      {!query ? (
        <>
          {history.length > 0 && (
            <section className="recent-searches">
              <div className="section-heading">
                <div>
                  <span className="section-kicker">
                    {t("ИСТОРИЯ", "HISTORY")}
                  </span>
                  <h2>{t("Недавние запросы", "Recent searches")}</h2>
                </div>
                <button
                  className="text-button"
                  onClick={() => {
                    setHistory([]);
                    try {
                      localStorage.removeItem("veirune:search-history");
                    } catch {}
                  }}
                >
                  {t("Очистить", "Clear")}
                </button>
              </div>
              <div className="recent-search-chips">
                {history.map((value) => (
                  <button key={value} onClick={() => search(value, "tracks")}>
                    <History size={14} />
                    {value}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="search-discovery">
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  {t("НАСТРОЕНИЕ", "MOOD")}
                </span>
                <h2>{t("Под настроение", "Find your mood")}</h2>
              </div>
            </div>
            <div className="mood-grid">
              {[
                ["грустно", "sad", "☾"],
                ["весело", "happy", "☀"],
                ["в дороге", "road trip", "↗"],
                ["на тренировке", "workout", "ϟ"],
                ["спокойно", "calm", "≈"],
                ["для работы", "focus", "◎"],
              ].map((row) => (
                <button
                  key={row[0]}
                  onClick={() => search(t(row[0], row[1]), "tracks")}
                >
                  <span>{row[2]}</span>
                  {t(row[0], row[1])}
                </button>
              ))}
            </div>
            <div className="search-tips">
              {[
                ["Phonk", "phonk"],
                ["Ambient", "ambient"],
                ["Hip-hop", "hip hop"],
                ["Lo-fi", "lofi"],
                ["Rock", "rock"],
                ["Electronic", "electronic"],
              ].map(([label, value]) => (
                <button
                  key={value}
                  onClick={() => search(label, "tracks")}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="result-summary">
            <span>{t("Результаты поиска", "Search results")}</span>
            <strong>{query}</strong>
          </div>
          <Status error={result.error} loading={result.loading} />
          {kind === "users" ? (
            <UserList users={(result.value as User[]) || []} />
          ) : kind === "playlists" ? (
            <PlaylistCards lists={(result.value as Playlist[]) || []} />
          ) : (
            <TrackList tracks={(result.value as Track[]) || []} />
          )}{" "}
          {!result.loading && !result.error && !result.value?.length && (
            <Empty>
              {t(
                "Ничего не найдено. Попробуй другой запрос.",
                "No results. Try another search.",
              )}
            </Empty>
          )}
        </>
      )}
    </>
  );
}

export function Library() {
  const t = useText();
  const [tab, setTab] = useState(useApp.getState().libraryTab),
    [filter, setFilter] = useState(""),
    [create, setCreate] = useState(false),
    [folder, setFolder] = useState<string | null>(null);
  const [smartEditor, setSmartEditor] = useState<string | null>(null);
  const [renameFolder, setRenameFolder] = useState(false);
  const likes = useApp((s) => s.likes),
    lists = useApp((s) => s.playlists),
    recent = useApp((s) => s.recent),
    cloud = useCloud((s) => s.cloud);
  const matches = (title: string) =>
    title.toLocaleLowerCase().includes(filter.toLocaleLowerCase());
  const selected = folder ? cloud.folders[folder] : null;
  const visibleTracks = (tab === "likes" ? likes : recent).filter((v) =>
    matches(v.title + " " + artist(v)),
  );
  const shelfCover = visibleTracks[0];
  return (
    <>
      <div className="page-heading library-heading">
        <div>
          <p className="eyebrow">VEIRUNE / LIBRARY</p>
          <h1>{t("Моя музыка", "Your library")}</h1>
        </div>
        <button
          className="icon-button accent-button"
          aria-label={t("Добавить", "Add")}
          onClick={() =>
            tab === "smart" ? setSmartEditor("") : setCreate(true)
          }
        >
          <Plus />
        </button>
      </div>
      <div className="library-quick">
        <button
          className="library-quick-tile tile-likes"
          onClick={() => {
            setTab("likes");
            useApp.setState({ libraryTab: "likes" });
            setFolder(null);
          }}
        >
          <span className="quick-icon">
            <Heart size={19} fill="currentColor" />
          </span>
          <strong>{t("Любимое", "Liked")}</strong>
          <small>{likes.length}</small>
        </button>
        <button
          className="library-quick-tile tile-history"
          onClick={() => {
            setTab("history");
            useApp.setState({ libraryTab: "history" });
            setFolder(null);
          }}
        >
          <span className="quick-icon">
            <History size={19} />
          </span>
          <strong>{t("История", "History")}</strong>
          <small>{recent.length}</small>
        </button>
        <button className="library-quick-tile tile-offline" onClick={() => go("offline")}>
          <span className="quick-icon">
            <Download size={19} />
          </span>
          <strong>{t("Офлайн", "Offline")}</strong>
          <small>{t("Скачано", "Saved")}</small>
        </button>
      </div>
      <label className="library-search">
        <Search size={18} />
        <input
          className="filter-input"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t("Найти в библиотеке", "Search your library")}
          aria-label={t("Найти в библиотеке", "Search your library")}
        />
        {filter && (
          <button
            type="button"
            className="icon-button"
            aria-label={t("Очистить", "Clear")}
            onClick={() => setFilter("")}
          >
            <X size={16} />
          </button>
        )}
      </label>
      <div className="chips library-tabs scroll-chips">
        {[
          ["likes", "Лайки", "Likes"],
          ["playlists", "Плейлисты", "Playlists"],
          ["albums", "Альбомы", "Albums"],
          ["history", "История", "History"],
          ["folders", "Папки", "Folders"],
          ["smart", "Умные подборки", "Smart playlists"],
        ].map((row) => (
          <button
            key={row[0]}
            aria-pressed={tab === row[0]}
            onClick={() => {
              setTab(row[0]);
              useApp.setState({ libraryTab: row[0] });
              setFolder(null);
            }}
          >
            {t(row[1], row[2])}
          </button>
        ))}
      </div>
      {tab === "likes" || tab === "history" ? (
        visibleTracks.length ? (
          <>
            <div className={"shelf-hero " + tab}>
              <div className="shelf-hero-art">
                <RemoteImage
                  src={
                    shelfCover?.artwork_url || shelfCover?.artwork?.["500x500"]
                  }
                  pixels={500}
                />
              </div>
              <div className="shelf-hero-copy">
                <span className="section-kicker">
                  {tab === "likes"
                    ? t("КОЛЛЕКЦИЯ", "COLLECTION")
                    : t("ИСТОРИЯ", "HISTORY")}
                </span>
                <h2>
                  {tab === "likes"
                    ? t("Любимые треки", "Liked tracks")
                    : t("Недавно слушали", "Recently played")}
                </h2>
                <small>
                  {visibleTracks.length} {t("треков", "tracks")}
                </small>
                <div className="shelf-hero-actions">
                  <button
                    className="primary"
                    onClick={() => void run(() => play(visibleTracks))}
                  >
                    <Play size={17} fill="currentColor" />
                    {t("Слушать", "Play")}
                  </button>
                  <button
                    className="icon-button"
                    aria-label={t("Перемешать", "Shuffle")}
                    onClick={() =>
                      void run(async () => {
                        await play(visibleTracks);
                        await control("shuffle");
                      })
                    }
                  >
                    <Shuffle size={18} />
                  </button>
                </div>
              </div>
            </div>
            <TrackList tracks={visibleTracks} />
          </>
        ) : (
          <Empty>
            {t("Здесь пока пусто", "Nothing here yet")}
          </Empty>
        )
      ) : tab === "folders" ? (
        <>
          {selected ? (
            <>
              <button className="text-button" onClick={() => setFolder(null)}>
                ← {t("Папки", "Folders")}
              </button>
              <h2>{selected.name}</h2>
              <div className="settings-actions">
                <button onClick={() => setRenameFolder(true)}>
                  {t("Переименовать", "Rename")}
                </button>
                <button
                  onClick={() =>
                    void run(() =>
                      change("folders", folder!, {
                        ...selected,
                        pinned: !selected.pinned,
                      }),
                    )
                  }
                >
                  {selected.pinned
                    ? t("Открепить", "Unpin")
                    : t("Закрепить", "Pin")}
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    void run(async () => {
                      await change("folders", folder!, null);
                      setFolder(null);
                    })
                  }
                >
                  {t("Удалить папку", "Delete folder")}
                </button>
              </div>
              <PlaylistCards
                lists={lists.filter((v) => selected.playlistIds.includes(v.id))}
              />
            </>
          ) : (
            <div className="menu-list">
              {Object.entries(cloud.folders)
                .filter(([, value]) => value)
                .sort(
                  ([, a], [, b]) =>
                    Number(b.pinned) - Number(a.pinned) || a.order - b.order,
                )
                .map(([id, value]) => (
                  <button key={id} onClick={() => setFolder(id)}>
                    {value.name} <small>{value.playlistIds.length}</small>
                  </button>
                ))}
              <button onClick={() => setCreate(true)}>
                <Plus />
                {t("Добавить папку", "Add folder")}
              </button>
            </div>
          )}
        </>
      ) : tab === "smart" ? (
        <div className="menu-list">
          {Object.entries(cloud.smartPlaylists)
            .filter(([, rule]) => rule)
            .map(([id, rule]) => (
              <div className="smart-row" key={id}>
                <button
                  onClick={() =>
                    void run(async () => {
                      const cutoff = Date.now() / 1000;
                      const tracks = likes
                        .filter(
                          (track) =>
                            (!rule.genre ||
                              (track.genre || "")
                                .toLowerCase()
                                .includes(rule.genre.toLowerCase())) &&
                            (!rule.addedDays ||
                              (cloud.likedAt[String(track.id)] || 0) >=
                                cutoff - rule.addedDays * 86400) &&
                            (!rule.unplayedDays ||
                              !cloud.tracks.some(
                                (row) =>
                                  row.trackId === track.id &&
                                  row.lastPlayed >=
                                    cutoff - rule.unplayedDays * 86400,
                              )),
                        )
                        .slice(0, rule.limit);
                      await play(tracks);
                    })
                  }
                >
                  {rule.name}
                  <Play size={18} />
                </button>
                <button
                  className="icon-button"
                  aria-label={t(`Изменить ${rule.name}`, `Edit ${rule.name}`)}
                  onClick={() => setSmartEditor(id)}
                >
                  <Settings size={18} />
                </button>
              </div>
            ))}
          <button onClick={() => setSmartEditor("")}>
            <Plus />
            {t("Новая подборка", "New smart playlist")}
          </button>
        </div>
      ) : (
        <PlaylistCards
          lists={lists.filter(
            (v) =>
              (tab === "albums"
                ? v.is_album || v.playlist_type === "album"
                : !v.is_album && v.playlist_type !== "album") &&
              matches(v.title),
          )}
        />
      )}
      {smartEditor !== null && (
        <SmartEditor
          id={smartEditor}
          initial={cloud.smartPlaylists[smartEditor]}
          onClose={() => setSmartEditor(null)}
        />
      )}
      {renameFolder && selected && (
        <InputDialog
          title={t("Название папки", "Folder name")}
          initial={selected.name}
          onClose={() => setRenameFolder(false)}
          onSubmit={(name) => change("folders", folder!, { ...selected, name })}
        />
      )}
      {create && (
        <InputDialog
          title={
            tab === "folders"
              ? t("Новая папка", "New folder")
              : t("Новый плейлист", "New playlist")
          }
          onClose={() => setCreate(false)}
          onSubmit={async (title) => {
            if (tab === "folders") {
              await change("folders", crypto.randomUUID(), {
                name: title,
                playlistIds: [],
                pinned: false,
                order: Object.keys(cloud.folders).length,
              });
            } else {
              await api.createPlaylist(title);
              await refreshLibrary();
            }
          }}
        />
      )}
    </>
  );
}

export function PlaylistPage() {
  const t = useText();
  const selected = useApp((s) => s.detail) as Playlist;
  const data = useResource(
    () => api.playlist(selected.id),
    [selected.id],
    selected,
  );
  const list = data.value || selected;
  const tracks = list.tracks || [];
  const me = useApp((s) => s.me);
  const [edit, setEdit] = useState(false),
    [rename, setRename] = useState(false),
    [folderOpen, setFolderOpen] = useState(false);
  const folders = useCloud((s) => s.cloud.folders);
  const own = list.user?.id === me?.id;
  return (
    <>
      <div className="collection-hero">
        <RemoteImage
          src={list.artwork_url || tracks[0]?.artwork_url}
          className="large-cover"
          pixels={1080}
        />
        <small>
          {list.is_album ? t("Альбом", "Album") : t("Плейлист", "Playlist")}
        </small>
        <h1>{list.title}</h1>
        <p>
          {list.user?.username} · {list.track_count || tracks.length}{" "}
          {t("треков", "tracks")}
        </p>
        <div className="collection-actions">
          <button
            className="primary"
            disabled={!tracks.length}
            onClick={() => void run(() => play(tracks))}
          >
            <Play size={18} fill="currentColor" />
            {t("Слушать", "Play")}
          </button>
          <StationButton kind="collection" tracks={tracks} />
          <button
            className="icon-button"
            aria-label={t("Перемешать", "Shuffle")}
            onClick={() =>
              void run(async () => {
                await play(tracks);
                const { control } = await import("./player");
                await control("shuffle");
              })
            }
          >
            <Shuffle />
          </button>
          <button
            className="icon-button"
            aria-label={t("Поделиться", "Share")}
            onClick={() => void run(() => share(list, "playlist"))}
          >
            <Share2 />
          </button>
          <button
            className="icon-button"
            aria-label={t("Действия", "Actions")}
            onClick={() => setEdit(true)}
          >
            <Plus />
          </button>
        </div>
      </div>
      <Status error={data.error} loading={data.loading} />
      <TrackList
        tracks={tracks}
        removable={own}
        onRemove={(track) =>
          void run(async () => {
            await api.editPlaylist(
              list,
              tracks.filter((t) => t.id !== track.id).map((t) => t.id),
            );
            useApp.setState((s) => ({ revision: s.revision + 1 }));
          })
        }
      />
      {edit && (
        <Sheet title={list.title} onClose={() => setEdit(false)}>
          <div className="menu-list">
            <button
              onClick={() => void run(() => api.likePlaylist(list.id, true))}
            >
              <Heart />
              {t("Добавить в библиотеку", "Save to library")}
            </button>
            <button
              onClick={() => {
                setEdit(false);
                setFolderOpen(true);
              }}
            >
              <Plus />
              {t("Добавить в папку", "Add to folder")}
            </button>
            {own && (
              <>
                <button
                  onClick={() => {
                    setEdit(false);
                    setRename(true);
                  }}
                >
                  {t("Переименовать", "Rename")}
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    void run(async () => {
                      await api.deletePlaylist(list.id);
                      await refreshLibrary();
                      go("library");
                    })
                  }
                >
                  {t("Удалить плейлист", "Delete playlist")}
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
      {rename && (
        <InputDialog
          title={t("Название плейлиста", "Playlist title")}
          initial={list.title}
          onClose={() => setRename(false)}
          onSubmit={async (title) => {
            await api.editPlaylist(
              list,
              tracks.map((t) => t.id),
              title,
            );
            useApp.setState((s) => ({ revision: s.revision + 1 }));
          }}
        />
      )}
      {folderOpen && (
        <Sheet
          title={t("Добавить в папку", "Add to folder")}
          onClose={() => setFolderOpen(false)}
        >
          <div className="menu-list">
            {Object.entries(folders)
              .filter(([, v]) => v)
              .map(([id, folder]) => (
                <button
                  key={id}
                  onClick={() =>
                    void run(async () => {
                      await change("folders", id, {
                        ...folder,
                        playlistIds: [
                          ...new Set([...folder.playlistIds, list.id]),
                        ],
                      });
                      setFolderOpen(false);
                    })
                  }
                >
                  {folder.name}
                </button>
              ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

export function UserList({ users }: { users: User[] }) {
  return (
    <div className="user-list">
      {users.map((user) => (
        <button key={user.id} onClick={() => go("artist", user)}>
          <RemoteImage src={user.avatar_url} className="avatar" />
          <strong>{user.username}</strong>
          <ArrowRight size={18} />
        </button>
      ))}
    </div>
  );
}
export function Following({ embedded = false }: { embedded?: boolean } = {}) {
  const t = useText(),
    data = useResource(() => api.following(), []);
  const [query, setQuery] = useState("");
  return (
    <>
      {embedded ? (
        <h2>{t("Подписки", "Following")}</h2>
      ) : (
        <h1>{t("Подписки", "Following")}</h1>
      )}
      <input
        aria-label={t("Найти человека", "Find a person")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("Найти человека", "Find a person")}
      />
      <Status error={data.error} loading={data.loading} />
      <UserList
        users={(data.value || []).filter((v) =>
          v.username.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
        )}
      />
    </>
  );
}
export function ArtistPage() {
  const t = useText();
  const user = useApp((s) => s.detail) as User;
  const me = useApp((s) => s.me);
  const isOwn = me?.id === user.id;
  const profile = useResource(() => api.user(user.id), [user.id], user),
    data = useResource(() => api.userTracks(user.id), [user.id], []);
  const lists = useResource(
    () => (isOwn ? api.playlists() : api.userPlaylists(user.id)),
    [user.id, isOwn],
    [],
  );
  const following = useResource(() => api.following(), []);
  const followed =
    following.value?.some((person) => person.id === user.id) === true;
  const [followBusy, setFollowBusy] = useState(false);
  return (
    <>
      <div className="collection-hero">
        <RemoteImage
          src={profile.value?.avatar_url}
          className="profile-cover"
        />
        <h1>{profile.value?.username}</h1>
        {profile.value?.description && (
          <details className="artist-bio">
            <summary>{t("Об артисте", "About the artist")}</summary>
            <p>{profile.value.description}</p>
          </details>
        )}
        <div className="collection-actions">
          <StationButton kind="artist" tracks={data.value || []} />
          {!isOwn && (
            <button
              className="primary"
              disabled={followBusy || following.loading}
              aria-pressed={followed}
              onClick={() => {
                setFollowBusy(true);
                void run(async () => {
                  await api.follow(user.id, !followed);
                  useApp.setState((state) => ({
                    revision: state.revision + 1,
                  }));
                }).finally(() => setFollowBusy(false));
              }}
            >
              {followed ? <Minus size={18} /> : <Plus size={18} />}
              {followed
                ? t("Отписаться", "Unfollow")
                : t("Подписаться", "Follow")}
            </button>
          )}
        </div>
      </div>
      <Status error={profile.error} />
      <ArtistCatalog
        key={user.id}
        userId={user.id}
        tracks={data}
        lists={lists}
        ownSections={
          isOwn
            ? {
                following: <Following embedded />,
                dislikes: <Dislikes embedded />,
              }
            : undefined
        }
      />
    </>
  );
}
export function Profile() {
  const t = useText();
  const me = useApp((s) => s.me);
  const likes = useApp((s) => s.likes),
    lists = useApp((s) => s.playlists);
  const groups = [
    [
      t("Музыка", "Music"),
      [
        ["following", Users, "Подписки", "Following"],
        ["offline", Download, "Офлайн", "Offline"],
        ["imports", Music2, "Импорт музыки", "Import music"],
        ["dislikes", ThumbsDown, "Дизлайки", "Dislikes"],
      ],
    ],
    [
      t("Активность", "Activity"),
      [
        ["statistics", BarChart3, "Моя статистика", "My statistics"],
        ["leaderboard", Trophy, "Лидерборд", "Leaderboard"],
      ],
    ],
  ] as const;
  return (
    <>
      <div className="profile-hero">
        <button
          className="profile-settings"
          aria-label={t("Настройки", "Settings")}
          onClick={() => go("settings")}
        >
          <Settings size={19} />
        </button>
        <RemoteImage
          src={me?.avatar_url}
          className="profile-cover"
          pixels={500}
        />
        <p className="eyebrow">YOUR VEIRUNE</p>
        <h1>{me?.username}</h1>
        <p className="profile-handle">@{me?.username}</p>
        <div className="profile-stats">
          <div>
            <strong>{me?.followers_count ?? "—"}</strong>
            <span>{t("подписчиков", "followers")}</span>
          </div>
          <div>
            <strong>{likes.length}</strong>
            <span>{t("лайков", "likes")}</span>
          </div>
          <div>
            <strong>{lists.length}</strong>
            <span>{t("плейлистов", "playlists")}</span>
          </div>
        </div>
      </div>
      <div className="profile-menu">
        {me && (
          <button onClick={() => go("artist", me)}>
            <Users />
            {t("Профиль SoundCloud", "SoundCloud profile")}
            <ArrowRight size={18} />
          </button>
        )}
        {groups.map(([label, rows]) => (
          <div className="profile-group" key={label}>
            <span className="menu-label">{label}</span>
            {rows.map(([page, Icon, ru, en]) => (
              <button key={page} onClick={() => go(page)}>
                <Icon />
                {t(ru, en)}
                <ArrowRight size={18} />
              </button>
            ))}
          </div>
        ))}
      </div>
      <button
        className="profile-signout"
        onClick={() => void run(signOut)}
      >
        <LogOut size={18} />
        {t("Выйти из аккаунта", "Sign out")}
      </button>
    </>
  );
}
export function Dislikes({ embedded = false }: { embedded?: boolean } = {}) {
  const t = useText();
  const values = useCloud((s) => s.cloud.trackFeedback);
  const tracks = Object.values(values)
    .filter((v) => v.disliked)
    .map((v) => ({
      id: v.track.id,
      title: v.track.title,
      duration: v.track.durationMs,
      artwork_url: v.track.artworkUrl,
      permalink_url: v.track.permalinkUrl,
      metadata_artist: v.track.artist,
      genre: v.track.genre,
    }));
  return (
    <>
      {embedded ? (
        <h2>{t("Дизлайки", "Dislikes")}</h2>
      ) : (
        <h1>{t("Дизлайки", "Dislikes")}</h1>
      )}
      <p className="muted">
        {t(
          "Эти треки исключены из рекомендаций.",
          "These tracks are excluded from recommendations.",
        )}
      </p>
      {tracks.length ? (
        <TrackList tracks={tracks} />
      ) : (
        <Empty>{t("Здесь пока пусто", "Nothing here yet")}</Empty>
      )}
    </>
  );
}

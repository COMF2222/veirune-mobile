import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { api } from "./client";
import { useApp, run } from "./state";
import { useCloud } from "./cloud";
import { RemoteImage, Status, useResource, useText } from "./ui";
import { listenerLabel } from "./communityLabels";
import { play } from "./player";
import { artist } from "./types";
import type { CommunityHome } from "./communityTypes";

function useCommunityHome() {
  const account = useApp((s) => s.me?.id);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setRevision((v) => v + 1);
    };
    const timer = setInterval(refresh, 300000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return useResource(() => api.community<CommunityHome>("home"), [
    account,
    revision,
  ]);
}
export function CommunityHomeSection() {
  const t = useText();
  const english =
    useCloud((s) => s.cloud.preferences.language) === "English";
  const data = useCommunityHome();
  const [period, setPeriod] = useState<"today" | "yesterday" | "week">("today");
  const rows = data.value?.[period] || [];
  const tracks = rows.map((r) => r.track);
  return (
    <section className="community-home" aria-busy={data.loading}>
      <div className="section-heading popular-heading">
        <div>
          <span className="section-kicker">VEIRUNE CHARTS</span>
          <h2>{t("Популярное в Veirune", "Popular in Veirune")}</h2>
        </div>
        {rows.length > 0 && (
          <button
            className="text-button"
            onClick={() => void run(() => play(tracks))}
          >
            {t("Слушать всё", "Play all")}
          </button>
        )}
      </div>
      <div
        className="chips period-chips"
        role="group"
        aria-label={t("Период популярного", "Popular period")}
      >
        {(
          [
            ["today", "Сегодня", "Today"],
            ["yesterday", "Вчера", "Yesterday"],
            ["week", "За неделю", "This week"],
          ] as const
        ).map(([key, ru, en]) => (
          <button
            key={key}
            aria-pressed={period === key}
            onClick={() => setPeriod(key)}
          >
            {t(ru, en)}
          </button>
        ))}
      </div>
      <Status error={data.error} loading={data.loading && !data.value} />
      {rows.length > 0 && (
        <div className="popular-rail">
          {rows.map((row, index) => (
            <button
              key={row.trackId}
              className={"popular-card " + (index < 3 ? "top" : "")}
              onClick={() => void run(() => play(tracks, index))}
              aria-label={`${t("Слушать", "Play")} ${row.track.title}`}
            >
              <span className="popular-art">
                <RemoteImage
                  src={
                    row.track.artwork_url || row.track.artwork?.["500x500"]
                  }
                  pixels={500}
                />
                <span className="popular-rank">{index + 1}</span>
                <span className="popular-play" aria-hidden="true">
                  <Play size={18} fill="currentColor" />
                </span>
              </span>
              <strong>{row.track.title}</strong>
              <small>{artist(row.track)}</small>
              {row.listeners != null && (
                <em>{listenerLabel(row.listeners, english)}</em>
              )}
            </button>
          ))}
        </div>
      )}
      {!data.error && !data.loading && !rows.length && (
        <p className="empty">
          {t(
            "Пока нет данных за этот период.",
            "No listening data for this period yet.",
          )}
        </p>
      )}
    </section>
  );
}

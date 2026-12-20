import type { Track } from "./types";
export type CommunityEntry = {
  trackId: number;
  track: Track;
  listeners?: number;
};
export type CommunityHome = {
  today: CommunityEntry[];
  yesterday: CommunityEntry[];
  week: CommunityEntry[];
  day: string;
  timezone: string;
};

import type { Conversation } from "./chatTypes.ts";

export type ChatFilter = "all" | "direct" | "group" | "unread";

export function conversationTitle(
  item: Conversation,
  fallback = "",
): string {
  return item.title?.trim() || item.peer?.username || fallback;
}

export function conversationPreview(
  item: Conversation,
  meId: number,
  emptyLabel: string,
): string {
  const last = item.lastMessage;
  if (!last) return emptyLabel;
  const body = last.text.trim() || last.attachment?.title || emptyLabel;
  if (item.kind === "group" && last.senderId !== meId && last.sender?.username)
    return `${last.sender.username}: ${body}`;
  return body;
}

export function conversationsFor(
  items: Conversation[],
  filter: ChatFilter,
  query: string,
): Conversation[] {
  const needle = query.trim().toLocaleLowerCase();
  return items.filter((item) => {
    const group = item.kind === "group";
    if (filter === "direct" && group) return false;
    if (filter === "group" && !group) return false;
    if (filter === "unread" && item.unread <= 0) return false;
    if (!needle) return true;
    const haystack = [
      item.title,
      item.peer?.username,
      item.lastMessage?.text,
      item.lastMessage?.attachment?.title,
      item.lastMessage?.sender?.username,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();
    return haystack.includes(needle);
  });
}

export function conversationCounts(
  items: Conversation[],
): Record<ChatFilter, number> {
  return {
    all: items.length,
    direct: items.filter((item) => item.kind !== "group").length,
    group: items.filter((item) => item.kind === "group").length,
    unread: items.filter((item) => item.unread > 0).length,
  };
}

export function chatTimeLabel(
  timestampMs: number,
  nowMs = Date.now(),
  locale = "ru-RU",
): string {
  const date = new Date(timestampMs);
  const now = new Date(nowMs);
  if (date.toDateString() === now.toDateString())
    return date.toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
  const yesterday = new Date(nowMs - 86_400_000);
  if (date.toDateString() === yesterday.toDateString())
    return locale.toLowerCase().startsWith("ru") ? "Вчера" : "Yesterday";
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear()
      ? {}
      : { year: "2-digit" as const }),
  });
}

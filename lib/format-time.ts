export function formatTime12h(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatLastSeen(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const now = Date.now();
  const diffMs = Math.max(0, now - ts);
  if (diffMs < 60_000) {
    return "Last seen just now";
  }
  const d = new Date(ts);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const timeStr = formatTime12h(ts);

  if (d.toDateString() === today.toDateString()) {
    return `Last seen today at ${timeStr}`;
  }
  if (d.toDateString() === yesterday.toDateString()) {
    return `Last seen yesterday at ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
  return `Last seen ${dateStr} at ${timeStr}`;
}

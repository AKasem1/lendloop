const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatDate(iso: string): string {
  return MONTH_DAY.format(new Date(`${iso}T00:00:00Z`));
}

export function formatRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  const [s, e] = [formatDate(start), formatDate(end)];
  const [sMonth] = s.split(" ");
  const [eMonth, eDay] = e.split(" ");
  return sMonth === eMonth ? `${s}–${eDay}` : `${s} – ${e}`;
}

export function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(timestamp: number, now = Date.now()): string {
  const seconds = Math.round((timestamp - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return RELATIVE.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

// Matches Convex's overdue rule: approved and past its end date in UTC.
export function isOverdue(status: string, endDate: string): boolean {
  return status === "approved" && endDate < new Date().toISOString().slice(0, 10);
}

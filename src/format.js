const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toDate(value) {
  if (value === null || value === undefined || value === "") return null;
  let date;
  if (typeof value === "number") date = new Date(value);
  else if (/^\d{4}-\d{2}-\d{2}$/.test(String(value)))
    date = new Date(String(value) + "T00:00:00Z");
  else date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Format a date as English "14 Dec 2026". Date-only strings are treated as UTC
 * so the calendar day never shifts.
 */
export function formatDate(value) {
  const date = toDate(value);
  if (!date) return value === 0 ? "0 Jan 1970" : "";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * Human-readable 7-day cycle range from its Day 1 (Monday), e.g.
 * "14–20 Dec 2026" or "28 Dec 2026 – 3 Jan 2027".
 */
export function formatCycleRange(value, days = 7) {
  const start = toDate(value);
  if (!start) return "";
  const end = new Date(start.getTime() + (days - 1) * 86400000);
  const d1 = start.getUTCDate();
  const d2 = end.getUTCDate();
  const m1 = MONTHS[start.getUTCMonth()];
  const m2 = MONTHS[end.getUTCMonth()];
  const y1 = start.getUTCFullYear();
  const y2 = end.getUTCFullYear();
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${m1} ${y1}`;
  if (y1 === y2) return `${d1} ${m1} – ${d2} ${m2} ${y1}`;
  return `${d1} ${m1} ${y1} – ${d2} ${m2} ${y2}`;
}

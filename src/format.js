const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const WIB_OFFSET = 7 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

const isDateOnly = (value) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

function toDate(value) {
  if (value === null || value === undefined || value === "") return null;
  let date;
  if (typeof value === "number") date = new Date(value);
  else if (isDateOnly(String(value)))
    date = new Date(String(value) + "T00:00:00Z");
  else date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDisplayParts(value) {
  const date = toDate(value);
  if (!date) return null;
  const dateOnly = isDateOnly(value);
  const display = dateOnly ? date : new Date(date.getTime() + WIB_OFFSET);
  return {
    dateOnly,
    day: display.getUTCDate(),
    month: display.getUTCMonth(),
    year: display.getUTCFullYear(),
    weekday: display.getUTCDay(),
    hours: display.getUTCHours(),
    minutes: display.getUTCMinutes(),
  };
}

const pad2 = (value) => String(value).padStart(2, "0");
const timeLabel = (parts) =>
  `${pad2(parts.hours)}.${pad2(parts.minutes)} WIB`;

function dateLabel(parts, { short = false, weekday = false } = {}) {
  const month = (short ? MONTHS_SHORT : MONTHS)[parts.month];
  const prefix = weekday ? `${DAYS[parts.weekday]}, ` : "";
  return `${prefix}${parts.day} ${month} ${parts.year}`;
}

function rangeLabel(start, end, { short = false } = {}) {
  const months = short ? MONTHS_SHORT : MONTHS;
  if (
    start.year === end.year &&
    start.month === end.month &&
    start.day === end.day
  )
    return `${start.day} ${months[start.month]} ${start.year}`;
  if (start.year === end.year && start.month === end.month)
    return `${start.day}–${end.day} ${months[start.month]} ${start.year}`;
  if (start.year === end.year)
    return `${start.day} ${months[start.month]} – ${end.day} ${months[end.month]} ${start.year}`;
  return `${start.day} ${months[start.month]} ${start.year} – ${end.day} ${months[end.month]} ${end.year}`;
}

/**
 * Format tanggal panjang berbahasa Indonesia, mis. "14 Desember 2026".
 * String tanggal (YYYY-MM-DD) diperlakukan sebagai tanggal kalender;
 * timestamp dikonversi ke WIB (Asia/Jakarta).
 */
export function formatDate(value, options = {}) {
  const parts = toDisplayParts(value);
  if (!parts) return value === 0 ? "1 Januari 1970" : "";
  return dateLabel(parts, options);
}

export function formatDateShort(value, options = {}) {
  return formatDate(value, { ...options, short: true });
}

/**
 * Format tanggal + jam WIB, mis. "14 Desember 2026 · 08.30 WIB".
 */
export function formatDateTime(value, options = {}) {
  const parts = toDisplayParts(value);
  if (!parts) return value === 0 ? "1 Januari 1970" : "";
  const label = dateLabel(parts, options);
  if (parts.dateOnly) return label;
  return `${label} · ${timeLabel(parts)}`;
}

export function formatDateTimeShort(value) {
  const parts = toDisplayParts(value);
  if (!parts) return value === 0 ? "1 Januari 1970" : "";
  const label = dateLabel(parts, { short: true });
  if (parts.dateOnly) return label;
  return `${label}, ${pad2(parts.hours)}.${pad2(parts.minutes)}`;
}

/**
 * Rentang tanggal ringkas, mis. "28 Desember 2026 – 3 Januari 2027".
 */
export function formatDateRange(startValue, endValue, options = {}) {
  const start = toDisplayParts(startValue);
  const end = toDisplayParts(endValue);
  if (!start || !end) return "";
  return rangeLabel(start, end, options);
}

/**
 * Rentang cycle 7 hari dari Day 1 (Senin), mis. "14–20 Desember 2026".
 */
export function formatCycleRange(value, days = 7) {
  const start = toDisplayParts(value);
  if (!start) return "";
  const endDate = new Date(
    Date.UTC(start.year, start.month, start.day) + (days - 1) * DAY,
  );
  const end = {
    day: endDate.getUTCDate(),
    month: endDate.getUTCMonth(),
    year: endDate.getUTCFullYear(),
  };
  return rangeLabel(start, end);
}

/**
 * Rentang cycle dengan endDate opsional; jika kosong memakai default 7 hari.
 */
export function formatCyclePeriod(day1Value, endValue, days = 7) {
  const start = toDisplayParts(day1Value);
  if (!start) return "";
  const end = endValue ? toDisplayParts(endValue) : null;
  if (!end) return formatCycleRange(day1Value, days);
  return rangeLabel(start, end);
}

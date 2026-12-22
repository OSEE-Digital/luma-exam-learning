import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDate,
  formatDateShort,
  formatDateTime,
  formatDateTimeShort,
  formatDateRange,
  formatCycleRange,
  formatCyclePeriod,
} from "../src/format.js";

test("formatDate renders Indonesian long dates and converts timestamps to WIB", () => {
  assert.equal(formatDate("2026-12-14"), "14 Desember 2026");
  assert.equal(formatDate("2026-10-25T18:30:00.000Z"), "26 Oktober 2026");
  assert.equal(formatDate("2026-12-14", { weekday: true }), "Senin, 14 Desember 2026");
  assert.equal(formatDateShort("2026-12-14"), "14 Des 2026");
  assert.equal(formatDate(""), "");
});

test("formatDateTime renders readable time in WIB", () => {
  assert.equal(
    formatDateTime("2026-12-14T01:30:00.000Z"),
    "14 Desember 2026 · 08.30 WIB",
  );
  assert.equal(
    formatDateTimeShort("2026-12-14T01:30:00.000Z"),
    "14 Des 2026, 08.30",
  );
  assert.equal(formatDateTime("2026-12-14"), "14 Desember 2026");
});

test("formatDateRange and cycle formatters are compact and readable", () => {
  assert.equal(formatDateRange("2026-12-14", "2026-12-20"), "14–20 Desember 2026");
  assert.equal(
    formatDateRange("2026-12-28", "2027-01-03"),
    "28 Desember 2026 – 3 Januari 2027",
  );
  assert.equal(formatCycleRange("2026-12-14"), "14–20 Desember 2026");
  assert.equal(
    formatCycleRange("2026-12-28"),
    "28 Desember 2026 – 3 Januari 2027",
  );
  assert.equal(
    formatCyclePeriod("2026-12-21", "2026-12-27"),
    "21–27 Desember 2026",
  );
  assert.equal(
    formatCyclePeriod("2026-12-21", null),
    "21–27 Desember 2026",
  );
});

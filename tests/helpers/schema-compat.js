import assert from "node:assert/strict";

const norm = (sql) => sql.replace(/\s+/g, " ").trim();

/**
 * Assert that `after` is a non-destructive, additive evolution of `before`.
 * - Every element present in `before` must still exist.
 * - Non-`users` tables/indexes must be byte-identical.
 * - The `users` table may gain columns (ALTER TABLE appends), but its base
 *   declaration must be preserved.
 * New tables/indexes introduced after `before` are allowed.
 */
export function assertSchemaCompatible(before, after) {
  const now = new Map(after.map((x) => [x.name, x.sql]));
  for (const { name, sql } of before) {
    assert.ok(now.has(name), `schema element removed: ${name}`);
    if (name === "users") {
      const base = norm(sql).replace(/\)$/, "").trim();
      assert.ok(
        norm(now.get(name)).startsWith(base),
        "users base columns were not preserved",
      );
    } else {
      assert.equal(now.get(name), sql, `schema element changed: ${name}`);
    }
  }
}

/**
 * Re-read the tables captured in `before` (a map of table -> old row objects)
 * from `currentDb`, selecting only the columns that existed before. This keeps
 * row-preservation checks meaningful when new columns are added additively.
 */
export function snapshotRowsByOldColumns(currentDb, before) {
  return Object.fromEntries(
    Object.entries(before).map(([table, rows]) => {
      const columns = rows[0] ? Object.keys(rows[0]) : [];
      const sql = columns.length
        ? `SELECT ${columns.map((c) => `"${c}"`).join(",")} FROM ${table} ORDER BY rowid`
        : `SELECT * FROM ${table} ORDER BY rowid`;
      return [table, currentDb.prepare(sql).all()];
    }),
  );
}

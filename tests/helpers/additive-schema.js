import assert from "node:assert/strict";

export const DECLARED_ADDITIVE_TABLES = [
  "chat_messages",
  "chat_threads",
  "quiz_decks",
  "quiz_room_participants",
  "quiz_rooms",
  "quiz_sessions",
  "user_profiles",
];

export const DECLARED_ADDITIVE_OBJECTS = new Set([
  ...DECLARED_ADDITIVE_TABLES,
  "chat_messages_thread",
  "chat_threads_student",
  "chat_threads_target",
  "quiz_sessions_user",
]);

/**
 * Verifies an additive schema upgrade:
 * - Every predecessor SQL object definition is unchanged
 * - Only explicitly declared new objects are added
 * - Every predecessor table's rows are unchanged
 * - Every new additive table starts with 0 rows (no invented historical rows)
 */
export function assertAdditiveUpgrade(currentDb, oldSchema, oldRows) {
  const currentSchema = currentDb
    .prepare(
      "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
    )
    .all();

  const oldNames = new Set(oldSchema.map((s) => s.name));
  const preserved = currentSchema.filter((s) => oldNames.has(s.name));
  const added = currentSchema.filter((s) => !oldNames.has(s.name));

  assert.deepEqual(preserved, oldSchema, "Predecessor SQL definitions changed");
  for (const obj of added) {
    assert.ok(
      DECLARED_ADDITIVE_OBJECTS.has(obj.name),
      `Undeclared new SQL object: ${obj.name}`,
    );
  }

  for (const [tableName, expectedRows] of Object.entries(oldRows)) {
    const actualRows = currentDb
      .prepare("SELECT * FROM " + tableName + " ORDER BY rowid")
      .all();
    assert.deepEqual(actualRows, expectedRows, `Predecessor rows drifted: ${tableName}`);
  }

  for (const newTable of DECLARED_ADDITIVE_TABLES) {
    if (oldNames.has(newTable)) continue;
    const count = currentDb.prepare("SELECT count(*) n FROM " + newTable).get().n;
    assert.equal(count, 0, `Invented historical rows in additive table ${newTable}`);
  }
}

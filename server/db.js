import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { installProfilesSchema } from "./profiles.js";
export function openDatabase(filename = "data/luma.sqlite") {
  if (filename !== ":memory:")
    mkdirSync(dirname(resolve(filename)), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 40),
 email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
 daily_goal INTEGER NOT NULL DEFAULT 20 CHECK(daily_goal IN (10,20,30)),
 xp INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0), hearts INTEGER NOT NULL DEFAULT 5 CHECK(hearts BETWEEN 0 AND 5),
 streak INTEGER NOT NULL DEFAULT 0, last_study_day TEXT, active_course_id TEXT);
 CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);`);
  try {
    transact(db, () => {
      const columns = db.prepare("PRAGMA table_info(users)").all();
      if (!columns.some((c) => c.name === "active_course_id")) {
        db.exec("ALTER TABLE users ADD COLUMN active_course_id TEXT");
        db.prepare("UPDATE users SET active_course_id=?").run("foundation-a1");
      }
    });
  } catch (error) {
    db.close();
    throw error;
  }
  installProfilesSchema(db);
  return db;
}
export function transact(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

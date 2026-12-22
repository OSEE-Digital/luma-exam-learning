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
      const has = (name) => columns.some((c) => c.name === name);
      if (!has("active_course_id")) {
        db.exec("ALTER TABLE users ADD COLUMN active_course_id TEXT");
        db.prepare("UPDATE users SET active_course_id=?").run("foundation-a1");
      }
      if (!has("role"))
        db.exec(
          "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'murid'",
        );
      if (!has("teacher_id"))
        db.exec("ALTER TABLE users ADD COLUMN teacher_id TEXT");
      if (!has("payment_status"))
        db.exec("ALTER TABLE users ADD COLUMN payment_status TEXT");
      if (!has("avatar_id"))
        db.exec("ALTER TABLE users ADD COLUMN avatar_id TEXT");
      db.exec(`CREATE TABLE IF NOT EXISTS cycles (
        id TEXT PRIMARY KEY,
        day1_date TEXT NOT NULL,
        label TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','closed')),
        created_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS cycles_day1 ON cycles(day1_date);
      CREATE TABLE IF NOT EXISTS enrollments (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        teacher_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        day1_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','withdrawn')),
        created_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS enrollment_user_active ON enrollments(user_id) WHERE status='active';
      CREATE INDEX IF NOT EXISTS enrollment_teacher ON enrollments(teacher_id);
      CREATE TABLE IF NOT EXISTS materials (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK(type IN ('text','video','audio')),
        title TEXT NOT NULL,
        section TEXT NOT NULL CHECK(section IN ('listening','structure','written','reading')),
        body TEXT,
        url TEXT,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS material_progress (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        material_id TEXT NOT NULL,
        completed_at INTEGER NOT NULL,
        PRIMARY KEY(user_id,material_id)
      );
      CREATE TABLE IF NOT EXISTS quizzes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        section TEXT NOT NULL CHECK(section IN ('listening','structure','written','reading')),
        time_limit INTEGER,
        questions TEXT NOT NULL,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS quiz_attempts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        quiz_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')),
        state TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS quiz_receipts (
        attempt_id TEXT REFERENCES quiz_attempts(id) ON DELETE CASCADE,
        request_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        response TEXT NOT NULL,
        PRIMARY KEY(attempt_id,request_id)
      );
      CREATE TABLE IF NOT EXISTS assignments (
        id TEXT PRIMARY KEY,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 7),
        kind TEXT NOT NULL CHECK(kind IN ('material','quiz')),
        ref_id TEXT NOT NULL,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS assignments_cycle ON assignments(cycle_id,day);
      CREATE TABLE IF NOT EXISTS class_sessions (
        id TEXT PRIMARY KEY,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        day INTEGER NOT NULL CHECK(day IN (1,3,5)),
        room_url TEXT NOT NULL,
        scheduled_at INTEGER,
        started_at INTEGER,
        created_at INTEGER NOT NULL,
        UNIQUE(cycle_id,day)
      );
      CREATE TABLE IF NOT EXISTS attendance (
        session_id TEXT NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY(session_id,user_id)
      );
      CREATE TABLE IF NOT EXISTS vouchers (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL CHECK(type IN ('mockup','official')),
        status TEXT NOT NULL DEFAULT 'unused' CHECK(status IN ('unused','assigned','used')),
        expires_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS voucher_grants (
        id TEXT PRIMARY KEY,
        enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
        voucher_id TEXT NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK(type IN ('mockup','official')),
        created_at INTEGER NOT NULL,
        used_at INTEGER,
        UNIQUE(voucher_id)
      );
      CREATE INDEX IF NOT EXISTS voucher_grants_enrollment ON voucher_grants(enrollment_id);
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','refunded')),
        amount INTEGER,
        provider_ref TEXT,
        created_at INTEGER NOT NULL,
        paid_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id);
      CREATE TABLE IF NOT EXISTS question_bank (
        id TEXT PRIMARY KEY,
        subject TEXT NOT NULL CHECK(subject IN ('listening','structure','written','reading')),
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS question_bank_subject ON question_bank(subject);
      CREATE TABLE IF NOT EXISTS question_rotation (
        id TEXT PRIMARY KEY,
        cycle_week TEXT NOT NULL,
        subject TEXT NOT NULL,
        item_ids TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE(cycle_week, subject)
      );
      CREATE TABLE IF NOT EXISTS bank_materials (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        section TEXT,
        test_type TEXT,
        title TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS bank_materials_kind ON bank_materials(kind);
      CREATE TABLE IF NOT EXISTS quiz_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')),
        state TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS quiz_session_receipts (
        attempt_id TEXT REFERENCES quiz_sessions(id) ON DELETE CASCADE,
        request_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        response TEXT NOT NULL,
        PRIMARY KEY(attempt_id, request_id)
      );
      CREATE TABLE IF NOT EXISTS support_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        recipient_role TEXT NOT NULL CHECK(recipient_role IN ('guru','admin')),
        teacher_id TEXT,
        body TEXT NOT NULL,
        provider_status TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS support_replies (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider_message_id TEXT NOT NULL UNIQUE,
        sender_label TEXT,
        sender_user_id TEXT,
        thread_role TEXT,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS support_reads (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        last_read_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cycle_blueprint_config (
        cycle_id TEXT PRIMARY KEY REFERENCES cycles(id) ON DELETE CASCADE,
        enabled INTEGER NOT NULL DEFAULT 0,
        drip_policy TEXT NOT NULL DEFAULT 'completion' CHECK(drip_policy IN ('completion','time')),
        live_provider TEXT NOT NULL DEFAULT 'jitsi' CHECK(live_provider IN ('jitsi','zoom')),
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS diagnostic_results (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        assessment_type TEXT NOT NULL CHECK(assessment_type IN ('pre_test','post_test')),
        attempt_ref TEXT NOT NULL,
        total_score INTEGER,
        subtopics TEXT,
        weak_topics TEXT,
        raw TEXT,
        created_at INTEGER NOT NULL,
        UNIQUE(user_id, assessment_type, attempt_ref)
      );
      CREATE TABLE IF NOT EXISTS sync_events (
        event_id TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS additional_unlocks (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        material_id TEXT NOT NULL,
        topic TEXT,
        created_at INTEGER NOT NULL,
        UNIQUE(user_id, cycle_id, material_id)
      );
      CREATE TABLE IF NOT EXISTS blueprint_node_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        day INTEGER NOT NULL CHECK(day BETWEEN 2 AND 6),
        node TEXT NOT NULL CHECK(node IN ('listening','structure','written','additional','roblox')),
        completed_at INTEGER NOT NULL,
        UNIQUE(user_id, cycle_id, day, node)
      );
      CREATE TABLE IF NOT EXISTS roblox_codes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        day INTEGER NOT NULL CHECK(day BETWEEN 2 AND 6),
        expires_at INTEGER,
        redeemed_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS certificates (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        issued_at INTEGER NOT NULL,
        UNIQUE(user_id, cycle_id)
      );
      CREATE TABLE IF NOT EXISTS blueprint_sessions (
        id TEXT PRIMARY KEY,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('live_briefing','mentor_checkup')),
        day INTEGER NOT NULL CHECK(day IN (1,3,6)),
        provider TEXT NOT NULL DEFAULT 'jitsi' CHECK(provider IN ('jitsi','zoom')),
        join_url TEXT,
        external_meeting_id TEXT,
        scheduled_at INTEGER,
        started_at INTEGER,
        created_at INTEGER NOT NULL,
        UNIQUE(cycle_id, kind, day)
      );
      CREATE TABLE IF NOT EXISTS blueprint_attendance (
        session_id TEXT NOT NULL REFERENCES blueprint_sessions(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY(session_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS lynk_checkouts (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
        product_block_id TEXT,
        product_name TEXT,
        price INTEGER,
        checkout_url TEXT,
        mode TEXT NOT NULL DEFAULT 'link',
        lynk_order_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS student_feedback (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        motivation TEXT NOT NULL DEFAULT '',
        appreciation TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        evaluation TEXT NOT NULL DEFAULT '',
        recommendation TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS personalized_items (
        id TEXT PRIMARY KEY,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        question_id TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        UNIQUE(user_id, cycle_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS personalized_items_owner ON personalized_items(user_id, cycle_id, position);
      CREATE TABLE IF NOT EXISTS media_assets (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK(kind IN ('video','audio')),
        filename TEXT NOT NULL,
        original_name TEXT,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media_access (
        media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(media_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS study_time (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        day INTEGER NOT NULL,
        node TEXT NOT NULL,
        seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 60),
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS study_time_user ON study_time(user_id, cycle_id, created_at);`);
      const addColumn = (table, column, definition) => {
        const cols = db
          .prepare(`PRAGMA table_info(${table})`)
          .all()
          .map((c) => c.name);
        if (!cols.includes(column))
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      };
      addColumn("cycles", "end_date", "TEXT");
      addColumn("cycles", "owner_id", "TEXT");
      addColumn("materials", "curriculum", "INTEGER");
      addColumn("materials", "media_id", "TEXT");
      addColumn("materials", "description", "TEXT");
      addColumn("materials", "position", "INTEGER NOT NULL DEFAULT 0");
      addColumn("assignments", "curriculum", "INTEGER");
      addColumn("assignments", "position", "INTEGER NOT NULL DEFAULT 0");
      addColumn("users", "daily_minutes_goal", "INTEGER NOT NULL DEFAULT 180");
      const personalizedSql =
        db
          .prepare(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='personalized_items'",
          )
          .get()?.sql || "";
      if (
        personalizedSql &&
        !personalizedSql.includes("UNIQUE(user_id, cycle_id, question_id)")
      ) {
        db.exec(`CREATE TABLE personalized_items_new (
          id TEXT PRIMARY KEY,
          cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          question_id TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL,
          UNIQUE(user_id, cycle_id, question_id)
        );
        INSERT INTO personalized_items_new(id,cycle_id,user_id,question_id,position,created_by,created_at)
          SELECT id,cycle_id,user_id,question_id,position,created_by,created_at FROM personalized_items;
        DROP TABLE personalized_items;
        ALTER TABLE personalized_items_new RENAME TO personalized_items;
        CREATE INDEX IF NOT EXISTS personalized_items_owner ON personalized_items(user_id, cycle_id, position);`);
      }
      const supportMessageCols = db
        .prepare("PRAGMA table_info(support_messages)")
        .all()
        .map((c) => c.name);
      if (!supportMessageCols.includes("teacher_id"))
        db.exec("ALTER TABLE support_messages ADD COLUMN teacher_id TEXT");
      const supportReplyCols = db
        .prepare("PRAGMA table_info(support_replies)")
        .all()
        .map((c) => c.name);
      if (!supportReplyCols.includes("sender_user_id"))
        db.exec("ALTER TABLE support_replies ADD COLUMN sender_user_id TEXT");
      if (!supportReplyCols.includes("thread_role"))
        db.exec("ALTER TABLE support_replies ADD COLUMN thread_role TEXT");
    });
  } catch (error) {
    db.close();
    throw error;
  }
  installProfilesSchema(db);
  migrateLegacyAvatars(db);
  return db;
}
const LEGACY_AVATAR_MAP = {
  "turtle-green": "kura-kura",
  "owl-blue": "burung-hantu",
  "fox-orange": "rubah",
  "cat-pink": "kucing",
  "bear-brown": "beruang",
  panda: "gajah",
  "luma-turtle": "kura-kura",
  "owl-scholar": "burung-hantu",
  "fox-explorer": "rubah",
  "cat-reader": "kucing",
  "bear-mentor": "beruang",
  "panda-coder": "gajah",
  "rabbit-runner": "kelinci",
  "shiba-buddy": "harimau",
  "koala-calm": "rusa",
  "penguin-pro": "elang-jawa",
};
function migrateLegacyAvatars(db) {
  for (const [from, to] of Object.entries(LEGACY_AVATAR_MAP)) {
    db.prepare("UPDATE users SET avatar_id=? WHERE avatar_id=?").run(to, from);
    db.prepare("UPDATE user_profiles SET avatar_id=? WHERE avatar_id=?").run(
      to,
      from,
    );
  }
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

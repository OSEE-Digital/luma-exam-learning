export const VALID_ROLES = ["student", "teacher"];

export const AVATAR_IDS = [
  "luma-turtle",
  "owl-scholar",
  "fox-explorer",
  "cat-reader",
  "bear-mentor",
  "panda-coder",
  "rabbit-runner",
  "shiba-buddy",
  "koala-calm",
  "penguin-pro",
];

export const DEFAULT_ROLE = "student";
export const DEFAULT_AVATAR_ID = "luma-turtle";

export function installProfilesSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS user_profiles(
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student','teacher')),
    avatar_id TEXT NOT NULL DEFAULT 'luma-turtle',
    bio TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  );`);
}

export function getProfileRow(db, userId) {
  if (!userId) return null;
  return (
    db
      .prepare(
        "SELECT user_id, role, avatar_id, bio, updated_at FROM user_profiles WHERE user_id=?",
      )
      .get(userId) || null
  );
}

export function upsertUserProfile(
  db,
  userId,
  { role = DEFAULT_ROLE, avatarId = DEFAULT_AVATAR_ID, bio = "" },
  nowMs,
) {
  db.prepare(
    `INSERT INTO user_profiles(user_id, role, avatar_id, bio, updated_at)
     VALUES(?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET
       role=excluded.role,
       avatar_id=excluded.avatar_id,
       bio=excluded.bio,
       updated_at=excluded.updated_at`,
  ).run(userId, role, avatarId, bio, nowMs);
  return getProfileRow(db, userId);
}

export function enrichUser(db, userRow) {
  if (!userRow) return null;
  const profile = getProfileRow(db, userRow.id);
  return {
    ...userRow,
    role: userRow.role ?? DEFAULT_ROLE,
    avatar_id: userRow.avatar_id ?? profile?.avatar_id ?? DEFAULT_AVATAR_ID,
    bio: profile?.bio ?? "",
  };
}

export function listTeachers(db) {
  return db
    .prepare(
      `SELECT u.id, u.name, p.avatar_id, p.bio
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
       WHERE p.role = 'teacher'
       ORDER BY u.name COLLATE NOCASE ASC`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      avatarId: r.avatar_id || DEFAULT_AVATAR_ID,
      bio: r.bio || "",
    }));
}

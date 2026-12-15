import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
  randomUUID,
} from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export const tokenDigest = (value) =>
  createHash("sha256").update(value).digest("hex");
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$32768$${salt}$${hash.toString("hex")}`;
}
export async function verifyPassword(password, stored) {
  const [scheme, cost, salt, encoded] = stored.split("$");
  if (scheme !== "scrypt" || cost !== "32768") return false;
  const expected = Buffer.from(encoded, "hex");
  const actual = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function cleanCredentials(body, register = false) {
  const { email, password, name, dailyGoal = 20 } = body ?? {};
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  )
    throw Object.assign(new Error("Masukkan alamat email yang valid."), {
      status: 400,
    });
  if (
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    throw Object.assign(new Error("Kata sandi harus 10–128 karakter."), {
      status: 400,
    });
  if (
    register &&
    (typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 40 ||
      ![10, 20, 30].includes(dailyGoal))
  )
    throw Object.assign(
      new Error("Nama harus 2–40 karakter dan target harian harus valid."),
      { status: 400 },
    );
  return {
    email: email.trim().toLowerCase(),
    password,
    name: name?.trim(),
    dailyGoal,
  };
}
export function sessionCookie(req) {
  const m = (req.headers.cookie ?? "").match(
    /(?:^|;\s*)luma_session=([a-f0-9]{64})(?:;|$)/,
  );
  return m?.[1] ?? null;
}
export function createSession(db, userId, now) {
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(now);
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    tokenDigest(token),
    userId,
    now + 7 * 24 * 60 * 60 * 1000,
  );
  return token;
}
export const newId = () => randomUUID();
export function safeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    xp: u.xp,
    hearts: u.hearts,
    streak: u.streak,
    lastStudyDay: u.last_study_day,
    dailyGoal: u.daily_goal,
    activeCourseId: u.active_course_id ?? null,
    role: u.role ?? "murid",
    teacherId: u.teacher_id ?? null,
    avatarId: u.avatar_id ?? null,
  };
}

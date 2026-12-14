import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { openDatabase } from "./db.js";
import { installLearning } from "./learning.js";
import { installQuiz } from "./quiz.js";
import { installChat, sanitizeAnychatWidgetId } from "./chat.js";
import {
  AVATAR_IDS,
  VALID_ROLES,
  enrichUser,
  listTeachers,
  upsertUserProfile,
} from "./profiles.js";
import {
  hashPassword,
  verifyPassword,
  cleanCredentials,
  sessionCookie,
  createSession,
  tokenDigest,
  newId,
  safeUser,
} from "./auth.js";

export function createApp({
  dbPath = "data/luma.sqlite",
  now = () => Date.now(),
  authLimit = 30,
  apiLimit = 300,
  audioStore,
  origin = process.env.APP_ORIGIN,
  anychatWidgetId = process.env.ANYCHAT_WIDGET_ID,
  supportWhatsapp = process.env.SUPPORT_WA_NUMBER,
} = {}) {
  const db = openDatabase(dbPath),
    app = express(),
    safeAnychatId = sanitizeAnychatWidgetId(anychatWidgetId);
  app.disable("x-powered-by");
  const cspDirectives = {
    "upgrade-insecure-requests": null,
    "script-src": safeAnychatId
      ? ["'self'", "https://api.anychat.one", "https://*.anychat.one"]
      : ["'self'"],
    "style-src": safeAnychatId
      ? ["'self'", "'unsafe-inline'", "https://api.anychat.one", "https://*.anychat.one"]
      : ["'self'", "'unsafe-inline'"],
    "img-src": safeAnychatId
      ? ["'self'", "data:", "https://api.anychat.one", "https://*.anychat.one"]
      : ["'self'", "data:"],
    "connect-src": safeAnychatId
      ? ["'self'", "https://api.anychat.one", "https://*.anychat.one"]
      : ["'self'"],
    ...(safeAnychatId
      ? { "frame-src": ["'self'", "https://api.anychat.one", "https://*.anychat.one"] }
      : {}),
  };
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: cspDirectives,
      },
      strictTransportSecurity: origin?.startsWith("https://")
        ? undefined
        : false,
    }),
  );
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const expected = origin || `${req.protocol}://${req.get("host")}`;
      if (req.get("origin") && req.get("origin") !== expected)
        return res
          .status(403)
          .json({ error: "Asal permintaan tidak diizinkan." });
      if (!req.is("application/json"))
        return res
          .status(415)
          .json({ error: "Gunakan JSON untuk permintaan ini." });
    }
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60 * 1000,
      limit: apiLimit,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        error: "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.",
      },
    }),
  );
  const jsonStandard = express.json({ limit: "12kb" });
  const jsonBankImport = express.json({ limit: "512kb" });
  app.use((req, res, next) =>
    req.path.startsWith("/api/quizzes/decks")
      ? jsonBankImport(req, res, next)
      : jsonStandard(req, res, next),
  );
  app.use(
    "/api/auth",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: authLimit,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        error: "Terlalu banyak percobaan. Coba lagi setelah beberapa menit.",
      },
    }),
  );
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(origin?.startsWith("https://")),
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
  const issue = (req, res, user) => {
    res.cookie(
      "luma_session",
      createSession(db, user.id, now()),
      cookieOptions,
    );
    return { user: safeUser(enrichUser(db, user)) };
  };
  app.post("/api/auth/register", async (req, res) => {
    const data = cleanCredentials(req.body, true);
    if (db.prepare("SELECT id FROM users WHERE email=?").get(data.email))
      return res
        .status(409)
        .json({ error: "Email sudah terdaftar. Silakan masuk." });
    const passwordHash = await hashPassword(data.password),
      id = newId(),
      ts = now();
    try {
      db.prepare(
        "INSERT INTO users(id,name,email,password_hash,created_at,daily_goal) VALUES(?,?,?,?,?,?)",
      ).run(id, data.name, data.email, passwordHash, ts, data.dailyGoal);
      upsertUserProfile(
        db,
        id,
        { role: data.role, avatarId: data.avatarId, bio: data.bio },
        ts,
      );
    } catch (error) {
      if (
        error.code?.includes("CONSTRAINT") ||
        error.message?.includes("UNIQUE")
      )
        return res
          .status(409)
          .json({ error: "Email sudah terdaftar. Silakan masuk." });
      throw error;
    }
    return res
      .status(201)
      .json(
        issue(req, res, db.prepare("SELECT * FROM users WHERE id=?").get(id)),
      );
  });
  app.post("/api/auth/login", async (req, res) => {
    const data = cleanCredentials(req.body),
      user = db.prepare("SELECT * FROM users WHERE email=?").get(data.email);
    if (!user || !(await verifyPassword(data.password, user.password_hash)))
      return res
        .status(401)
        .json({ error: "Email atau kata sandi tidak cocok." });
    res.json(issue(req, res, user));
  });
  app.post("/api/auth/logout", (req, res) => {
    const token = sessionCookie(req);
    if (token)
      db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
        tokenDigest(token),
      );
    res.clearCookie("luma_session", { ...cookieOptions, maxAge: undefined });
    res.json({ ok: true });
  });
  app.get("/api/health", (_req, res) => res.json({ ok: true, app: "Luma" }));
  const requireUser = (req, res, next) => {
    const token = sessionCookie(req);
    const row =
      token &&
      db
        .prepare(
          "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
        )
        .get(tokenDigest(token), now());
    if (!row)
      return res
        .status(401)
        .json({ error: "Silakan masuk untuk melanjutkan." });
    req.user = enrichUser(db, row);
    next();
  };
  app.get("/api/me", requireUser, (req, res) =>
    res.json({ user: safeUser(req.user) }),
  );
  app.get("/api/teachers", requireUser, (_req, res) =>
    res.json({ teachers: listTeachers(db) }),
  );
  app.patch("/api/profile", requireUser, (req, res) => {
    const body = req.body ?? {};
    const allowedKeys = ["name", "dailyGoal", "avatarId", "role", "bio"];
    if (Object.keys(body).some((k) => !allowedKeys.includes(k))) {
      return res
        .status(400)
        .json({ error: "Periksa nama dan target harianmu." });
    }
    const name = body.name ?? req.user.name;
    const dailyGoal = body.dailyGoal ?? req.user.daily_goal;
    const avatarId = body.avatarId ?? req.user.avatar_id;
    const role = body.role ?? req.user.role;
    const bio = body.bio ?? req.user.bio ?? "";

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 40 ||
      ![10, 20, 30].includes(dailyGoal) ||
      !AVATAR_IDS.includes(avatarId) ||
      !VALID_ROLES.includes(role) ||
      typeof bio !== "string" ||
      bio.trim().length > 120
    ) {
      return res
        .status(400)
        .json({ error: "Periksa nama, peran, karakter avatar, atau target harianmu." });
    }

    db.prepare("UPDATE users SET name=?,daily_goal=? WHERE id=?").run(
      name.trim(),
      dailyGoal,
      req.user.id,
    );
    upsertUserProfile(
      db,
      req.user.id,
      { role, avatarId, bio: bio.trim() },
      now(),
    );
    res.json({
      user: safeUser(
        enrichUser(db, db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id)),
      ),
    });
  });
  installLearning({ app, db, now, requireUser, audioStore });
  installQuiz({ app, db, now, requireUser });
  installChat({
    app,
    db,
    now,
    requireUser,
    anychatWidgetId: safeAnychatId,
    supportWhatsapp,
  });
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status || 500;
    if (status >= 500)
      console.error("request failed", error.code || error.name);
    res.status(status).json({
      error:
        status >= 500
          ? "Terjadi kesalahan server. Coba lagi."
          : error.type === "entity.too.large"
            ? "Permintaan terlalu besar."
            : error.message,
      ...(error.code && status < 500 ? { code: error.code } : {}),
    });
  });
  return { app, db, now, requireUser, close: () => db.close() };
}

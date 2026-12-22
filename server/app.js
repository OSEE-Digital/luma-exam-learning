import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { openDatabase } from "./db.js";
import { installLearning } from "./learning.js";
import { installCohort } from "./cohort.js";
import { installProgram } from "./program.js";
import { installBank } from "./bank.js";
import { installProfile, AVATARS } from "./profile.js";
import { installQuizSession } from "./quizSession.js";
import { installSupport } from "./support.js";
import { installBlueprint } from "./blueprint.js";
import { installDiagnostic } from "./diagnostic.js";
import { installBlueprintNodes } from "./blueprintNodes.js";
import { installRoblox } from "./roblox.js";
import { installCertificate } from "./certificate.js";
import { installBlueprintSessions } from "./blueprintSessions.js";
import { installLynk } from "./lynk.js";
import { installFeedback } from "./feedback.js";
import { installPersonalized } from "./personalized.js";
import { installMedia } from "./media.js";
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
} = {}) {
  const db = openDatabase(dbPath),
    app = express();
  const vcDomain = process.env.VC_DOMAIN || "meet.jit.si";
  const anychatWidgetId = /^[a-zA-Z0-9_-]{8,128}$/.test(
    String(process.env.ANYCHAT_WIDGET_ID || "").trim(),
  )
    ? String(process.env.ANYCHAT_WIDGET_ID).trim()
    : "";
  const allowedOrigins = (origin || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  app.set("trust proxy", Number(process.env.TRUST_PROXY || 0));
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests": null,
          "script-src": anychatWidgetId
            ? ["'self'", "https://api.anychat.one", "https://*.anychat.one"]
            : ["'self'"],
          "style-src": anychatWidgetId
            ? [
                "'self'",
                "'unsafe-inline'",
                "https://api.anychat.one",
                "https://*.anychat.one",
              ]
            : ["'self'", "'unsafe-inline'"],
          "media-src": ["'self'", "blob:", "https:"],
          "img-src": anychatWidgetId
            ? [
                "'self'",
                "data:",
                "https://api.anychat.one",
                "https://*.anychat.one",
              ]
            : ["'self'", "data:"],
          "connect-src": [
            "'self'",
            `https://${vcDomain}`,
            "https://*.zoom.us",
            ...(anychatWidgetId
              ? ["https://api.anychat.one", "https://*.anychat.one"]
              : []),
          ],
          "frame-src": [
            "'self'",
            `https://${vcDomain}`,
            "https://*.zoom.us",
            "https://www.youtube.com",
            "https://www.youtube-nocookie.com",
            "https://player.vimeo.com",
            ...(anychatWidgetId
              ? ["https://api.anychat.one", "https://*.anychat.one"]
              : []),
          ],
        },
      },
      strictTransportSecurity:
        allowedOrigins.length &&
        allowedOrigins.every((o) => o.startsWith("https://"))
          ? undefined
          : false,
    }),
  );
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const expected = allowedOrigins.length
        ? allowedOrigins
        : [`${req.protocol}://${req.get("host")}`];
      const reqOrigin = req.get("origin");
      if (reqOrigin && !expected.includes(reqOrigin))
        return res
          .status(403)
          .json({ error: "Asal permintaan tidak diizinkan." });
      const pathname = req.originalUrl.split("?")[0];
      const uploadPath =
        pathname === "/api/media/upload" || pathname === "/api/materials/bulk";
      if (
        !req.is("application/json") &&
        !(uploadPath && req.is("multipart/form-data"))
      )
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
  app.use(
    "/api/materials/bulk",
    express.json({ limit: "2mb", type: ["application/json", "application/*+json"] }),
  );
  app.use(express.json({ limit: "12kb" }));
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
    return { user: safeUser(user) };
  };
  app.post("/api/auth/register", async (req, res) => {
    const data = cleanCredentials(req.body, true);
    const avatarId = req.body?.avatarId;
    const role = req.body?.role ?? "murid";
    if (role !== "murid" && role !== "guru")
      return res.status(400).json({ error: "Peran tidak valid." });
    if (
      avatarId !== undefined &&
      avatarId !== null &&
      !AVATARS.includes(avatarId)
    )
      return res.status(400).json({ error: "Avatar tidak valid." });
    if (db.prepare("SELECT id FROM users WHERE email=?").get(data.email))
      return res
        .status(409)
        .json({ error: "Email sudah terdaftar. Silakan masuk." });
    const passwordHash = await hashPassword(data.password),
      id = newId();
    try {
      db.prepare(
        "INSERT INTO users(id,name,email,password_hash,created_at,daily_goal,avatar_id,role) VALUES(?,?,?,?,?,?,?,?)",
      ).run(
        id,
        data.name,
        data.email,
        passwordHash,
        now(),
        data.dailyGoal,
        avatarId ?? null,
        role,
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
    db.prepare(
      "INSERT INTO orders(id,user_id,status,amount,provider_ref,created_at,paid_at) VALUES(?,?, 'pending', NULL, NULL, ?, NULL)",
    ).run(newId(), id, now());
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
  app.get("/api/health", (_req, res) => res.json({ ok: true, app: "Sinau" }));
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
    req.user = row;
    next();
  };
  app.get("/api/me", requireUser, (req, res) =>
    res.json({ user: safeUser(req.user) }),
  );
  app.patch("/api/profile", requireUser, (req, res) => {
    const { name, dailyGoal } = req.body ?? {};
    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 40 ||
      ![10, 20, 30].includes(dailyGoal) ||
      Object.keys(req.body).some((k) => !["name", "dailyGoal"].includes(k))
    )
      return res
        .status(400)
        .json({ error: "Periksa nama dan target harianmu." });
    db.prepare("UPDATE users SET name=?,daily_goal=? WHERE id=?").run(
      name.trim(),
      dailyGoal,
      req.user.id,
    );
    res.json({
      user: safeUser(
        db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id),
      ),
    });
  });
  const requireRole =
    (...roles) =>
    (req, res, next) =>
      roles.includes(req.user.role ?? "murid")
        ? next()
        : res.status(403).json({
            error: "Akses ditolak untuk peran ini.",
            code: "FORBIDDEN",
          });
  installLearning({ app, db, now, requireUser, audioStore });
  installCohort({ app, db, now, requireUser, requireRole });
  installProgram({ app, db, now, requireUser, requireRole });
  installBank({ app, db, now, requireUser, requireRole });
  installProfile({ app, db, now, requireUser });
  installQuizSession({ app, db, now, requireUser });
  installSupport({ app, db, now, requireUser });
  installBlueprint({ app, db, now, requireUser, requireRole });
  installDiagnostic({ app, db, now, requireUser, requireRole });
  installBlueprintNodes({ app, db, now, requireUser, requireRole });
  installRoblox({ app, db, now, requireUser, requireRole });
  installCertificate({ app, db, now, requireUser, requireRole });
  installBlueprintSessions({ app, db, now, requireUser, requireRole });
  installLynk({ app, db, now, requireUser, requireRole });
  installFeedback({ app, db, now, requireUser, requireRole });
  installPersonalized({ app, db, now, requireUser, requireRole });
  installMedia({ app, db, now, requireUser, requireRole });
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
  return { app, db, now, requireUser, requireRole, close: () => db.close() };
}

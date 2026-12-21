import { newId } from "./auth.js";
import { activeEnrollment, getBlueprintConfig } from "./blueprint.js";

const KINDS = ["live_briefing", "mentor_checkup"];
const PROVIDERS = ["jitsi", "zoom"];

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

const serializeSession = (row) => ({
  id: row.id,
  cycleId: row.cycle_id,
  kind: row.kind,
  day: row.day,
  provider: row.provider,
  joinUrl: row.join_url ?? null,
  externalMeetingId: row.external_meeting_id ?? null,
  scheduledAt: row.scheduled_at ?? null,
  startedAt: row.started_at ?? null,
});

const isStaff = (user) => ["guru", "admin"].includes(user.role ?? "murid");

const isHttpUrl = (value) => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const parseScheduledAt = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
};

export function installBlueprintSessions({
  app,
  db,
  now,
  requireUser,
  requireRole,
}) {
  const route = (handler) => async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      const status = error.status || 500;
      if (status >= 500) return next(error);
      return res.status(status).json({
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
      });
    }
  };
  const staff = requireRole("guru", "admin");

  app.post(
    "/api/blueprint/sessions",
    requireUser,
    staff,
    route((req, res) => {
      const {
        cycleId,
        kind,
        day,
        provider: providerInput,
        joinUrl: joinUrlInput,
        externalMeetingId,
        scheduledAt,
      } = req.body ?? {};

      if (typeof cycleId !== "string" || !cycleId)
        fail(400, "cycleId wajib diisi.");
      const cycle = db.prepare("SELECT id FROM cycles WHERE id=?").get(cycleId);
      if (!cycle) fail(404, "Cycle tidak ditemukan.");

      if (!KINDS.includes(kind)) fail(400, "Jenis sesi tidak valid.");
      const dayNum = Number(day);
      if (!Number.isInteger(dayNum)) fail(400, "Hari sesi tidak valid.");
      if (kind === "live_briefing" && dayNum !== 1)
        fail(400, "Live briefing hanya untuk hari 1.");
      if (kind === "mentor_checkup" && ![3, 6].includes(dayNum))
        fail(400, "Mentor check-up hanya untuk hari 3 atau 6.");

      let provider;
      if (providerInput !== undefined && providerInput !== null) {
        if (!PROVIDERS.includes(providerInput))
          fail(400, "Provider sesi tidak valid.");
        provider = providerInput;
      } else {
        provider = getBlueprintConfig(db, cycleId).liveProvider;
      }

      let joinUrl = null;
      if (joinUrlInput !== undefined && joinUrlInput !== null) {
        if (!isHttpUrl(joinUrlInput)) fail(400, "URL kelas tidak valid.");
        joinUrl = joinUrlInput.trim();
      } else if (provider === "jitsi") {
        const domain = process.env.VC_DOMAIN || "meet.jit.si";
        joinUrl = `https://${domain}/sinau-${cycleId.slice(0, 8)}-${kind}-${dayNum}`;
      }

      const scheduledMs = parseScheduledAt(scheduledAt);
      const externalId =
        externalMeetingId === undefined || externalMeetingId === null
          ? null
          : String(externalMeetingId);
      const timestamp = now();

      db.prepare(
        "INSERT INTO blueprint_sessions(id,cycle_id,kind,day,provider,join_url,external_meeting_id,scheduled_at,started_at,created_at) VALUES(?,?,?,?,?,?,?,?,NULL,?) ON CONFLICT(cycle_id,kind,day) DO UPDATE SET provider=excluded.provider,join_url=excluded.join_url,external_meeting_id=excluded.external_meeting_id,scheduled_at=excluded.scheduled_at",
      ).run(
        newId(),
        cycleId,
        kind,
        dayNum,
        provider,
        joinUrl,
        externalId,
        scheduledMs,
        timestamp,
      );

      const row = db
        .prepare(
          "SELECT * FROM blueprint_sessions WHERE cycle_id=? AND kind=? AND day=?",
        )
        .get(cycleId, kind, dayNum);
      res.status(201).json({ session: serializeSession(row) });
    }),
  );

  app.get(
    "/api/blueprint/sessions",
    requireUser,
    route((req, res) => {
      if (isStaff(req.user)) {
        const cycleId = req.query?.cycleId;
        const rows =
          typeof cycleId === "string" && cycleId
            ? db
                .prepare(
                  "SELECT s.*, EXISTS(SELECT 1 FROM blueprint_attendance a WHERE a.session_id=s.id AND a.user_id=?) AS joined FROM blueprint_sessions s WHERE s.cycle_id=? ORDER BY s.day, s.created_at",
                )
                .all(req.user.id, cycleId)
            : db
                .prepare(
                  "SELECT s.*, EXISTS(SELECT 1 FROM blueprint_attendance a WHERE a.session_id=s.id AND a.user_id=?) AS joined FROM blueprint_sessions s ORDER BY s.cycle_id, s.day, s.created_at",
                )
                .all(req.user.id);
        return res.json({
          sessions: rows.map((row) => ({
            ...serializeSession(row),
            joined: Boolean(row.joined),
          })),
        });
      }

      const enrollment = activeEnrollment(db, req.user.id);
      if (!enrollment)
        fail(
          403,
          "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
          "NOT_ENROLLED",
        );
      const rows = db
        .prepare(
          "SELECT s.*, EXISTS(SELECT 1 FROM blueprint_attendance a WHERE a.session_id=s.id AND a.user_id=?) AS joined FROM blueprint_sessions s WHERE s.cycle_id=? ORDER BY s.day, s.created_at",
        )
        .all(req.user.id, enrollment.cycle_id);
      res.json({
        sessions: rows.map((row) => ({
          ...serializeSession(row),
          joined: Boolean(row.joined),
        })),
      });
    }),
  );

  app.post(
    "/api/blueprint/sessions/:id/join",
    requireUser,
    route((req, res) => {
      const session = db
        .prepare("SELECT * FROM blueprint_sessions WHERE id=?")
        .get(req.params.id);
      if (!session) fail(404, "Sesi tidak ditemukan.");

      if (
        session.join_url === null ||
        session.join_url === undefined ||
        String(session.join_url).trim() === ""
      )
        fail(409, "Link kelas belum tersedia.", "UNAVAILABLE");

      if (!isStaff(req.user)) {
        const enrollment = activeEnrollment(db, req.user.id);
        if (!enrollment || enrollment.cycle_id !== session.cycle_id)
          fail(403, "Kamu tidak terdaftar di cycle sesi ini.", "NOT_ENROLLED");
        const timestamp = now();
        db.prepare(
          "INSERT INTO blueprint_attendance(session_id,user_id,joined_at) VALUES(?,?,?) ON CONFLICT(session_id,user_id) DO NOTHING",
        ).run(session.id, req.user.id, timestamp);
        if (session.started_at === null || session.started_at === undefined)
          db.prepare(
            "UPDATE blueprint_sessions SET started_at=? WHERE id=? AND started_at IS NULL",
          ).run(timestamp, session.id);
      } else if (
        session.started_at === null ||
        session.started_at === undefined
      ) {
        db.prepare(
          "UPDATE blueprint_sessions SET started_at=? WHERE id=? AND started_at IS NULL",
        ).run(now(), session.id);
      }

      res.json({ joinUrl: session.join_url, provider: session.provider });
    }),
  );

  app.get(
    "/api/blueprint/sessions/:id/attendance",
    requireUser,
    staff,
    route((req, res) => {
      const session = db
        .prepare("SELECT * FROM blueprint_sessions WHERE id=?")
        .get(req.params.id);
      if (!session) fail(404, "Sesi tidak ditemukan.");
      const rows = db
        .prepare(
          "SELECT a.user_id, u.name, a.joined_at FROM blueprint_attendance a JOIN users u ON u.id=a.user_id WHERE a.session_id=? ORDER BY a.joined_at, a.user_id",
        )
        .all(session.id);
      res.json({
        session: serializeSession(session),
        attendance: rows.map((row) => ({
          userId: row.user_id,
          name: row.name,
          joinedAt: row.joined_at,
        })),
      });
    }),
  );
}

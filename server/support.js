import { newId } from "./auth.js";

const RECIPIENTS = ["guru", "admin"];
const ALLOWED_KEYS = ["recipientRole", "body"];
const DEFAULT_ANYCHAT_BASE_URL = "https://api.anychat.one/public/v1";
const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

function anychatConfig() {
  const apiKey = process.env.ANYCHAT_API_KEY;
  const chatId = process.env.ANYCHAT_CHAT_ID;
  const agentId = process.env.ANYCHAT_AGENT_ID;
  if (!apiKey || !chatId || !agentId) return null;
  return {
    baseUrl: (process.env.ANYCHAT_BASE_URL || DEFAULT_ANYCHAT_BASE_URL).replace(
      /\/+$/,
      "",
    ),
    apiKey,
    chatId,
    agentId,
  };
}

export function installSupport({ app, db, now, requireUser }) {
  app.post("/api/support/messages", requireUser, async (req, res) => {
    const input = req.body ?? {};
    if (Object.keys(input).some((key) => !ALLOWED_KEYS.includes(key)))
      fail(400, "Permintaan berisi kolom yang tidak dikenal.", "UNKNOWN_FIELD");
    const { recipientRole, body } = input;
    if (!RECIPIENTS.includes(recipientRole))
      fail(400, "Penerima pesan tidak valid.", "INVALID_RECIPIENT");
    if (typeof body !== "string")
      fail(400, "Pesan harus berupa teks.", "INVALID_BODY");
    const message = body.trim();
    if (message.length < 1 || message.length > 1000)
      fail(400, "Pesan harus 1–1000 karakter.", "INVALID_BODY");

    const provider = anychatConfig();
    let providerStatus = "skipped";
    let delivered = false;
    if (provider) {
      try {
        const response = await fetch(
          `${provider.baseUrl}/chat/${encodeURIComponent(provider.chatId)}/message`,
          {
            method: "POST",
            headers: {
              "x-api-key": provider.apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: `[Luma · ke ${recipientRole}] ${req.user.name}: ${message}`,
              agent: provider.agentId,
            }),
            signal: AbortSignal.timeout(5000),
          },
        );
        if (response.ok) {
          providerStatus = "sent";
          delivered = true;
        } else {
          providerStatus = "failed";
        }
      } catch {
        providerStatus = "failed";
      }
    }

    const stored = (process.env.SUPPORT_RETENTION || "session") !== "off";
    if (stored)
      db.prepare(
        "INSERT INTO support_messages(id,user_id,recipient_role,body,provider_status,created_at) VALUES(?,?,?,?,?,?)",
      ).run(
        newId(),
        req.user.id,
        recipientRole,
        message,
        providerStatus,
        now(),
      );
    res.json({ ok: true, delivered, providerStatus, stored });
  });

  app.get("/api/support/messages", requireUser, (req, res) => {
    const rows = db
      .prepare(
        "SELECT * FROM support_messages WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 20",
      )
      .all(req.user.id);
    res.json({
      messages: rows.map((m) => ({
        id: m.id,
        recipientRole: m.recipient_role,
        body: m.body,
        providerStatus: m.provider_status,
        createdAt: m.created_at,
      })),
    });
  });
}

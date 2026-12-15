import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import EmptyState from "../components/EmptyState";
import "../features.css";

function deliveryText(delivered, providerStatus) {
  if (delivered || providerStatus === "sent") return "Terkirim ke WhatsApp";
  if (providerStatus === "failed") return "Tersimpan (pengiriman gagal)";
  return "Tersimpan (integrasi belum aktif)";
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const AVATAR_COLORS = {
  "turtle-green": "#4fae2d",
  "owl-blue": "#1f9fd6",
  "fox-orange": "#e78b16",
  "cat-pink": "#ee6472",
  "bear-brown": "#a9743f",
  panda: "#3c4a52",
};

function Avatar({ avatarId, name, size = 32 }) {
  const initial = (name || avatarId || "?").trim().slice(0, 1).toUpperCase();
  return (
    <span
      className="avatar-tile"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
        background: AVATAR_COLORS[avatarId] || "#8b957f",
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false),
    [recipient, setRecipient] = useState("guru"),
    [body, setBody] = useState(""),
    [messages, setMessages] = useState([]),
    [listState, setListState] = useState("idle"),
    [listError, setListError] = useState(""),
    [sending, setSending] = useState(false),
    [sendError, setSendError] = useState(""),
    [sendStatus, setSendStatus] = useState(null),
    [me, setMe] = useState(null);
  const textareaRef = useRef(null);

  const loadIdentity = useCallback(async () => {
    try {
      const r = await api("/profile/identity");
      setMe({ name: r?.name ?? "", avatarId: r?.avatarId ?? null });
    } catch {
      setMe(null);
    }
  }, []);

  const loadMessages = useCallback(async () => {
    setListState("loading");
    setListError("");
    try {
      const r = await api("/support/messages");
      setMessages(Array.isArray(r.messages) ? r.messages : []);
      setListState("ready");
    } catch (e) {
      setListError(e.message || "Pesan belum bisa dimuat.");
      setListState("error");
    }
  }, []);

  useEffect(() => {
    if (open) textareaRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setSendStatus(null);
    setSendError("");
    loadIdentity();
    loadMessages();
  }

  async function send(e) {
    e.preventDefault();
    const text = body.trim();
    if (!text) {
      setSendError("Tulis pesan terlebih dahulu.");
      return;
    }
    if (text.length > 1000) {
      setSendError("Pesan maksimal 1000 karakter.");
      return;
    }
    setSending(true);
    setSendError("");
    setSendStatus(null);
    try {
      const r = await api("/support/messages", {
        method: "POST",
        body: { recipientRole: recipient, body: text },
      });
      setSendStatus({
        delivered: Boolean(r.delivered),
        providerStatus: r.providerStatus,
      });
      setBody("");
      loadMessages();
    } catch (err) {
      setSendError(err.message || "Pesan belum terkirim. Coba lagi.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat-widget">
      {open && (
        <section
          className="chat-panel"
          id="support-chat-panel"
          role="dialog"
          aria-label="Bantuan"
          aria-modal="false"
        >
          <header className="chat-head">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar avatarId={me?.avatarId} name={me?.name} size={32} />
              <div>
                <strong>Bantuan</strong>
                <small>Guru atau admin akan membalas.</small>
              </div>
            </div>
            <button
              className="icon-button"
              type="button"
              aria-label="Tutup bantuan"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" size={20} />
            </button>
          </header>

          <div className="chat-messages" aria-live="polite">
            {listState === "loading" && messages.length === 0 && (
              <p className="chat-empty">Memuat pesan…</p>
            )}
            {listState === "error" && (
              <p className="chat-error" role="alert">
                {listError}
                <button type="button" onClick={loadMessages}>
                  Coba lagi
                </button>
              </p>
            )}
            {listState === "ready" && messages.length === 0 && (
              <EmptyState
                compact
                title="Belum ada pesan"
                hint="Tulis pertanyaanmu ke guru atau admin."
              />
            )}
            {messages.map((m) => (
              <article key={m.id} className="chat-msg">
                <header>
                  <span className="chat-msg-to">
                    {m.recipientRole === "admin" ? "Admin" : "Guru"}
                  </span>
                  {formatTime(m.createdAt) && (
                    <time dateTime={m.createdAt}>
                      {formatTime(m.createdAt)}
                    </time>
                  )}
                </header>
                <p>{m.body}</p>
                <span
                  className={
                    m.providerStatus === "sent"
                      ? "chat-msg-status sent"
                      : "chat-msg-status"
                  }
                >
                  {deliveryText(false, m.providerStatus)}
                </span>
              </article>
            ))}
          </div>

          <div className="chat-foot">
            {sendStatus && (
              <p
                className={
                  sendStatus.delivered
                    ? "chat-send-status sent"
                    : "chat-send-status"
                }
                role="status"
              >
                <Icon name="check" size={15} />
                {deliveryText(sendStatus.delivered, sendStatus.providerStatus)}
              </p>
            )}
            <form className="chat-form" onSubmit={send}>
              <label className="chat-recipient">
                <span>Kirim ke</span>
                <select
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  disabled={sending}
                >
                  <option value="guru">Guru</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <label className="chat-body">
                <span>Pesan</span>
                <textarea
                  ref={textareaRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Tulis pertanyaan atau kendalamu…"
                  disabled={sending}
                />
                <small>{body.length}/1000</small>
              </label>
              {sendError && (
                <p className="form-error" role="alert">
                  {sendError}
                </p>
              )}
              <button
                className="btn primary full"
                type="submit"
                disabled={sending || !body.trim()}
              >
                {sending ? "MENGIRIM…" : "KIRIM PESAN"}
              </button>
            </form>
          </div>
        </section>
      )}

      <button
        className="chat-fab"
        type="button"
        aria-expanded={open}
        aria-controls="support-chat-panel"
        onClick={toggle}
      >
        <Icon name={open ? "close" : "guide"} size={22} />
        <span>{open ? "Tutup" : "Bantuan"}</span>
      </button>
    </div>
  );
}

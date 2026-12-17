import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import EmptyState from "../components/EmptyState";
import { subscribeSupportEvents } from "../supportEvents";
import "../features.css";

function deliveryText(delivered, providerStatus) {
  if (providerStatus === "web") return "Terkirim ke guru";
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
    [me, setMe] = useState(null),
    [teacher, setTeacher] = useState(null),
    [unread, setUnread] = useState(0),
    [newToast, setNewToast] = useState(null);
  const textareaRef = useRef(null),
    messagesRef = useRef(null),
    unreadRef = useRef(0),
    openRef = useRef(false);

  const loadIdentity = useCallback(async () => {
    try {
      const r = await api("/profile/identity");
      setMe({ name: r?.name ?? "", avatarId: r?.avatarId ?? null });
    } catch {
      setMe(null);
    }
  }, []);

  const loadContext = useCallback(async () => {
    try {
      const r = await api("/support/context");
      const t = r?.teacher ?? null;
      setTeacher(t);
      if (!t) setRecipient((prev) => (prev === "guru" ? "admin" : prev));
    } catch {
      setTeacher(null);
      setRecipient((prev) => (prev === "guru" ? "admin" : prev));
    }
  }, []);

  const loadMessages = useCallback(async (silent = false) => {
    if (!silent) setListState("loading");
    setListError("");
    try {
      const r = await api("/support/messages");
      setMessages(Array.isArray(r.messages) ? r.messages : []);
      setListState("ready");
    } catch (e) {
      if (!silent) {
        setListError(e.message || "Pesan belum bisa dimuat.");
        setListState("error");
      }
    }
  }, []);

  useEffect(() => {
    if (open) textareaRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, messages]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const markRead = useCallback(async () => {
    try {
      await api("/support/read", { method: "POST", body: {} });
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(async () => {
      await loadMessages(true);
      await markRead();
      unreadRef.current = 0;
      setUnread(0);
    }, 15000);
    return () => clearInterval(id);
  }, [open, loadMessages, markRead]);

  const refreshUnread = useCallback(async () => {
    try {
      const r = await api("/support/unread");
      const count = Number(r.unread) || 0;
      const prev = unreadRef.current;
      unreadRef.current = count;
      setUnread(count);
      if (!openRef.current && count > prev && r.latest) setNewToast(r.latest);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    refreshUnread();
    const id = setInterval(refreshUnread, 15000);
    return () => clearInterval(id);
  }, [refreshUnread]);

  useEffect(
    () =>
      subscribeSupportEvents((event) => {
        if (!event || event.type !== "support" || event.kind !== "reply")
          return;
        if (openRef.current) {
          loadMessages(true);
          markRead();
          unreadRef.current = 0;
          setUnread(0);
        } else {
          unreadRef.current += 1;
          setUnread(unreadRef.current);
          if (event.reply) setNewToast(event.reply);
        }
        refreshUnread();
      }),
    [loadMessages, markRead, refreshUnread],
  );

  useEffect(() => {
    if (!newToast) return;
    const id = setTimeout(() => setNewToast(null), 7000);
    return () => clearTimeout(id);
  }, [newToast]);

  function openPanel() {
    setOpen(true);
    setSendStatus(null);
    setSendError("");
    setNewToast(null);
    setUnread(0);
    unreadRef.current = 0;
    loadIdentity();
    loadContext();
    loadMessages();
    markRead();
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    openPanel();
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
      loadMessages(true);
      markRead();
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

          <div className="chat-messages" ref={messagesRef} aria-live="polite">
            {listState === "loading" && messages.length === 0 && (
              <p className="chat-empty">Memuat pesan…</p>
            )}
            {listState === "error" && (
              <p className="chat-error" role="alert">
                {listError}
                <button type="button" onClick={() => loadMessages()}>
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
            {messages.map((m) => {
              const incoming = m.direction === "in";
              return (
                <article
                  key={m.id}
                  className={incoming ? "chat-msg chat-msg-in" : "chat-msg"}
                >
                  <header>
                    <span className="chat-msg-to">
                      {incoming
                        ? m.senderLabel || "Balasan"
                        : m.recipientRole === "admin"
                          ? "Admin"
                          : "Guru"}
                    </span>
                    {formatTime(m.createdAt) && (
                      <time dateTime={m.createdAt}>
                        {formatTime(m.createdAt)}
                      </time>
                    )}
                  </header>
                  <p>{m.body}</p>
                  {!incoming && (
                    <span
                      className={
                        m.providerStatus === "sent"
                          ? "chat-msg-status sent"
                          : "chat-msg-status"
                      }
                    >
                      {deliveryText(false, m.providerStatus)}
                    </span>
                  )}
                </article>
              );
            })}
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
                  <option value="guru" disabled={!teacher}>
                    {teacher
                      ? `Guru · ${teacher.name}`
                      : "Guru (belum ditugaskan)"}
                  </option>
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

      {newToast && !open && (
        <button type="button" className="chat-toast" onClick={openPanel}>
          <span className="chat-toast-title">
            Balasan baru dari {newToast.senderLabel || "Admin"}
          </span>
          <span className="chat-toast-body">{newToast.body}</span>
        </button>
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
        {!open && unread > 0 && (
          <span className="chat-fab-count">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
    </div>
  );
}

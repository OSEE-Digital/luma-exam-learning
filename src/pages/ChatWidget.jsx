import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import EmptyState from "../components/EmptyState";
import { CharacterAvatar } from "../components/Avatar";
import { subscribeSupportEvents } from "../supportEvents";
import { playNotificationSound } from "../notificationSound";
import "../features.css";

function replyLabel(m) {
  const role = m.senderRole === "guru" ? "Guru" : "Admin";
  const name = m.senderLabel;
  return !name || name === "Guru" || name === "Admin"
    ? role
    : `${role} · ${name}`;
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

export default function ChatWidget() {
  const [open, setOpen] = useState(false),
    [recipient, setRecipient] = useState("guru"),
    [body, setBody] = useState(""),
    [messages, setMessages] = useState([]),
    [listState, setListState] = useState("idle"),
    [listError, setListError] = useState(""),
    [sending, setSending] = useState(false),
    [actionError, setActionError] = useState(""),
    [me, setMe] = useState(null),
    [teacher, setTeacher] = useState(null),
    [unread, setUnread] = useState(0),
    [newToast, setNewToast] = useState(null),
    [staffTyping, setStaffTyping] = useState(null);
  const textareaRef = useRef(null),
    messagesRef = useRef(null),
    unreadRef = useRef(0),
    openRef = useRef(false),
    recipientRef = useRef("guru"),
    incomingIdsRef = useRef(null),
    staffTypingTimerRef = useRef(null),
    typingStateRef = useRef({ sentAt: 0, active: false, timeout: null });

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
      const list = Array.isArray(r.messages) ? r.messages : [];
      const incoming = list.filter((m) => m.direction === "in");
      const newestId = incoming.length
        ? incoming[incoming.length - 1].id
        : null;
      if (
        incomingIdsRef.current !== null &&
        newestId &&
        newestId !== incomingIdsRef.current
      ) {
        playNotificationSound();
      }
      incomingIdsRef.current = newestId;
      setMessages(list);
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
    recipientRef.current = recipient;
  }, [recipient]);

  useEffect(() => {
    if (!open) return;
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, messages, staffTyping]);

  const stopTyping = useCallback(() => {
    const st = typingStateRef.current;
    if (!st.active) return;
    st.active = false;
    if (st.timeout) {
      clearTimeout(st.timeout);
      st.timeout = null;
    }
    api("/support/typing", {
      method: "POST",
      body: { recipientRole: recipientRef.current, typing: false },
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (open) return;
    stopTyping();
    setStaffTyping(null);
  }, [open, stopTyping]);

  useEffect(
    () => () => {
      const st = typingStateRef.current;
      if (st.timeout) clearTimeout(st.timeout);
      if (staffTypingTimerRef.current)
        clearTimeout(staffTypingTimerRef.current);
    },
    [],
  );

  function handleBodyChange(value) {
    setBody(value);
    const st = typingStateRef.current;
    if (!value.trim()) {
      stopTyping();
      return;
    }
    const now = Date.now();
    if (!st.active || now - st.sentAt > 1600) {
      st.sentAt = now;
      st.active = true;
      api("/support/typing", {
        method: "POST",
        body: { recipientRole: recipientRef.current, typing: true },
      }).catch(() => {});
    }
    if (st.timeout) clearTimeout(st.timeout);
    st.timeout = setTimeout(() => {
      st.active = false;
      st.timeout = null;
      api("/support/typing", {
        method: "POST",
        body: { recipientRole: recipientRef.current, typing: false },
      }).catch(() => {});
    }, 2200);
  }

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
      if (!openRef.current && count > prev && r.latest) {
        setNewToast(r.latest);
        playNotificationSound();
      }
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
        if (!event || event.type !== "support") return;
        if (event.kind === "typing") {
          if (event.from === "student") return;
          if (event.typing) {
            setStaffTyping({
              role: event.senderRole || event.from,
              label: event.senderLabel,
            });
            if (staffTypingTimerRef.current)
              clearTimeout(staffTypingTimerRef.current);
            staffTypingTimerRef.current = setTimeout(
              () => setStaffTyping(null),
              3200,
            );
          } else {
            if (staffTypingTimerRef.current)
              clearTimeout(staffTypingTimerRef.current);
            setStaffTyping(null);
          }
          return;
        }
        if (event.kind !== "reply") return;
        playNotificationSound();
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

  useEffect(() => {
    if (!actionError) return;
    const id = setTimeout(() => setActionError(""), 5500);
    return () => clearTimeout(id);
  }, [actionError]);

  function openPanel() {
    setOpen(true);
    setActionError("");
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
      setActionError("Tulis pesan terlebih dahulu.");
      return;
    }
    if (text.length > 1000) {
      setActionError("Pesan maksimal 1000 karakter.");
      return;
    }
    stopTyping();
    setSending(true);
    setActionError("");
    try {
      const r = await api("/support/messages", {
        method: "POST",
        body: { recipientRole: recipient, body: text },
      });
      if (r.providerStatus === "failed")
        setActionError("Pesan tersimpan, tetapi gagal dikirim ke WhatsApp.");
      else if (recipient === "admin" && r.providerStatus === "skipped")
        setActionError(
          "Pesan tersimpan, tetapi integrasi WhatsApp belum aktif.",
        );
      setBody("");
      loadMessages(true);
      markRead();
    } catch (err) {
      setActionError(err.message || "Pesan belum terkirim. Coba lagi.");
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
          {actionError && (
            <div className="chat-error-toast" role="alert">
              {actionError}
            </div>
          )}
          <header className="chat-head">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <CharacterAvatar
                avatarId={me?.avatarId || "luma-turtle"}
                size={34}
                label={me?.name ? `Avatar ${me.name}` : undefined}
              />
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
                  className={
                    incoming ? "chat-msg chat-msg-in" : "chat-msg chat-msg-out"
                  }
                >
                  <header>
                    <span className="chat-msg-to">
                      {incoming
                        ? replyLabel(m)
                        : `${me?.name || "Saya"} → ${m.recipientRole === "admin" ? "Admin" : "Guru"}`}
                    </span>
                    {formatTime(m.createdAt) && (
                      <time dateTime={m.createdAt}>
                        {formatTime(m.createdAt)}
                      </time>
                    )}
                  </header>
                  <p>{m.body}</p>
                </article>
              );
            })}
            {staffTyping && (
              <div className="chat-typing" role="status">
                <span className="chat-typing-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {replyLabel({
                  senderRole: staffTyping.role,
                  senderLabel: staffTyping.label,
                })}{" "}
                sedang mengetik…
              </div>
            )}
          </div>

          <div className="chat-foot">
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
                  onChange={(e) => handleBodyChange(e.target.value)}
                  maxLength={1000}
                  rows={2}
                  placeholder="Tulis pertanyaan atau kendalamu…"
                  disabled={sending}
                />
                {body.length > 900 && <small>{body.length}/1000</small>}
              </label>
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
            Balasan baru dari {replyLabel(newToast)}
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

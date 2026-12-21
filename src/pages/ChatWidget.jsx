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
    [infoNotice, setInfoNotice] = useState(""),
    [me, setMe] = useState(null),
    [teacher, setTeacher] = useState(null),
    [teachers, setTeachers] = useState([]),
    [selectedTeacherId, setSelectedTeacherId] = useState(""),
    [anychatConfigured, setAnychatConfigured] = useState(false),
    [anychatWidgetId, setAnychatWidgetId] = useState(null),
    [supportWhatsapp, setSupportWhatsapp] = useState("628214009988"),
    [supportDisplayPhone, setSupportDisplayPhone] = useState("0821-4009988"),
    [unread, setUnread] = useState(0),
    [newToast, setNewToast] = useState(null),
    [staffTyping, setStaffTyping] = useState(null);

  const textareaRef = useRef(null),
    messagesRef = useRef(null),
    unreadRef = useRef(0),
    openRef = useRef(false),
    recipientRef = useRef("guru"),
    teacherRef = useRef(null),
    selectedTeacherIdRef = useRef(""),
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
      const assigned = r?.teacher ?? null;
      const list = Array.isArray(r?.teachers) ? r.teachers : [];
      setTeacher(assigned);
      setTeachers(list);
      setSelectedTeacherId((prev) => {
        if (assigned) return assigned.id;
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id ?? "";
      });
      setAnychatConfigured(Boolean(r?.anychatConfigured));
      setAnychatWidgetId(r?.anychatWidgetId || null);
      if (r?.supportWhatsapp) setSupportWhatsapp(r.supportWhatsapp);
      if (r?.supportDisplayPhone) setSupportDisplayPhone(r.supportDisplayPhone);
    } catch {
      setTeacher(null);
      setTeachers([]);
    }
  }, []);

  // Load context once on mount so optional AnyChat widget & WA info are ready immediately
  useEffect(() => {
    loadContext();
  }, [loadContext]);

  // Embed AnyChat.one floating widget script when ANYCHAT_WIDGET_ID is configured
  useEffect(() => {
    if (!anychatWidgetId || typeof document === "undefined") return;
    if (document.getElementById("contactus-jssdk")) return;
    const s = document.createElement("script");
    s.id = "contactus-jssdk";
    s.async = true;
    s.src = `https://api.anychat.one/widget/${encodeURIComponent(anychatWidgetId)}?r=${encodeURIComponent(window.location.href)}`;
    document.body.appendChild(s);
  }, [anychatWidgetId]);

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
    teacherRef.current = teacher;
  }, [teacher]);

  useEffect(() => {
    selectedTeacherIdRef.current = selectedTeacherId;
  }, [selectedTeacherId]);

  useEffect(() => {
    if (!open) return;
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, messages, staffTyping]);

  const typingPayload = useCallback((typing) => {
    const out = { recipientRole: recipientRef.current, typing };
    if (
      recipientRef.current === "guru" &&
      !teacherRef.current &&
      selectedTeacherIdRef.current
    ) {
      out.teacherId = selectedTeacherIdRef.current;
    }
    return out;
  }, []);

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
      body: typingPayload(false),
    }).catch(() => {});
  }, [typingPayload]);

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
        body: typingPayload(true),
      }).catch(() => {});
    }
    if (st.timeout) clearTimeout(st.timeout);
    st.timeout = setTimeout(() => {
      st.active = false;
      st.timeout = null;
      api("/support/typing", {
        method: "POST",
        body: typingPayload(false),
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

  useEffect(() => {
    if (!infoNotice) return;
    const id = setTimeout(() => setInfoNotice(""), 5500);
    return () => clearTimeout(id);
  }, [infoNotice]);

  function openPanel() {
    setOpen(true);
    setActionError("");
    setInfoNotice("");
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
    setInfoNotice("");
    try {
      const payload = { recipientRole: recipient, body: text };
      if (recipient === "guru" && !teacher && selectedTeacherId) {
        payload.teacherId = selectedTeacherId;
      }
      const r = await api("/support/messages", {
        method: "POST",
        body: payload,
      });
      if (r.providerStatus === "failed") {
        setActionError(
          "Pesan tersimpan di inbox Admin, tetapi gagal dikirim ke WhatsApp. Gunakan tombol Chat via WA.",
        );
      } else if (recipient === "admin" && r.providerStatus === "sent") {
        setInfoNotice(
          "Terkirim ke Admin & diteruskan ke WhatsApp via AnyChat.",
        );
      } else if (recipient === "admin" && r.providerStatus === "skipped") {
        setInfoNotice(
          "Pesan tersimpan di inbox Admin. Klik Chat via WA untuk langsung ke WhatsApp Admin.",
        );
      }
      setBody("");
      loadMessages(true);
      markRead();
    } catch (err) {
      setActionError(err.message || "Pesan belum terkirim. Coba lagi.");
    } finally {
      setSending(false);
    }
  }

  const lastAdminMsg = [...messages]
    .reverse()
    .find((m) => m.direction === "out" && m.recipientRole === "admin");
  const waText = body.trim()
    ? `Halo Admin OSEE SINAU, saya ${me?.name || "Murid"}. ${body.trim()}`
    : lastAdminMsg?.body
      ? `Halo Admin OSEE SINAU, saya ${me?.name || "Murid"}. ${lastAdminMsg.body}`
      : `Halo Admin OSEE SINAU, saya ${me?.name || "Murid"} butuh bantuan terkait webapp SINAU.`;
  const waHref = `https://wa.me/${supportWhatsapp}?text=${encodeURIComponent(waText)}`;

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
          {!actionError && infoNotice && (
            <div className="chat-info-toast" role="status">
              {infoNotice}
            </div>
          )}
          <header className="chat-head">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <CharacterAvatar
                avatarId={me?.avatarId || "kura-kura"}
                size={34}
                label={me?.name ? `Avatar ${me.name}` : undefined}
              />
              <div>
                <strong>Live Chat Bantuan</strong>
                <small>Pilih kirim ke Guru atau Admin (WhatsApp).</small>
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
                hint="Tulis pertanyaan materi ke Guru atau kendala webapp ke Admin."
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
              <div
                className="chat-recipient-tabs"
                role="group"
                aria-label="Pilih penerima pesan"
              >
                <button
                  type="button"
                  className={`chat-recipient-tab ${recipient === "guru" ? "active" : ""}`}
                  aria-pressed={recipient === "guru"}
                  disabled={sending}
                  onClick={() => setRecipient("guru")}
                >
                  Guru
                </button>
                <button
                  type="button"
                  className={`chat-recipient-tab ${recipient === "admin" ? "active" : ""}`}
                  aria-pressed={recipient === "admin"}
                  disabled={sending}
                  onClick={() => setRecipient("admin")}
                >
                  Admin (WA)
                </button>
              </div>

              {recipient === "guru" && teacher && (
                <p className="chat-target-note">
                  Guru kelasmu: <strong>{teacher.name}</strong>
                </p>
              )}

              {recipient === "guru" && !teacher && teachers.length > 0 && (
                <label className="chat-recipient">
                  <span>Pilih Guru</span>
                  <select
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    disabled={sending}
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {recipient === "guru" && !teacher && teachers.length === 0 && (
                <p className="chat-target-note">
                  Pesan diteruskan ke inbox Guru begitu pengajar tersedia.
                </p>
              )}

              {recipient === "admin" && (
                <div className="chat-wa-bar">
                  <span className="chat-wa-status">
                    {anychatConfigured
                      ? `● AnyChat WA aktif (${supportDisplayPhone})`
                      : `Admin · WA ${supportDisplayPhone}`}
                  </span>
                  <a
                    className="chat-wa-link"
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {anychatConfigured ? "Buka WA →" : "Chat via WA →"}
                  </a>
                </div>
              )}

              <label className="chat-body">
                <span>Pesan</span>
                <textarea
                  ref={textareaRef}
                  value={body}
                  onChange={(e) => handleBodyChange(e.target.value)}
                  maxLength={1000}
                  rows={2}
                  placeholder={
                    recipient === "admin"
                      ? "Laporkan kendala webapp atau pertanyaan admin…"
                      : "Tulis pertanyaan materi ke guru…"
                  }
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

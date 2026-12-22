import React, { useCallback, useEffect, useRef, useState } from "react";
import { formatDateTimeShort } from "../format";
import { api } from "../api";
import { Icon } from "./UI";
import EmptyState from "./EmptyState";
import { CharacterAvatar } from "./Avatar";
import { subscribeSupportEvents } from "../supportEvents";
import { playNotificationSound } from "../notificationSound";
import "../support-inbox.css";

function replyLabel(m) {
  const role = m.senderRole === "guru" ? "Guru" : "Admin";
  const name = m.senderLabel;
  return !name || name === "Guru" || name === "Admin"
    ? role
    : `${role} · ${name}`;
}

function threadPrefix(t, role) {
  if (t.lastDirection !== "in") return "";
  const sender = t.lastSenderRole || "admin";
  const isMe =
    (role === "admin" && sender === "admin") ||
    (role === "guru" && sender === "guru");
  return isMe ? "Anda: " : `${sender === "guru" ? "Guru" : "Admin"}: `;
}

function formatTime(value) {
  return formatDateTimeShort(value);
}

export function useSupportUnread() {
  const [unread, setUnread] = useState(0);
  const prevRef = useRef(0);
  const initializedRef = useRef(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api("/support/unread");
        if (!alive) return;
        const count = Number(r.unread) || 0;
        if (initializedRef.current && count > prevRef.current)
          playNotificationSound();
        initializedRef.current = true;
        prevRef.current = count;
        setUnread(count);
      } catch {
        return;
      }
    };
    load();
    const unsubscribe = subscribeSupportEvents((event) => {
      if (event?.type === "support") load();
    });
    const id = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(id);
      unsubscribe();
    };
  }, []);
  return [unread, setUnread];
}

export default function SupportInbox({ role, onRead }) {
  const [threads, setThreads] = useState([]),
    [threadsState, setThreadsState] = useState("loading"),
    [threadsError, setThreadsError] = useState(""),
    [activeId, setActiveId] = useState(null),
    [thread, setThread] = useState(null),
    [threadState, setThreadState] = useState("idle"),
    [threadError, setThreadError] = useState(""),
    [body, setBody] = useState(""),
    [sending, setSending] = useState(false),
    [sendError, setSendError] = useState(""),
    [studentTyping, setStudentTyping] = useState(false);
  const messagesRef = useRef(null),
    activeIdRef = useRef(null),
    studentTypingTimerRef = useRef(null),
    replyTypingRef = useRef({ sentAt: 0, active: false, timeout: null });

  const loadThreads = useCallback(async (silent = false) => {
    if (!silent) setThreadsState("loading");
    setThreadsError("");
    try {
      const r = await api("/support/inbox");
      const list = Array.isArray(r.threads) ? r.threads : [];
      setThreads(list);
      setThreadsState("ready");
      setActiveId((prev) => prev || list[0]?.userId || null);
    } catch (e) {
      if (!silent) {
        setThreadsError(e.message || "Inbox belum bisa dimuat.");
        setThreadsState("error");
      }
    }
  }, []);

  const loadThread = useCallback(async (userId, silent = false) => {
    if (!userId) return;
    if (!silent) setThreadState("loading");
    setThreadError("");
    try {
      const r = await api(`/support/inbox/${userId}`);
      setThread(r);
      setThreadState("ready");
    } catch (e) {
      if (!silent) {
        setThreadError(e.message || "Pesan belum bisa dimuat.");
        setThreadState("error");
      }
    }
  }, []);

  const markRead = useCallback(async () => {
    try {
      await api("/support/read", { method: "POST", body: {} });
    } catch {
      return;
    }
  }, []);

  const stopReplyTyping = useCallback(() => {
    const st = replyTypingRef.current;
    if (!st.active) return;
    st.active = false;
    if (st.timeout) {
      clearTimeout(st.timeout);
      st.timeout = null;
    }
    if (activeIdRef.current)
      api("/support/typing", {
        method: "POST",
        body: { userId: activeIdRef.current, typing: false },
      }).catch(() => {});
  }, []);

  function handleReplyChange(value) {
    setBody(value);
    const st = replyTypingRef.current;
    if (!value.trim()) {
      stopReplyTyping();
      return;
    }
    if (!activeIdRef.current) return;
    const now = Date.now();
    if (!st.active || now - st.sentAt > 1600) {
      st.sentAt = now;
      st.active = true;
      api("/support/typing", {
        method: "POST",
        body: { userId: activeIdRef.current, typing: true },
      }).catch(() => {});
    }
    if (st.timeout) clearTimeout(st.timeout);
    st.timeout = setTimeout(() => {
      st.active = false;
      st.timeout = null;
      if (activeIdRef.current)
        api("/support/typing", {
          method: "POST",
          body: { userId: activeIdRef.current, typing: false },
        }).catch(() => {});
    }, 2200);
  }

  useEffect(() => {
    activeIdRef.current = activeId;
    setStudentTyping(false);
    stopReplyTyping();
  }, [activeId, stopReplyTyping]);

  useEffect(
    () => () => {
      const st = replyTypingRef.current;
      if (st.timeout) clearTimeout(st.timeout);
      if (studentTypingTimerRef.current)
        clearTimeout(studentTypingTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!activeId) return;
    loadThread(activeId);
    markRead();
    onRead?.(0);
  }, [activeId, loadThread, markRead, onRead]);

  useEffect(() => {
    const id = setInterval(() => {
      loadThreads(true);
      if (activeId) loadThread(activeId, true);
      markRead();
      onRead?.(0);
    }, 15000);
    return () => clearInterval(id);
  }, [activeId, loadThread, loadThreads, markRead, onRead]);

  useEffect(
    () =>
      subscribeSupportEvents((event) => {
        if (!event || event.type !== "support") return;
        if (event.kind === "typing") {
          if (event.from !== "student") return;
          if (event.userId !== activeIdRef.current) return;
          if (event.typing) {
            setStudentTyping(true);
            if (studentTypingTimerRef.current)
              clearTimeout(studentTypingTimerRef.current);
            studentTypingTimerRef.current = setTimeout(
              () => setStudentTyping(false),
              3200,
            );
          } else {
            if (studentTypingTimerRef.current)
              clearTimeout(studentTypingTimerRef.current);
            setStudentTyping(false);
          }
          return;
        }
        if (event.kind === "message") playNotificationSound();
        if (event.kind === "message" || event.kind === "inbox") {
          loadThreads(true);
          if (activeId) loadThread(activeId, true);
          markRead();
          onRead?.(0);
        }
      }),
    [activeId, loadThread, loadThreads, markRead, onRead],
  );

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread, activeId, studentTyping]);

  async function submit(e) {
    e.preventDefault();
    const text = body.trim();
    if (!text) {
      setSendError("Tulis balasan terlebih dahulu.");
      return;
    }
    if (text.length > 1000) {
      setSendError("Pesan maksimal 1000 karakter.");
      return;
    }
    stopReplyTyping();
    setSending(true);
    setSendError("");
    try {
      await api(`/support/inbox/${activeId}/reply`, {
        method: "POST",
        body: { body: text },
      });
      setBody("");
      await loadThread(activeId, true);
      await loadThreads(true);
    } catch (err) {
      setSendError(err.message || "Balasan belum terkirim. Coba lagi.");
    } finally {
      setSending(false);
    }
  }

  const activeThread = threads.find((t) => t.userId === activeId);
  const studentName =
    thread?.student?.name || activeThread?.studentName || "Murid";

  return (
    <section className="sinbox">
      <header className="sinbox-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="mail" size={13} />{" "}
            {role === "admin" ? "INBOX ADMIN" : "INBOX GURU"}
          </span>
          <h2>Bantuan murid</h2>
          <p>
            {role === "admin"
              ? "Semua percakapan bantuan murid (global) — balas langsung dari sini."
              : "Percakapan bantuan dari murid yang ditugaskan kepada Anda."}
          </p>
        </div>
        <div className="sinbox-hero-side">
          <span className={`sinbox-role-badge ${role}`}>
            <Icon name={role === "admin" ? "user" : "guide"} size={13} />{" "}
            {role === "admin"
              ? "Admin · semua murid"
              : "Guru · murid binaan"}
          </span>
          <button
            className="sinbox-refresh"
            type="button"
            onClick={() => {
              loadThreads();
              if (activeId) loadThread(activeId);
            }}
          >
            <Icon name="refresh" size={14} /> Muat ulang
          </button>
        </div>
      </header>

      <div className="sinbox-grid">
        <aside className="sinbox-list">
          <div className="sinbox-list-head">
            <span>Percakapan</span>
            <strong>{threads.length}</strong>
          </div>
          {threadsState === "loading" && (
            <p className="sinbox-note">Memuat percakapan…</p>
          )}
          {threadsState === "error" && (
            <p className="form-error" role="alert">
              {threadsError}
            </p>
          )}
          {threadsState === "ready" && threads.length === 0 && (
            <EmptyState
              compact
              title="Belum ada percakapan"
              hint="Pesan bantuan dari murid akan muncul di sini."
            />
          )}
          {threads.map((t) => (
            <button
              key={t.userId}
              type="button"
              className={
                t.userId === activeId ? "sinbox-thread active" : "sinbox-thread"
              }
              aria-pressed={t.userId === activeId}
              onClick={() => setActiveId(t.userId)}
            >
              <CharacterAvatar
                avatarId={t.avatarId || "kura-kura"}
                size={36}
                label={t.studentName ? `Avatar ${t.studentName}` : undefined}
              />
              <span className="sinbox-thread-main">
                <strong>{t.studentName}</strong>
                <span className="sinbox-thread-preview">
                  {threadPrefix(t, role)}
                  {t.lastMessage}
                </span>
              </span>
              <time>{formatTime(t.lastAt)}</time>
            </button>
          ))}
        </aside>

        <div className="sinbox-chat">
          {!activeId ? (
            <div className="sinbox-placeholder">
              <EmptyState
                compact
                title="Pilih percakapan"
                hint="Pilih murid di daftar untuk melihat pesan bantuan."
              />
            </div>
          ) : (
            <>
              <header className="sinbox-chat-head">
                <CharacterAvatar
                  avatarId={
                    thread?.student?.avatarId ||
                    activeThread?.avatarId ||
                    "kura-kura"
                  }
                  size={38}
                  label={studentName ? `Avatar ${studentName}` : undefined}
                />
                <div>
                  <strong>{studentName}</strong>
                  <small>
                    {role === "admin"
                      ? "Semua pesan bantuan murid ini (guru & admin)."
                      : "Pesan murid untuk guru (Anda)."}
                  </small>
                </div>
                <span className={`sinbox-chat-role ${role}`}>
                  {role === "admin" ? "Admin" : "Guru"}
                </span>
              </header>
              <div className="sinbox-messages" ref={messagesRef}>
                {threadState === "loading" && (
                  <p className="sinbox-note">Memuat pesan…</p>
                )}
                {threadState === "error" && (
                  <p className="form-error" role="alert">
                    {threadError}
                  </p>
                )}
                {threadState === "ready" &&
                  (thread?.messages?.length ? (
                    thread.messages.map((m) => (
                      <article
                        key={m.id}
                        className={`sinbox-msg ${m.direction === "in" ? "in" : "out"}`}
                      >
                        <header>
                          <span>
                            {m.direction === "in"
                              ? replyLabel(m)
                              : `${studentName} → ${m.recipientRole === "admin" ? "Admin" : "Guru"}`}
                          </span>
                          {formatTime(m.createdAt) && (
                            <time>{formatTime(m.createdAt)}</time>
                          )}
                        </header>
                        <p>{m.body}</p>
                        {m.direction === "out" &&
                          role === "admin" &&
                          m.providerStatus === "sent" && (
                            <span className="sinbox-status">
                              Terkirim ke WhatsApp admin
                            </span>
                          )}
                      </article>
                    ))
                  ) : (
                    <EmptyState
                      compact
                      title="Belum ada pesan"
                      hint="Belum ada pesan bantuan dari murid ini."
                    />
                  ))}
                {studentTyping && (
                  <div className="chat-typing" role="status">
                    <span className="chat-typing-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {studentName} sedang mengetik…
                  </div>
                )}
              </div>
              <form className="sinbox-reply" onSubmit={submit}>
                {sendError && (
                  <p className="form-error" role="alert">
                    {sendError}
                  </p>
                )}
                <textarea
                  value={body}
                  onChange={(e) => handleReplyChange(e.target.value)}
                  maxLength={1000}
                  rows={2}
                  placeholder="Tulis balasan untuk murid…"
                  disabled={sending}
                />
                <div className="sinbox-reply-foot">
                  <small>{body.length}/1000</small>
                  <button
                    className="btn primary small"
                    type="submit"
                    disabled={sending || !body.trim()}
                  >
                    {sending ? "MENGIRIM…" : "KIRIM BALASAN"}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

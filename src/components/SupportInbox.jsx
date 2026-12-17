import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "./UI";
import EmptyState from "./EmptyState";
import { subscribeSupportEvents } from "../supportEvents";
import "../support-inbox.css";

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

export function useSupportUnread() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api("/support/unread");
        if (alive) setUnread(Number(r.unread) || 0);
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
    [sendError, setSendError] = useState("");
  const messagesRef = useRef(null);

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
  }, [thread, activeId]);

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
      <header className="sinbox-head">
        <div>
          <span className="eyebrow">
            {role === "admin" ? "INBOX ADMIN" : "INBOX GURU"}
          </span>
          <h1>Bantuan murid</h1>
          <p>
            {role === "admin"
              ? "Semua percakapan bantuan murid (global) — balas langsung dari sini."
              : "Percakapan bantuan dari murid yang ditugaskan kepada Anda."}
          </p>
        </div>
        <button
          className="sinbox-refresh"
          type="button"
          onClick={() => {
            loadThreads();
            if (activeId) loadThread(activeId);
          }}
        >
          <Icon name="practice" size={16} /> Muat ulang
        </button>
      </header>

      <div className="sinbox-grid">
        <aside className="sinbox-list">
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
              <span className="sinbox-avatar" aria-hidden="true">
                {(t.studentName || "?").slice(0, 1).toUpperCase()}
              </span>
              <span className="sinbox-thread-main">
                <strong>{t.studentName}</strong>
                <span className="sinbox-thread-preview">
                  {t.lastDirection === "in" ? "Anda: " : ""}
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
                <strong>{studentName}</strong>
                <small>
                  {role === "admin"
                    ? "Semua pesan bantuan murid ini (guru & admin)."
                    : "Pesan murid untuk guru (Anda)."}
                </small>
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
                              ? m.senderLabel || "Balasan"
                              : `Murid → ${m.recipientRole === "admin" ? "Admin" : "Guru"}`}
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
              </div>
              <form className="sinbox-reply" onSubmit={submit}>
                {sendError && (
                  <p className="form-error" role="alert">
                    {sendError}
                  </p>
                )}
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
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

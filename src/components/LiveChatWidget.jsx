import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "./UI";
import { CharacterAvatar } from "./Avatar";

function formatClock(ms) {
  try {
    return new Date(ms).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function LiveChatWidget({ user }) {
  const isTeacher = user?.role === "teacher";
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState(null);
  const [channel, setChannel] = useState(isTeacher ? "inbox" : "teacher"); // teacher | admin | inbox
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [anychatLoaded, setAnychatLoaded] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    setChannel(isTeacher ? "inbox" : "teacher");
    setActiveThreadId(null);
  }, [isTeacher]);

  const loadConfig = useCallback(async () => {
    try {
      const r = await api("/chat/config");
      setConfig(r);
    } catch {
      // Ignore config fetch error until popup opens
    }
  }, []);

  useEffect(() => {
    if (user?.id) loadConfig();
  }, [user?.id, loadConfig]);

  // Dynamically load official AnyChat.one script once when ANYCHAT_WIDGET_ID is configured
  useEffect(() => {
    if (!config?.anychatEnabled || !config.anychatScriptUrl) return;
    if (document.getElementById("contactus-jssdk")) {
      setAnychatLoaded(true);
      return;
    }
    const js = document.createElement("script");
    js.id = "contactus-jssdk";
    js.async = true;
    js.src = `${config.anychatScriptUrl}?r=${encodeURIComponent(window.location.href)}`;
    js.onload = () => setAnychatLoaded(true);
    document.head.appendChild(js);
  }, [config?.anychatEnabled, config?.anychatScriptUrl]);

  const loadThreads = useCallback(async () => {
    if (!open) return;
    try {
      const scope = channel === "inbox" && isTeacher ? "?scope=inbox" : "";
      const r = await api(`/chat/threads${scope}`);
      const all = r.threads || [];
      if (channel === "inbox") {
        setThreads(all);
      } else {
        setThreads(all.filter((t) => t.targetType === channel));
      }
    } catch (e) {
      setError(e.message);
    }
  }, [open, channel, isTeacher]);

  const loadMessages = useCallback(async (threadId) => {
    if (!threadId) {
      setMessages([]);
      return;
    }
    try {
      const r = await api(`/chat/threads/${threadId}/messages`);
      setMessages(r.messages || []);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    loadConfig();
    loadThreads();
    const id = setInterval(() => {
      loadThreads();
      if (activeThreadId) loadMessages(activeThreadId);
    }, 4000);
    return () => clearInterval(id);
  }, [open, loadConfig, loadThreads, activeThreadId, loadMessages]);

  useEffect(() => {
    if (open && activeThreadId) {
      loadMessages(activeThreadId);
    }
  }, [open, activeThreadId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length, open]);

  async function sendMessage(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    try {
      if (activeThreadId) {
        const r = await api(`/chat/threads/${activeThreadId}/messages`, {
          method: "POST",
          body: { body: text },
        });
        setMessages((prev) => [...prev, r.message]);
        setDraft("");
        loadThreads();
      } else {
        const targetType = channel === "admin" ? "admin" : "teacher";
        const r = await api("/chat/threads", {
          method: "POST",
          body: {
            targetType,
            teacherId:
              targetType === "teacher" && selectedTeacherId
                ? selectedTeacherId
                : null,
            subject:
              targetType === "admin"
                ? "Kendala Webapp / Admin"
                : "Live Chat Murid ke Guru",
            message: text,
          },
        });
        setDraft("");
        setActiveThreadId(r.thread.id);
        await loadThreads();
        await loadMessages(r.thread.id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function buildWhatsappHref() {
    const waNum = config?.supportWhatsapp || "628214009988";
    const lastText =
      draft.trim() ||
      messages[messages.length - 1]?.body ||
      "Halo Admin OSEE Digital, saya ada kendala di webapp Sinau.";
    const composed = `[Sinau Live Chat]\nNama: ${user?.name || "Pengguna"} (${isTeacher ? "Guru" : "Murid"})\nEmail: ${user?.email || "-"}\nPesan: ${lastText}`;
    return `https://wa.me/${waNum}?text=${encodeURIComponent(composed)}`;
  }

  function triggerAnychat() {
    // Try opening AnyChat widget popup if loaded on window
    const btn =
      document.querySelector(".arcontactus-message-button") ||
      document.querySelector('[id*="arcontactus"] button');
    if (btn) {
      btn.click();
      return;
    }
    window.open(buildWhatsappHref(), "_blank", "noopener,noreferrer");
  }

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const teachers = config?.teachers || [];

  return (
    <div className="livechat-root">
      {open && (
        <section
          className="livechat-popup"
          role="dialog"
          aria-label="Live Chat Sinau"
          data-testid="livechat-popup"
        >
          <header className="livechat-header">
            <div className="livechat-head-info">
              <Icon name="chat" size={20} />
              <div>
                <strong>Live Chat Sinau</strong>
                <small>
                  {isTeacher
                    ? "Balas murid atau hubungi Admin"
                    : "Pilih tujuan: Guru atau Admin WA"}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="livechat-close"
              aria-label="Tutup Live Chat"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" size={18} />
            </button>
          </header>

          <div
            className="livechat-switcher"
            role="tablist"
            aria-label="Tujuan Live Chat"
          >
            {isTeacher ? (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === "inbox"}
                  className={channel === "inbox" ? "active" : ""}
                  onClick={() => {
                    setChannel("inbox");
                    setActiveThreadId(null);
                    setError("");
                  }}
                >
                  Inbox Murid
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === "admin"}
                  className={channel === "admin" ? "active" : ""}
                  onClick={() => {
                    setChannel("admin");
                    setActiveThreadId(null);
                    setError("");
                  }}
                >
                  Admin (WA / AnyChat)
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === "teacher"}
                  className={channel === "teacher" ? "active" : ""}
                  onClick={() => {
                    setChannel("teacher");
                    setActiveThreadId(null);
                    setError("");
                  }}
                >
                  Chat Guru
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === "admin"}
                  className={channel === "admin" ? "active" : ""}
                  onClick={() => {
                    setChannel("admin");
                    setActiveThreadId(null);
                    setError("");
                  }}
                >
                  Chat Admin (WA)
                </button>
              </>
            )}
          </div>

          {channel === "admin" && (
            <div className="livechat-anychat-banner">
              <div className="livechat-anychat-meta">
                <span
                  className={`anychat-dot ${config?.anychatEnabled ? "on" : "ready"}`}
                />
                <span>
                  {config?.anychatEnabled
                    ? `AnyChat OSEE Digital aktif${anychatLoaded ? "" : " (memuat…)"}`
                    : `Admin WA OSEE Digital (${config?.supportDisplayPhone || "0821-4009988"})`}
                </span>
              </div>
              <div className="livechat-anychat-actions">
                {config?.anychatEnabled && (
                  <button
                    type="button"
                    className="wa-bridge-btn primary"
                    onClick={triggerAnychat}
                  >
                    Buka AnyChat
                  </button>
                )}
                <a
                  href={buildWhatsappHref()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wa-bridge-btn"
                >
                  Lanjut ke WhatsApp →
                </a>
              </div>
            </div>
          )}

          {error && (
            <p className="livechat-error" role="alert">
              {error}
            </p>
          )}

          <div className="livechat-body">
            {activeThread ? (
              <div className="livechat-conversation">
                <div className="livechat-thread-bar">
                  <button
                    type="button"
                    className="livechat-back"
                    onClick={() => setActiveThreadId(null)}
                  >
                    <Icon name="back" size={16} /> Daftar chat
                  </button>
                  <span className="livechat-thread-title">
                    {channel === "inbox"
                      ? activeThread.studentName
                      : activeThread.targetType === "admin"
                        ? "Admin OSEE Digital"
                        : activeThread.teacherName || "Semua Guru"}
                  </span>
                </div>
                <div className="livechat-messages">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`chat-bubble-row ${m.isMine ? "mine" : "theirs"}`}
                    >
                      {!m.isMine && (
                        <CharacterAvatar
                          avatarId={m.senderAvatarId}
                          size={28}
                        />
                      )}
                      <div className="chat-bubble">
                        <div className="chat-bubble-meta">
                          <strong>{m.senderName}</strong>
                          <span>{formatClock(m.createdAt)}</span>
                        </div>
                        <p>{m.body}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              </div>
            ) : (
              <div className="livechat-list-view">
                {channel === "teacher" && !isTeacher && (
                  <label className="livechat-select">
                    Pilih Guru tujuan
                    <select
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                    >
                      <option value="">Semua Guru (Umum)</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.bio ? ` — ${t.bio}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {threads.length > 0 ? (
                  <div className="livechat-threads">
                    {threads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className="livechat-thread-item"
                        onClick={() => setActiveThreadId(t.id)}
                      >
                        <CharacterAvatar
                          avatarId={
                            channel === "inbox"
                              ? t.studentAvatarId
                              : t.teacherAvatarId
                          }
                          size={36}
                        />
                        <div className="livechat-thread-preview">
                          <strong>
                            {channel === "inbox"
                              ? t.studentName
                              : t.targetType === "admin"
                                ? "Admin OSEE Digital"
                                : t.teacherName || "Semua Guru"}
                          </strong>
                          <span>{t.lastMessage?.body || t.subject}</span>
                        </div>
                        <small>{formatClock(t.updatedAt)}</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="livechat-empty">
                    {channel === "inbox"
                      ? "Belum ada pesan masuk dari murid."
                      : channel === "admin"
                        ? "Ada kendala di webapp? Tulis pesan di bawah atau langsung teruskan ke WhatsApp Admin OSEE Digital."
                        : "Punya pertanyaan materi atau kuis? Tulis pesan pertamamu untuk guru di bawah."}
                  </p>
                )}
              </div>
            )}
          </div>

          {!(channel === "inbox" && !activeThread) && (
            <form className="livechat-composer" onSubmit={sendMessage}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  channel === "admin"
                    ? "Tulis kendala webapp untuk Admin…"
                    : channel === "inbox"
                      ? "Balas pesan murid…"
                      : "Tulis pesan untuk Guru…"
                }
                maxLength={1000}
                disabled={busy}
                aria-label="Tulis pesan live chat"
              />
              <button
                type="submit"
                className="livechat-send"
                disabled={busy || !draft.trim()}
                aria-label="Kirim pesan"
              >
                <Icon name="send" size={18} />
              </button>
            </form>
          )}
        </section>
      )}

      <button
        type="button"
        className={`livechat-fab ${open ? "open" : ""}`}
        aria-label={open ? "Tutup Live Chat" : "Buka Live Chat"}
        aria-expanded={open}
        data-testid="livechat-fab"
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name={open ? "close" : "chat"} size={22} />
        <span>{open ? "Tutup" : "Live Chat"}</span>
      </button>
    </div>
  );
}

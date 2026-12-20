import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import { formatCycleRange, formatDate } from "../format";
import EmptyState from "../components/EmptyState";
import SupportInbox, { useSupportUnread } from "../components/SupportInbox";
import { CharacterAvatar } from "../components/Avatar";
import { BankQuestions, BankMaterials } from "../components/BankBrowser";
import "../program.css";
import "../teacher.css";

const SECTIONS = [
  ["listening", "Listening"],
  ["structure", "Structure"],
  ["written", "Written Expression"],
  ["reading", "Reading"],
];
const SECTION_LABEL = Object.fromEntries(SECTIONS);
const DAY_STATUS = { past: "Lalu", current: "Hari ini", upcoming: "Mendatang" };
const VOUCHER_STATUS = {
  active: { label: "Aktif", cls: "ok" },
  used: { label: "Dipakai", cls: "muted" },
  expired: { label: "Kadaluarsa", cls: "warn" },
  none: { label: "Belum", cls: "muted" },
};

function VoucherBadge({ status }) {
  const v = VOUCHER_STATUS[status] ?? VOUCHER_STATUS.none;
  return <span className={`tea-badge ${v.cls}`}>{v.label}</span>;
}

function Monitoring() {
  const [state, setState] = useState("loading"),
    [students, setStudents] = useState([]),
    [detail, setDetail] = useState(null),
    [error, setError] = useState(null);
  const load = useCallback(async () => {
    setState("loading");
    try {
      setStudents((await api("/teacher/students")).students);
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const open = async (id) => {
    setDetail({ loading: true });
    try {
      setDetail(await api(`/teacher/students/${id}`));
    } catch (e) {
      setDetail({ error: e });
    }
  };
  if (state === "loading") return <Spinner label="Memuat murid…" />;
  if (state === "error") return <ErrorBox error={error} retry={load} />;
  return (
    <section className="tea-panel">
      {detail && (
        <div className="tea-detail-backdrop" onClick={() => setDetail(null)}>
          <div className="tea-detail" onClick={(e) => e.stopPropagation()}>
            <div className="tea-detail-head">
              <div className="tea-detail-id">
                <CharacterAvatar
                  avatarId={detail.student?.avatarId || "luma-turtle"}
                  size={46}
                  label={
                    detail.student?.name
                      ? `Avatar ${detail.student.name}`
                      : undefined
                  }
                />
                <div>
                  <span className="eyebrow">PANTAUAN MURID</span>
                  <h2>{detail.student?.name ?? "Memuat…"}</h2>
                  {detail.day1Date && (
                    <div className="tea-sub">
                      Day {detail.currentDay}/7 · mulai{" "}
                      {formatDate(detail.day1Date)}
                    </div>
                  )}
                </div>
              </div>
              <button
                className="icon-button"
                aria-label="Tutup"
                onClick={() => setDetail(null)}
              >
                <Icon name="close" />
              </button>
            </div>
            {detail.error && <ErrorBox error={detail.error} />}
            {detail.days && (
              <div className="tea-days">
                {detail.days.map((d) => {
                  const done = d.materials.filter((m) => m.completed).length;
                  return (
                    <article key={d.day} className={`tea-day ${d.status}`}>
                      <div className="tea-day-top">
                        <strong>Day {d.day}</strong>
                        <span className="tea-badge muted">
                          {DAY_STATUS[d.status]}
                        </span>
                      </div>
                      <div className="tea-day-row">
                        <Icon name="book" size={14} /> Materi:{" "}
                        {d.materials.length
                          ? `${done}/${d.materials.length}`
                          : "—"}
                      </div>
                      <div className="tea-day-row">
                        <Icon name="target" size={14} /> Quiz:{" "}
                        {d.quizzes.length
                          ? d.quizzes
                              .map((q) => `${q.bestScore}/${q.total}`)
                              .join(", ")
                          : "—"}
                      </div>
                      {d.hasSession && (
                        <div className="tea-day-row">
                          <Icon name="practice" size={14} /> Kelas:{" "}
                          {d.attendance ? (
                            <span className="tea-badge ok">Hadir</span>
                          ) : (
                            <span className="tea-badge warn">Belum</span>
                          )}
                        </div>
                      )}
                      {d.voucher && (
                        <div className="tea-day-row">
                          <Icon name="trophy" size={14} /> Voucher {d.voucher}:{" "}
                          <VoucherBadge status={d.voucherStatus} />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="tea-section-head">
        <div>
          <h2>Murid aktif</h2>
          <span className="tea-sub">Cycle 7 hari yang sedang berjalan</span>
        </div>
        <span className="tea-count">{students.length} murid</span>
      </div>

      {students.length === 0 ? (
        <EmptyState
          title="Belum ada murid"
          hint="Daftarkan murid ke cycle-mu dari Konsol Admin → Cycle."
        />
      ) : (
        <div className="tea-students">
          {students.map((s) => {
            const pct = Math.min(100, Math.round((s.currentDay / 7) * 100));
            return (
              <button
                key={s.enrollmentId}
                className="tea-student"
                onClick={() => open(s.enrollmentId)}
              >
                <CharacterAvatar
                  avatarId={s.avatarId || "luma-turtle"}
                  size={44}
                  label={s.name ? `Avatar ${s.name}` : undefined}
                />
                <div className="tea-student-main">
                  <div className="tea-student-name">{s.name}</div>
                  <div className="tea-student-email">{s.email}</div>
                  <div className="tea-progress">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <span className="tea-daychip">Day {s.currentDay}/7</span>
                <span className="tea-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Studio() {
  const [pane, setPane] = useState("materi");
  const [cycles, setCycles] = useState([]),
    [materials, setMaterials] = useState([]),
    [quizzes, setQuizzes] = useState([]),
    [sessions, setSessions] = useState([]),
    [bankRotation, setBankRotation] = useState(null),
    [bankKinds, setBankKinds] = useState([]),
    [msg, setMsg] = useState(null),
    [error, setError] = useState(null);
  const [mForm, setMForm] = useState({
    type: "text",
    title: "",
    section: "reading",
    body: "",
    url: "",
  });
  const [qForm, setQForm] = useState({
    title: "",
    section: "reading",
    timeLimit: "",
    questions: "",
  });
  const [aForm, setAForm] = useState({
    cycleId: "",
    day: 2,
    kind: "material",
    refId: "",
    userId: "",
  });
  const [sForm, setSForm] = useState({ cycleId: "", day: 3 });

  const refresh = useCallback(async () => {
    try {
      const [c, m, q, rot, mats] = await Promise.all([
        api("/cycles"),
        api("/materials"),
        api("/quizzes"),
        api("/admin/bank/rotation"),
        api("/bank/materials"),
      ]);
      setCycles(c.cycles ?? []);
      setMaterials(m.materials ?? []);
      setQuizzes(q.quizzes ?? []);
      setBankRotation(rot);
      setBankKinds(mats.kinds ?? []);
    } catch (e) {
      setError(e);
    }
    try {
      setSessions((await api("/class-sessions")).sessions ?? []);
    } catch {
      setSessions([]);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = async (fn) => {
    setMsg(null);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e);
    }
  };
  const createMaterial = () =>
    run(async () => {
      await api("/materials", {
        method: "POST",
        body: {
          type: mForm.type,
          title: mForm.title,
          section: mForm.section,
          body: mForm.type === "text" ? mForm.body : undefined,
          url: mForm.type !== "text" ? mForm.url : undefined,
        },
      });
      setMForm({ ...mForm, title: "", body: "", url: "" });
      setMsg("Materi dibuat.");
    });
  const createQuiz = () =>
    run(async () => {
      let questions;
      try {
        questions = JSON.parse(qForm.questions);
      } catch {
        throw new Error("Soal harus berupa JSON array yang valid.");
      }
      await api("/quizzes", {
        method: "POST",
        body: {
          title: qForm.title,
          section: qForm.section,
          timeLimit: qForm.timeLimit ? Number(qForm.timeLimit) : undefined,
          questions,
        },
      });
      setQForm({ ...qForm, title: "", questions: "" });
      setMsg("Quiz dibuat.");
    });
  const assign = () =>
    run(async () => {
      await api("/assignments", {
        method: "POST",
        body: {
          cycleId: aForm.cycleId,
          day: Number(aForm.day),
          kind: aForm.kind,
          refId: aForm.refId,
          userId: aForm.userId || undefined,
        },
      });
      setMsg("Materi/quiz di-assign.");
    });
  const createSession = () =>
    run(async () => {
      await api("/class-sessions", {
        method: "POST",
        body: { cycleId: sForm.cycleId, day: Number(sForm.day) },
      });
      setMsg("Sesi kelas dibuat.");
    });

  const refOptions = aForm.kind === "material" ? materials : quizzes;
  const bankQuestionTotal = Object.values(bankRotation?.counts ?? {}).reduce(
    (sum, count) => sum + count,
    0,
  );
  const bankMaterialTotal = bankKinds.reduce(
    (sum, item) => sum + item.count,
    0,
  );
  const panes = [
    ["materi", "Materi", materials.length],
    ["quiz", "Quiz", quizzes.length],
    ["bank-soal", "Bank Soal", bankQuestionTotal],
    ["bank-materi", "Bank Materi", bankMaterialTotal],
    ["assign", "Assign", null],
    ["kelas", "Kelas", sessions.length],
  ];

  return (
    <section className="tea-panel">
      {msg && <div className="inline-ok">{msg}</div>}
      {error && <div className="inline-error">{error.message}</div>}

      <div className="tea-section-head">
        <div>
          <h2>Ruang kelola</h2>
          <span className="tea-sub">
            Buat konten, assign ke cycle, dan atur kelas live
          </span>
        </div>
      </div>

      <div className="tea-subtabs" role="tablist" aria-label="Kelola materi">
        {panes.map(([id, label, count]) => (
          <button
            key={id}
            role="tab"
            aria-selected={pane === id}
            className={pane === id ? "active" : ""}
            onClick={() => setPane(id)}
          >
            {label}
            {count != null && <span className="tea-subcount">{count}</span>}
          </button>
        ))}
      </div>

      {pane === "materi" && (
        <div className="tea-grid-2">
          <form
            className="studio-card"
            onSubmit={(e) => {
              e.preventDefault();
              createMaterial();
            }}
          >
            <h2>Buat materi</h2>
            <label>
              Judul
              <input
                value={mForm.title}
                onChange={(e) => setMForm({ ...mForm, title: e.target.value })}
                required
              />
            </label>
            <div className="tea-field-row">
              <label>
                Tipe
                <select
                  value={mForm.type}
                  onChange={(e) => setMForm({ ...mForm, type: e.target.value })}
                >
                  <option value="text">Teks</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                </select>
              </label>
              <label>
                Mapel
                <select
                  value={mForm.section}
                  onChange={(e) =>
                    setMForm({ ...mForm, section: e.target.value })
                  }
                >
                  {SECTIONS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {mForm.type === "text" ? (
              <label>
                Isi
                <textarea
                  rows={4}
                  value={mForm.body}
                  onChange={(e) => setMForm({ ...mForm, body: e.target.value })}
                  required
                />
              </label>
            ) : (
              <label>
                URL
                <input
                  value={mForm.url}
                  onChange={(e) => setMForm({ ...mForm, url: e.target.value })}
                  placeholder="https://"
                  required
                />
              </label>
            )}
            <button className="btn primary small">Simpan materi</button>
          </form>

          <div className="studio-card">
            <h2>Materi tersimpan</h2>
            {materials.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada materi"
                hint="Buat materi pertama lewat form."
              />
            ) : (
              <div className="tea-items">
                {materials.map((m) => (
                  <div key={m.id} className="tea-item">
                    <span className={`tea-subject ${m.section}`}>
                      {SECTION_LABEL[m.section]}
                    </span>
                    <div className="tea-item-main">
                      <span className="tea-item-title">{m.title}</span>
                      <span className="tea-item-meta">{m.type}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {pane === "quiz" && (
        <div className="tea-grid-2">
          <form
            className="studio-card"
            onSubmit={(e) => {
              e.preventDefault();
              createQuiz();
            }}
          >
            <h2>Buat quiz</h2>
            <label>
              Judul
              <input
                value={qForm.title}
                onChange={(e) => setQForm({ ...qForm, title: e.target.value })}
                required
              />
            </label>
            <div className="tea-field-row">
              <label>
                Mapel
                <select
                  value={qForm.section}
                  onChange={(e) =>
                    setQForm({ ...qForm, section: e.target.value })
                  }
                >
                  {SECTIONS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Batas waktu (detik)
                <input
                  type="number"
                  min="30"
                  max="3600"
                  value={qForm.timeLimit}
                  onChange={(e) =>
                    setQForm({ ...qForm, timeLimit: e.target.value })
                  }
                />
              </label>
            </div>
            <label>
              Soal (JSON array)
              <textarea
                rows={7}
                value={qForm.questions}
                onChange={(e) =>
                  setQForm({ ...qForm, questions: e.target.value })
                }
                placeholder='[{"prompt":"...","options":["A","B"],"accepted":["A"],"explanation":"..."}]'
                required
              />
            </label>
            <button className="btn primary small">Simpan quiz</button>
          </form>

          <div className="studio-card">
            <h2>Quiz tersimpan</h2>
            {quizzes.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada quiz"
                hint="Buat quiz pertama lewat form."
              />
            ) : (
              <div className="tea-items">
                {quizzes.map((q) => (
                  <div key={q.id} className="tea-item">
                    <span className={`tea-subject ${q.section}`}>
                      {SECTION_LABEL[q.section]}
                    </span>
                    <div className="tea-item-main">
                      <span className="tea-item-title">{q.title}</span>
                      <span className="tea-item-meta">
                        {q.questionCount} soal
                        {q.timeLimit ? ` · ${q.timeLimit}s` : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {pane === "bank-soal" && <BankQuestions rotation={bankRotation} />}

      {pane === "bank-materi" && <BankMaterials kinds={bankKinds} />}

      {pane === "assign" && (
        <div className="tea-grid-2">
          <form
            className="studio-card"
            onSubmit={(e) => {
              e.preventDefault();
              assign();
            }}
          >
            <h2>Assign ke cycle</h2>
            <label>
              Cycle
              <select
                value={aForm.cycleId}
                onChange={(e) =>
                  setAForm({ ...aForm, cycleId: e.target.value })
                }
                required
              >
                <option value="">Pilih cycle…</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cycle {formatCycleRange(c.day1_date)}
                  </option>
                ))}
              </select>
            </label>
            <div className="tea-field-row">
              <label>
                Hari (1–7)
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={aForm.day}
                  onChange={(e) => setAForm({ ...aForm, day: e.target.value })}
                />
              </label>
              <label>
                Jenis
                <select
                  value={aForm.kind}
                  onChange={(e) =>
                    setAForm({ ...aForm, kind: e.target.value, refId: "" })
                  }
                >
                  <option value="material">Materi</option>
                  <option value="quiz">Quiz</option>
                </select>
              </label>
            </div>
            <label>
              Konten
              <select
                value={aForm.refId}
                onChange={(e) => setAForm({ ...aForm, refId: e.target.value })}
                required
              >
                <option value="">Pilih…</option>
                {refOptions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn primary small">Assign</button>
          </form>

          <div className="studio-card">
            <h2>Cycle tersedia</h2>
            {cycles.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada cycle"
                hint="Buat cycle di Konsol Admin."
              />
            ) : (
              <div className="tea-items">
                {cycles.map((c) => (
                  <div key={c.id} className="tea-item">
                    <span className="tea-daychip">Cycle</span>
                    <div className="tea-item-main">
                      <span className="tea-item-title">
                        {formatCycleRange(c.day1_date)}
                      </span>
                      <span className="tea-item-meta">
                        {c.status ?? "active"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {pane === "kelas" && (
        <div className="tea-grid-2">
          <form
            className="studio-card"
            onSubmit={(e) => {
              e.preventDefault();
              createSession();
            }}
          >
            <h2>Jadwalkan kelas live</h2>
            <label>
              Cycle
              <select
                value={sForm.cycleId}
                onChange={(e) =>
                  setSForm({ ...sForm, cycleId: e.target.value })
                }
                required
              >
                <option value="">Pilih cycle…</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cycle {formatCycleRange(c.day1_date)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hari
              <select
                value={sForm.day}
                onChange={(e) => setSForm({ ...sForm, day: e.target.value })}
              >
                <option value={1}>Day 1</option>
                <option value={3}>Day 3</option>
                <option value={5}>Day 5</option>
              </select>
            </label>
            <button className="btn primary small">Buat sesi</button>
          </form>

          <div className="studio-card">
            <h2>Sesi kelas</h2>
            {sessions.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada sesi kelas"
                hint="Jadwalkan kelas live lewat form."
              />
            ) : (
              <div className="tea-sessions">
                {sessions.map((s) => (
                  <div key={s.id} className="tea-session">
                    <span className="tea-daychip">Day {s.day}</span>
                    <a className="btn primary small" href={`#/class/${s.id}`}>
                      Masuk Kelas
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Teacher({ user, onLogout }) {
  const [tab, setTab] = useState("monitor");
  const [supportUnread, setSupportUnread] = useSupportUnread();
  return (
    <div className="tea-shell">
      <header className="tea-top">
        <div className="tea-brand">
          <Brand />
          <span className="tea-role">GURU</span>
        </div>
        <div className="tea-nav">
          <div className="tea-segment" role="tablist" aria-label="Menu guru">
            <button
              role="tab"
              aria-selected={tab === "monitor"}
              className={tab === "monitor" ? "active" : ""}
              onClick={() => setTab("monitor")}
            >
              Pantauan
            </button>
            <button
              role="tab"
              aria-selected={tab === "studio"}
              className={tab === "studio" ? "active" : ""}
              onClick={() => setTab("studio")}
            >
              Kelola Materi
            </button>
            <button
              role="tab"
              aria-selected={tab === "support"}
              className={tab === "support" ? "active" : ""}
              onClick={() => setTab("support")}
            >
              Bantuan
              {supportUnread > 0 && tab !== "support" && (
                <span className="support-tab-badge">
                  {supportUnread > 9 ? "9+" : supportUnread}
                </span>
              )}
            </button>
          </div>
        </div>
        <div className="tea-actions">
          <a className="btn secondary small" href="#/profile-edit">
            <Icon name="user" size={16} /> Profil
          </a>
          <button className="btn logout small" onClick={onLogout}>
            <Icon name="exit" size={16} /> Keluar
          </button>
        </div>
      </header>
      <main className="tea-main">
        <div className="tea-hero">
          <div className="tea-hero-left">
            <CharacterAvatar
              avatarId={user.avatarId || "luma-turtle"}
              size={56}
              label={user.name ? `Avatar ${user.name}` : undefined}
            />
            <div>
              <span className="eyebrow">DASHBOARD GURU</span>
              <h1>Halo, {user.name}</h1>
              <div className="tea-hero-sub">
                Kelola materi, jadwalkan kelas live, dan pantau progres murid.
              </div>
            </div>
          </div>
        </div>
        {tab === "monitor" ? (
          <Monitoring />
        ) : tab === "studio" ? (
          <Studio />
        ) : (
          <SupportInbox role="guru" onRead={setSupportUnread} />
        )}
      </main>
    </div>
  );
}

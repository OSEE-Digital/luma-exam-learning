import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, apiUpload } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import { formatCyclePeriod, formatDate, formatDateTime } from "../format";
import EmptyState from "../components/EmptyState";
import SupportInbox, { useSupportUnread } from "../components/SupportInbox";
import { CharacterAvatar } from "../components/Avatar";
import { BankQuestions, BankMaterials } from "../components/BankBrowser";
import "../program.css";
import "../teacher.css";
import "../osee.css";

const CURRICULA = [
  [1, "Curriculum 1 · Listening"],
  [2, "Curriculum 2 · Structure"],
  [3, "Curriculum 3 · Written"],
  [4, "Curriculum 4 · Personalized"],
];
const EMPTY_FEEDBACK = {
  motivation: "",
  appreciation: "",
  note: "",
  evaluation: "",
  recommendation: "",
};

const FEEDBACK_FIELDS = [
  ["motivation", "Motivasi belajar", "Tulis motivasi untuk murid…"],
  ["appreciation", "Apresiasi", "Apresiasi usaha dan progres murid…"],
  ["note", "Catatan guru", "Catatan penting untuk murid…"],
  ["evaluation", "Evaluasi kekurangan", "Area yang masih perlu diperkuat…"],
  [
    "recommendation",
    "Rekomendasi peningkatan",
    "Langkah konkret yang bisa dilakukan murid…",
  ],
];

const cycleDisplayName = (cycle) => {
  if (!cycle) return "";
  const label = cycle.name || cycle.label || "";
  if (label && !/^Cycle \d{4}-\d{2}-\d{2}$/.test(label.trim()))
    return label;
  return `Cycle ${formatCyclePeriod(
    cycle.day1_date,
    cycle.endDate ?? cycle.end_date,
  )}`;
};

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
    [feedbackForm, setFeedbackForm] = useState(EMPTY_FEEDBACK),
    [feedbackBusy, setFeedbackBusy] = useState(false),
    [feedbackMsg, setFeedbackMsg] = useState(null),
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
    setFeedbackMsg(null);
    try {
      const result = await api(`/teacher/students/${id}`);
      setDetail(result);
      setFeedbackForm({
        motivation: result.feedback?.motivation ?? "",
        appreciation: result.feedback?.appreciation ?? "",
        note: result.feedback?.note ?? "",
        evaluation: result.feedback?.evaluation ?? "",
        recommendation: result.feedback?.recommendation ?? "",
      });
    } catch (e) {
      setDetail({ error: e });
    }
  };
  const saveFeedback = async (studentId) => {
    if (feedbackBusy) return;
    setFeedbackBusy(true);
    setFeedbackMsg(null);
    try {
      const result = await api(`/feedback/${studentId}`, {
        method: "PUT",
        body: feedbackForm,
      });
      setDetail((prev) =>
        prev && prev.student ? { ...prev, feedback: result.feedback } : prev,
      );
      setFeedbackMsg({
        ok: true,
        text: "Pesan feedback tersimpan dan tampil di dashboard murid.",
      });
    } catch (e) {
      setFeedbackMsg({
        ok: false,
        text: e.message || "Feedback belum tersimpan.",
      });
    } finally {
      setFeedbackBusy(false);
    }
  };
  useEffect(() => {
    if (!detail) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setDetail(null);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [detail]);

  if (state === "loading") return <Spinner label="Memuat murid…" />;
  if (state === "error") return <ErrorBox error={error} retry={load} />;

  const days = Array.isArray(detail?.days) ? detail.days : [];
  const totalMaterials = days.reduce(
    (sum, day) => sum + day.materials.length,
    0,
  );
  const doneMaterials = days.reduce(
    (sum, day) => sum + day.materials.filter((m) => m.completed).length,
    0,
  );
  const materialPct = totalMaterials
    ? Math.round((doneMaterials / totalMaterials) * 100)
    : 0;
  const quizScores = days
    .flatMap((day) => day.quizzes)
    .filter(
      (quiz) =>
        typeof quiz.bestScore === "number" &&
        quiz.bestScore > 0 &&
        Number(quiz.total) > 0,
    )
    .map((quiz) => Math.round((quiz.bestScore / quiz.total) * 100));
  const quizAvg = quizScores.length
    ? Math.round(
        quizScores.reduce((sum, value) => sum + value, 0) /
          quizScores.length,
      )
    : null;
  const sessions = days.filter((day) => day.hasSession);
  const presentSessions = sessions.filter((day) => day.attendance).length;

  return (
    <section className="tea-panel">
      {detail && (
        <div
          className="tea-detail-backdrop td-backdrop"
          onClick={() => setDetail(null)}
        >
          <div
            className="td-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Detail murid"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="td-head">
              <div className="td-head-id">
                <span className="td-avatar">
                  <CharacterAvatar
                    avatarId={detail.student?.avatarId || "kura-kura"}
                    size={52}
                    label={
                      detail.student?.name
                        ? `Avatar ${detail.student.name}`
                        : undefined
                    }
                  />
                </span>
                <div className="td-head-text">
                  <span className="td-eyebrow">PANTAUAN MURID</span>
                  <h2>{detail.student?.name ?? "Memuat…"}</h2>
                  {detail.student?.email && (
                    <span className="td-email">{detail.student.email}</span>
                  )}
                </div>
              </div>
              <div className="td-head-side">
                {detail.days && (
                  <span className="td-day-chip">
                    <Icon name="flag" size={13} /> Hari{" "}
                    {detail.currentDay}/7
                  </span>
                )}
                <button
                  type="button"
                  className="td-close"
                  aria-label="Tutup detail murid"
                  onClick={() => setDetail(null)}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            </header>

            {detail.loading && (
              <div className="td-loading">
                <Spinner label="Memuat detail murid…" />
              </div>
            )}
            {detail.error && <ErrorBox error={detail.error} />}

            {detail.days && (
              <>
                <div className="td-meta-row">
                  {detail.day1Date && (
                    <span className="td-meta-pill">
                      <Icon name="guide" size={13} /> Mulai{" "}
                      {formatDate(detail.day1Date)}
                    </span>
                  )}
                  <span className="td-meta-pill is-muted">
                    <Icon name="guide" size={13} /> Day{" "}
                    {detail.currentDay}/7
                  </span>
                  {detail.feedback ? (
                    <span className="td-meta-pill is-ok">
                      <Icon name="check" size={13} /> Feedback aktif
                    </span>
                  ) : (
                    <span className="td-meta-pill is-muted">
                      <Icon name="heart" size={13} /> Feedback belum diisi
                    </span>
                  )}
                </div>

                <div className="td-stats">
                  <div className="td-stat">
                    <span>Progres cycle</span>
                    <strong>
                      {detail.currentDay}
                      <em>/7</em>
                    </strong>
                    <div className="td-stat-bar">
                      <i
                        style={{
                          width: `${Math.min(100, Math.round((detail.currentDay / 7) * 100))}%`,
                        }}
                      />
                    </div>
                    <small>hari berjalan</small>
                  </div>
                  <div className="td-stat">
                    <span>Materi selesai</span>
                    <strong>
                      {doneMaterials}
                      <em>/{totalMaterials}</em>
                    </strong>
                    <div className="td-stat-bar">
                      <i style={{ width: `${materialPct}%` }} />
                    </div>
                    <small>{materialPct}% tuntas</small>
                  </div>
                  <div className="td-stat">
                    <span>Rata-rata quiz</span>
                    <strong>
                      {quizAvg === null ? "—" : `${quizAvg}%`}
                    </strong>
                    <div className="td-stat-bar">
                      <i style={{ width: `${quizAvg ?? 0}%` }} />
                    </div>
                    <small>{quizScores.length} quiz dinilai</small>
                  </div>
                  <div className="td-stat">
                    <span>Kehadiran kelas</span>
                    <strong>
                      {presentSessions}
                      <em>/{sessions.length}</em>
                    </strong>
                    <div className="td-stat-bar">
                      <i
                        style={{
                          width: `${sessions.length ? Math.round((presentSessions / sessions.length) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <small>sesi kelas live</small>
                  </div>
                </div>

                <section className="td-section">
                  <div className="td-section-head">
                    <div>
                      <span className="td-section-title">
                        Perjalanan 7 hari
                      </span>
                      <span className="td-section-sub">
                        Ringkasan aktivitas belajar murid per hari
                      </span>
                    </div>
                  </div>
                  <div className="td-days">
                    {days.map((d) => {
                      const done = d.materials.filter(
                        (m) => m.completed,
                      ).length;
                      const materialDonePct = d.materials.length
                        ? Math.round((done / d.materials.length) * 100)
                        : 0;
                      return (
                        <article
                          key={d.day}
                          className={`td-day ${d.status}`}
                        >
                          <div className="td-day-head">
                            <span className="td-day-num">
                              Hari {d.day}
                            </span>
                            <span className={`td-day-status ${d.status}`}>
                              {DAY_STATUS[d.status]}
                            </span>
                          </div>
                          <div className="td-day-bar">
                            <i style={{ width: `${materialDonePct}%` }} />
                          </div>
                          <div className="td-day-rows">
                            <div className="td-day-row">
                              <span className="td-row-ico">
                                <Icon name="book" size={13} />
                              </span>
                              <span>Materi</span>
                              <strong>
                                {d.materials.length
                                  ? `${done}/${d.materials.length}`
                                  : "—"}
                              </strong>
                            </div>
                            <div className="td-day-row">
                              <span className="td-row-ico">
                                <Icon name="target" size={13} />
                              </span>
                              <span>Quiz</span>
                              <strong>
                                {d.quizzes.length
                                  ? d.quizzes
                                      .map(
                                        (q) =>
                                          `${q.bestScore ?? 0}/${q.total}`,
                                      )
                                      .join(", ")
                                  : "—"}
                              </strong>
                            </div>
                            {d.hasSession && (
                              <div className="td-day-row">
                                <span className="td-row-ico">
                                  <Icon name="practice" size={13} />
                                </span>
                                <span>Kelas</span>
                                {d.attendance ? (
                                  <span className="td-badge ok">Hadir</span>
                                ) : (
                                  <span className="td-badge warn">Belum</span>
                                )}
                              </div>
                            )}
                            {d.voucher && (
                              <div className="td-day-row">
                                <span className="td-row-ico">
                                  <Icon name="trophy" size={13} />
                                </span>
                                <span>Voucher {d.voucher}</span>
                                <VoucherBadge status={d.voucherStatus} />
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>

                {Array.isArray(detail.personalized) &&
                  detail.personalized.length > 0 && (
                    <section className="td-section">
                      <div className="td-section-head">
                        <div>
                          <span className="td-section-title">
                            Kurikulum 4 · Personalized
                          </span>
                          <span className="td-section-sub">
                            {detail.personalized.length} soal ditugaskan untuk
                            murid ini
                          </span>
                        </div>
                        <span className="td-count-chip">
                          {detail.personalized.length} soal
                        </span>
                      </div>
                      <div className="td-personalized-list">
                        {detail.personalized
                          .slice(0, 6)
                          .map((item, index) => (
                            <div
                              key={item.id || index}
                              className="td-pers-item"
                            >
                              <span className="td-pers-num">
                                {index + 1}
                              </span>
                              <span className="td-pers-text">
                                {item.question?.prompt || "Soal"}
                              </span>
                              <em>{item.subject || "soal"}</em>
                            </div>
                          ))}
                        {detail.personalized.length > 6 && (
                          <span className="td-more">
                            +{detail.personalized.length - 6} soal lainnya
                          </span>
                        )}
                      </div>
                    </section>
                  )}

                {detail.student?.id && (
                  <section className="td-section td-feedback">
                    <div className="td-section-head">
                      <div>
                        <span className="td-turtle-eyebrow">
                          TURTLE MOTIVATION &amp; FEEDBACK
                        </span>
                        <span className="td-section-title">
                          Pesan untuk {detail.student.name}
                        </span>
                        <span className="td-section-sub">
                          Tampil di dashboard murid sebagai motivasi dan arah
                          belajar.
                        </span>
                      </div>
                      {detail.feedback?.updatedAt && (
                        <span className="td-meta-pill is-ok">
                          <Icon name="check" size={13} /> Diperbarui{" "}
                          {formatDateTime(detail.feedback.updatedAt)}
                        </span>
                      )}
                    </div>
                    <div className="td-feedback-grid">
                      {FEEDBACK_FIELDS.map(([key, label, placeholder]) => (
                        <label key={key} className="td-field">
                          <span>{label}</span>
                          <textarea
                            rows={2}
                            value={feedbackForm[key] ?? ""}
                            placeholder={placeholder}
                            onChange={(e) =>
                              setFeedbackForm({
                                ...feedbackForm,
                                [key]: e.target.value,
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <div className="td-feedback-actions">
                      <button
                        type="button"
                        className="btn primary small td-save"
                        disabled={feedbackBusy}
                        onClick={() => saveFeedback(detail.student.id)}
                      >
                        {feedbackBusy ? (
                          <>
                            <Spinner size={14} /> Menyimpan…
                          </>
                        ) : (
                          <>
                            <Icon name="check" size={14} /> Simpan feedback
                          </>
                        )}
                      </button>
                      {feedbackMsg && (
                        <span
                          className={`td-feedback-msg ${feedbackMsg.ok ? "is-ok" : "is-error"}`}
                          role="status"
                        >
                          <Icon
                            name={feedbackMsg.ok ? "check" : "close"}
                            size={14}
                          />
                          {feedbackMsg.text}
                        </span>
                      )}
                    </div>
                  </section>
                )}
              </>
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
                  avatarId={s.avatarId || "kura-kura"}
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
  const [students, setStudents] = useState([]);
  const [studentDirectory, setStudentDirectory] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [mForm, setMForm] = useState({
    type: "text",
    title: "",
    section: "reading",
    body: "",
    url: "",
    curriculum: "",
    description: "",
    file: null,
  });
  const [qForm, setQForm] = useState({
    title: "",
    section: "reading",
    timeLimit: "",
    questions: "",
  });
  const [sForm, setSForm] = useState({ cycleId: "", day: 3 });

  const refresh = useCallback(async () => {
    try {
      const [c, m, q, rot, mats, list, assigns, directory] = await Promise.all([
        api("/cycles"),
        api("/materials"),
        api("/quizzes"),
        api("/admin/bank/rotation"),
        api("/bank/materials"),
        api("/teacher/students").catch(() => ({ students: [] })),
        api("/assignments").catch(() => ({ assignments: [] })),
        api("/students").catch(() => ({ students: [] })),
      ]);
      setCycles(c.cycles ?? []);
      setMaterials(m.materials ?? []);
      setQuizzes(q.quizzes ?? []);
      setBankRotation(rot);
      setBankKinds(mats.kinds ?? []);
      setStudents(list.students ?? []);
      setAssignments(assigns.assignments ?? []);
      setStudentDirectory(directory.students ?? []);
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
      if (mForm.file) {
        const form = new FormData();
        form.append("file", mForm.file);
        form.append("title", mForm.title);
        form.append("section", mForm.section);
        form.append("kind", mForm.type === "audio" ? "audio" : "video");
        if (mForm.curriculum) form.append("curriculum", mForm.curriculum);
        if (mForm.description) form.append("description", mForm.description);
        await apiUpload("/media/upload", form);
      } else {
        await api("/materials", {
          method: "POST",
          body: {
            type: mForm.type,
            title: mForm.title,
            section: mForm.section,
            body: mForm.type === "text" ? mForm.body : undefined,
            url: mForm.type !== "text" ? mForm.url : undefined,
            curriculum: mForm.curriculum || undefined,
            description: mForm.description || undefined,
          },
        });
      }
      setMForm({
        ...mForm,
        title: "",
        body: "",
        url: "",
        description: "",
        file: null,
      });
      setMsg("Materi dibuat.");
    });
  const startEditMaterial = (m) => {
    setEditId(m.id);
    setEditForm({
      title: m.title,
      section: m.section,
      type: m.type,
      url: m.url ?? "",
      body: m.body ?? "",
      description: m.description ?? "",
      curriculum: m.curriculum ?? "",
      file: null,
    });
  };
  const saveEditMaterial = (id) =>
    run(async () => {
      if (editForm.type !== "text" && editForm.file) {
        const form = new FormData();
        form.append("file", editForm.file);
        form.append("materialId", id);
        form.append("title", editForm.title);
        form.append("section", editForm.section);
        form.append("kind", editForm.type === "audio" ? "audio" : "video");
        if (editForm.curriculum) form.append("curriculum", editForm.curriculum);
        if (editForm.description)
          form.append("description", editForm.description);
        await apiUpload("/media/upload", form);
      } else {
        await api(`/materials/${id}`, {
          method: "PATCH",
          body: {
            title: editForm.title,
            section: editForm.section,
            type: editForm.type,
            url: editForm.type === "text" ? undefined : editForm.url,
            body: editForm.type === "text" ? editForm.body : undefined,
            description: editForm.description || null,
            curriculum: editForm.curriculum || null,
          },
        });
      }
      setEditId(null);
      setEditForm({});
      setMsg("Materi diperbarui.");
    });
  const deleteMaterial = (id) =>
    run(async () => {
      if (!window.confirm("Hapus materi ini? Tindakan tidak bisa dibatalkan."))
        return;
      await api(`/materials/${id}`, { method: "DELETE", body: {} });
      setMsg("Materi dihapus.");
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
  const createSession = () =>
    run(async () => {
      await api("/class-sessions", {
        method: "POST",
        body: { cycleId: sForm.cycleId, day: Number(sForm.day) },
      });
      setMsg("Sesi kelas dibuat.");
    });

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
    ["kurikulum4", "Kurikulum 4", null],
    ["impor", "Impor", null],
    ["bank-soal", "Bank Soal", bankQuestionTotal],
    ["bank-materi", "Bank Materi", bankMaterialTotal],
    ["assign", "Assign", null],
    ["cycle", "Cycle", cycles.length],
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
              <label>
                Kurikulum
                <select
                  value={mForm.curriculum}
                  onChange={(e) =>
                    setMForm({ ...mForm, curriculum: e.target.value })
                  }
                >
                  <option value="">Umum</option>
                  {CURRICULA.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Deskripsi
              <input
                value={mForm.description}
                onChange={(e) =>
                  setMForm({ ...mForm, description: e.target.value })
                }
                placeholder="Ringkasan materi (opsional)"
              />
            </label>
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
              <>
                <label>
                  URL atau upload file
                  <input
                    value={mForm.url}
                    onChange={(e) => setMForm({ ...mForm, url: e.target.value })}
                    placeholder="https:// (atau pilih file di bawah)"
                  />
                </label>
                <div className="osee-upload-row">
                  <span className="muted-note">
                    Upload {mForm.type === "audio" ? "audio" : "video"} (mp4,
                    webm, mp3, wav, ogg) — diputar di dalam aplikasi, unduh
                    dinonaktifkan.
                  </span>
                  <input
                    type="file"
                    accept={
                      mForm.type === "audio"
                        ? "audio/*,.mp3,.wav,.ogg,.m4a"
                        : "video/*,.mp4,.webm,.mov"
                    }
                    onChange={(e) =>
                      setMForm({
                        ...mForm,
                        file: e.target.files?.[0] ?? null,
                      })
                    }
                  />
                </div>
              </>
            )}
            <button
              className="btn primary small"
              disabled={mForm.type !== "text" && !mForm.url && !mForm.file}
            >
              Simpan materi
            </button>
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
                      <span className="tea-item-meta">
                        {m.type}
                        {m.curriculum ? ` · Kurikulum ${m.curriculum}` : ""}
                        {m.mediaId ? " · upload" : ""}
                      </span>
                    </div>
                    <div className="osee-material-actions">
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() =>
                          editId === m.id
                            ? setEditId(null)
                            : startEditMaterial(m)
                        }
                      >
                        {editId === m.id ? "Batal" : "Edit"}
                      </button>
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() => deleteMaterial(m.id)}
                      >
                        Hapus
                      </button>
                    </div>
                    {editId === m.id && (
                      <div className="osee-material-edit">
                        <label>
                          Judul
                          <input
                            value={editForm.title ?? ""}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                title: e.target.value,
                              })
                            }
                          />
                        </label>
                        <div className="tea-field-row">
                          <label>
                            Mapel
                            <select
                              value={editForm.section ?? "reading"}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  section: e.target.value,
                                })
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
                            Kurikulum
                            <select
                              value={editForm.curriculum ?? ""}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  curriculum: e.target.value,
                                })
                              }
                            >
                              <option value="">Umum</option>
                              {CURRICULA.map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        {editForm.type === "text" ? (
                          <label>
                            Isi
                            <textarea
                              rows={3}
                              value={editForm.body ?? ""}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  body: e.target.value,
                                })
                              }
                            />
                          </label>
                        ) : (
                          <>
                            <label>
                              URL
                              <input
                                value={editForm.url ?? ""}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    url: e.target.value,
                                  })
                                }
                              />
                            </label>
                            <div className="osee-upload-row">
                              <span className="muted-note">
                                Ganti file video/audio (opsional)
                              </span>
                              <input
                                type="file"
                                accept="video/*,audio/*,.mp4,.webm,.mp3,.wav,.ogg,.m4a"
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    file: e.target.files?.[0] ?? null,
                                  })
                                }
                              />
                            </div>
                          </>
                        )}
                        <label>
                          Deskripsi
                          <input
                            value={editForm.description ?? ""}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                description: e.target.value,
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={() => saveEditMaterial(m.id)}
                        >
                          Simpan perubahan
                        </button>
                      </div>
                    )}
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

      {pane === "kurikulum4" && <Kurikulum4Pane students={students} />}

      {pane === "impor" && <BulkImportPane />}

      {pane === "bank-soal" && <BankQuestions rotation={bankRotation} />}

      {pane === "bank-materi" && <BankMaterials kinds={bankKinds} />}

      {pane === "assign" && (
        <AssignPane
          cycles={cycles}
          students={students}
          materials={materials}
          quizzes={quizzes}
          assignments={assignments}
          onChanged={refresh}
        />
      )}

      {pane === "cycle" && (
        <TeacherCyclePane
          cycles={cycles}
          students={students}
          allStudents={
            studentDirectory.length ? studentDirectory : students
          }
          onChanged={refresh}
        />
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
                    Cycle {formatCyclePeriod(c.day1_date, c.endDate)}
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

function Kurikulum4Pane({ students }) {
  const [studentId, setStudentId] = useState("");
  const [items, setItems] = useState([]);
  const [bank, setBank] = useState([]);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [dragQuestionId, setDragQuestionId] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [overDrop, setOverDrop] = useState(false);
  const selected = students.find((st) => st.userId === studentId);
  const addedIds = new Set(items.map((item) => item.questionId));
  const subjectLabel = (key) =>
    SECTIONS.find(([value]) => value === key)?.[1] || key;

  const loadItems = useCallback(async () => {
    if (!selected) {
      setItems([]);
      return;
    }
    try {
      const r = await api(
        `/personalized?userId=${encodeURIComponent(selected.userId)}&cycleId=${encodeURIComponent(selected.cycleId)}`,
      );
      setItems(r.items ?? []);
    } catch (e) {
      setError(e);
    }
  }, [selected]);

  const loadBank = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subject !== "all") params.set("subject", subject);
      if (query.trim()) params.set("q", query.trim());
      params.set("pageSize", "100");
      const r = await api(`/admin/bank/questions?${params.toString()}`);
      setBank(r.questions ?? []);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [subject, query]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    const timer = setTimeout(() => loadBank(), query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadBank, query]);

  const addQuestion = async (questionId) => {
    if (!selected) {
      setError(new Error("Pilih murid terlebih dahulu."));
      return;
    }
    setMsg(null);
    setError(null);
    try {
      await api("/personalized", {
        method: "POST",
        body: {
          cycleId: selected.cycleId,
          userId: selected.userId,
          questionId,
        },
      });
      setMsg("Soal berhasil ditambahkan ke Kurikulum 4 murid.");
      await loadItems();
    } catch (e) {
      setError(e);
    }
  };

  const removeItem = async (id) => {
    setMsg(null);
    setError(null);
    try {
      await api(`/personalized/${id}`, { method: "DELETE", body: {} });
      await loadItems();
    } catch (e) {
      setError(e);
    }
  };

  const persistOrder = async (next) => {
    if (!selected) return;
    setItems(next);
    try {
      await api("/personalized/reorder", {
        method: "PATCH",
        body: {
          userId: selected.userId,
          cycleId: selected.cycleId,
          ids: next.map((item) => item.id),
        },
      });
    } catch (e) {
      setError(e);
      await loadItems();
    }
  };

  const moveItem = async (from, to) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await persistOrder(next);
  };

  const handleDropQuestion = async (event) => {
    event.preventDefault();
    setOverDrop(false);
    if (
      Array.from(event.dataTransfer.types || []).includes(
        "application/x-drop-item",
      )
    ) {
      setDragIndex(null);
      return;
    }
    const questionId =
      event.dataTransfer.getData("text/plain") || dragQuestionId;
    if (questionId) await addQuestion(questionId);
  };

  const handleDropReorder = async (event, targetIndex) => {
    event.preventDefault();
    event.stopPropagation();
    setOverDrop(false);
    if (dragIndex === null || dragIndex === targetIndex) return;
    const next = [...items];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    setDragIndex(null);
    await persistOrder(next);
  };

  return (
    <section className="c4-shell">
      <header className="c4-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="target" size={13} /> KURIKULUM 4 · PERSONALIZED
          </span>
          <h2>Susun materi yang tepat untuk setiap murid</h2>
          <p>
            Pilih murid, lalu tarik soal dari Bank Soal ke panel Kurikulum 4.
            Urutan soal bisa diatur ulang dan langsung tampil di dashboard
            murid.
          </p>
        </div>
        <div className="c4-stats" aria-label="Ringkasan Kurikulum 4">
          <div className="c4-stat">
            <span>Soal tersimpan</span>
            <strong>{selected ? items.length : "—"}</strong>
            <small>{selected ? selected.name : "pilih murid"}</small>
          </div>
          <div className="c4-stat">
            <span>Bank Soal</span>
            <strong>{loading ? "…" : bank.length}</strong>
            <small>ditampilkan</small>
          </div>
        </div>
      </header>

      {msg && (
        <div className="c4-notice is-ok" role="status">
          <Icon name="check" size={15} /> {msg}
        </div>
      )}
      {error && (
        <div className="c4-notice is-error" role="alert">
          <Icon name="close" size={15} /> {error.message}
        </div>
      )}

      <div className="c4-picker-card">
        <div className="c4-picker-avatar" aria-hidden="true">
          <CharacterAvatar
            avatarId={selected?.avatarId || "kura-kura"}
            size={44}
            label={
              selected ? `Avatar ${selected.name}` : "Avatar murid default"
            }
          />
        </div>
        <div className="c4-picker-field">
          <label htmlFor="c4-student-select">Murid binaan</label>
          <select
            id="c4-student-select"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">Pilih murid…</option>
            {students.map((st) => (
              <option key={st.userId} value={st.userId}>
                {st.name} · {st.email}
              </option>
            ))}
          </select>
        </div>
        {selected && (
          <div className="c4-picker-meta">
            <span className="c4-meta-pill">
              <Icon name="user" size={12} /> {selected.name}
            </span>
            <span className="c4-meta-pill is-muted">
              Cycle {String(selected.cycleId || "").slice(0, 8) || "—"}
            </span>
          </div>
        )}
      </div>

      <div className="c4-workspace">
        <section className="c4-panel c4-bank-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Bank Soal</span>
              <span className="c4-panel-sub">
                Tarik soal atau tekan Tambah untuk memilih
              </span>
            </div>
            <span className="c4-count-chip">{bank.length} soal</span>
          </header>

          <div className="c4-search">
            <Icon name="search" size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari pertanyaan, topik, atau kata kunci…"
              aria-label="Cari bank soal"
            />
            {query && (
              <button
                type="button"
                className="c4-search-clear"
                aria-label="Hapus pencarian"
                onClick={() => setQuery("")}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          <div className="c4-pills" role="group" aria-label="Filter mapel">
            <button
              type="button"
              className={subject === "all" ? "active" : ""}
              onClick={() => setSubject("all")}
            >
              Semua
            </button>
            {SECTIONS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={subject === value ? "active" : ""}
                onClick={() => setSubject(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="c4-bank-scroll">
            {loading && (
              <div className="c4-state">
                <Spinner label="Memuat bank soal…" />
              </div>
            )}
            {!loading && bank.length === 0 && (
              <div className="c4-state">
                <span className="c4-empty-icon">
                  <Icon name="search" size={20} />
                </span>
                <strong>Soal tidak ditemukan</strong>
                <p>Coba ubah kata kunci atau filter mapel.</p>
              </div>
            )}
            {!loading &&
              bank.map((q) => {
                const added = addedIds.has(q.id);
                const optionCount = Array.isArray(q.payload?.options)
                  ? q.payload.options.length
                  : 0;
                return (
                  <article
                    key={q.id}
                    className={`c4-bank-card ${added ? "is-added" : ""}`}
                    draggable={!added}
                    onDragStart={(e) => {
                      if (added) return;
                      setDragQuestionId(q.id);
                      e.dataTransfer.setData("text/plain", q.id);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onDragEnd={() => setDragQuestionId(null)}
                  >
                    <div className="c4-bank-head">
                      <span className={`c4-subject-tag ${q.subject}`}>
                        {subjectLabel(q.subject)}
                      </span>
                      <span className="c4-qid">#{q.id.slice(0, 8)}</span>
                    </div>
                    <p className="c4-bank-prompt">
                      {q.payload?.prompt || "(tanpa pertanyaan)"}
                    </p>
                    <div className="c4-bank-foot">
                      <span className="c4-bank-meta">
                        {optionCount > 0
                          ? `${optionCount} pilihan jawaban`
                          : "Soal"}
                      </span>
                      {added ? (
                        <span className="c4-added-chip">
                          <Icon name="check" size={13} /> Tersimpan
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="c4-add-btn"
                          onClick={() => addQuestion(q.id)}
                        >
                          <Icon name="plus" size={14} /> Tambah
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
          </div>
        </section>

        <section className="c4-panel c4-target-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Susunan Kurikulum 4</span>
              <span className="c4-panel-sub">
                {selected
                  ? `${selected.name} · ${items.length} soal tersusun`
                  : "Belum ada murid dipilih"}
              </span>
            </div>
            {selected && (
              <span className="c4-count-chip">{items.length} soal</span>
            )}
          </header>

          {!selected ? (
            <div className="c4-empty">
              <span className="c4-empty-icon">
                <Icon name="user" size={22} />
              </span>
              <strong>Pilih murid dulu</strong>
              <p>
                Setelah murid dipilih, susun soal personal untuknya di sini.
              </p>
            </div>
          ) : (
            <div
              className={`c4-dropzone ${overDrop ? "is-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOverDrop(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setOverDrop(false);
              }}
              onDrop={handleDropQuestion}
            >
              {items.length === 0 ? (
                <div className="c4-empty">
                  <span className="c4-empty-icon">
                    <Icon name="plus" size={22} />
                  </span>
                  <strong>Kurikulum 4 masih kosong</strong>
                  <p>
                    Tarik soal dari Bank Soal ke area ini, atau tekan tombol
                    Tambah pada soal.
                  </p>
                </div>
              ) : (
                items.map((item, index) => (
                  <article
                    key={item.id}
                    className="c4-item"
                    draggable
                    onDragStart={(e) => {
                      setDragIndex(index);
                      setDragQuestionId(null);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(
                        "application/x-drop-item",
                        item.id,
                      );
                      e.dataTransfer.setData("text/plain", item.id);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropReorder(e, index)}
                  >
                    <span className="c4-item-grip" aria-hidden="true">
                      <Icon name="grip" size={16} />
                    </span>
                    <span className="c4-item-num">{index + 1}</span>
                    <div className="c4-item-body">
                      <div className="c4-item-top">
                        <span
                          className={`c4-subject-tag ${item.subject}`}
                        >
                          {subjectLabel(item.subject)}
                        </span>
                        <span className="c4-qid">
                          #{String(item.questionId || "").slice(0, 8)}
                        </span>
                      </div>
                      <p className="c4-item-prompt">
                        {item.question?.prompt || "Soal"}
                      </p>
                    </div>
                    <div className="c4-item-actions">
                      <button
                        type="button"
                        aria-label="Naikkan urutan"
                        title="Naikkan"
                        disabled={index === 0}
                        onClick={() => moveItem(index, index - 1)}
                      >
                        <Icon name="up" size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Turunkan urutan"
                        title="Turunkan"
                        disabled={index === items.length - 1}
                        onClick={() => moveItem(index, index + 1)}
                      >
                        <Icon name="down" size={14} />
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        aria-label="Hapus soal"
                        title="Hapus"
                        onClick={() => removeItem(item.id)}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </article>
                ))
              )}
              {items.length > 0 && (
                <div className="c4-drop-more">
                  <Icon name="plus" size={14} /> Tarik soal lain ke area ini
                  untuk menambah
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function AssignPane({
  cycles,
  students,
  materials,
  quizzes,
  assignments,
  onChanged,
}) {
  const [form, setForm] = useState({
    cycleId: "",
    day: 2,
    kind: "material",
    refId: "",
    userId: "",
    curriculum: "",
    contentQuery: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [listCycle, setListCycle] = useState("all");

  const selectedCycle = cycles.find((c) => c.id === form.cycleId);
  const cycleStudents = students.filter(
    (st) => !form.cycleId || st.cycleId === form.cycleId,
  );
  const contentOptions = (form.kind === "material" ? materials : quizzes).filter(
    (item) =>
      !form.contentQuery.trim() ||
      String(item.title || "")
        .toLowerCase()
        .includes(form.contentQuery.trim().toLowerCase()),
  );
  const visibleAssignments = assignments.filter(
    (item) => listCycle === "all" || item.cycle_id === listCycle,
  );

  const cycleLabel = (cycleId) => {
    const cycle = cycles.find((c) => c.id === cycleId);
    if (!cycle) return "Cycle";
    return cycleDisplayName(cycle);
  };
  const contentTitle = (assignment) => {
    const pool = assignment.kind === "material" ? materials : quizzes;
    const found = pool.find((item) => item.id === assignment.ref_id);
    return (
      found?.title || `${assignment.kind === "material" ? "Materi" : "Quiz"} #${String(assignment.ref_id || "").slice(0, 8)}`
    );
  };
  const studentName = (userId) =>
    students.find((st) => st.userId === userId)?.name || "Murid tertentu";

  const submit = async (event) => {
    event.preventDefault();
    if (!form.cycleId || !form.refId || busy) return;
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      await api("/assignments", {
        method: "POST",
        body: {
          cycleId: form.cycleId,
          day: Number(form.day),
          kind: form.kind,
          refId: form.refId,
          userId: form.userId || undefined,
          curriculum: form.curriculum || undefined,
        },
      });
      setMsg("Assignment berhasil disimpan dan siap tampil di dashboard murid.");
      setForm((prev) => ({ ...prev, refId: "", contentQuery: "" }));
      await onChanged?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const removeAssignment = async (id) => {
    if (!window.confirm("Hapus assignment ini dari cycle?")) return;
    setDeletingId(id);
    setMsg(null);
    setError(null);
    try {
      await api(`/assignments/${id}`, { method: "DELETE", body: {} });
      setMsg("Assignment dihapus.");
      await onChanged?.();
    } catch (e) {
      setError(e);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="asg-shell">
      <header className="asg-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="target" size={13} /> ASSIGN KURIKULUM
          </span>
          <h2>Atur materi &amp; quiz untuk setiap cycle</h2>
          <p>
            Pilih cycle, hari, kurikulum, lalu tentukan konten yang akan
            diterima murid. Assignment langsung tersimpan dan tampil di
            dashboard murid.
          </p>
        </div>
        <div className="asg-stats" aria-label="Ringkasan assignment">
          <div className="asg-stat">
            <span>Cycle</span>
            <strong>{cycles.length}</strong>
            <small>tersedia</small>
          </div>
          <div className="asg-stat">
            <span>Assignment</span>
            <strong>{assignments.length}</strong>
            <small>tersimpan</small>
          </div>
        </div>
      </header>

      {msg && (
        <div className="c4-notice is-ok" role="status">
          <Icon name="check" size={15} /> {msg}
        </div>
      )}
      {error && (
        <div className="c4-notice is-error" role="alert">
          <Icon name="close" size={15} /> {error.message}
        </div>
      )}

      <div className="asg-layout">
        <form className="c4-panel asg-form" onSubmit={submit}>
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Assignment baru</span>
              <span className="c4-panel-sub">
                Lengkapi 3 langkah berikut
              </span>
            </div>
            <span className="c4-count-chip">Hari {form.day}</span>
          </header>

          <div className="asg-section">
            <span className="asg-step">1 · Tujuan</span>
            <label>
              Cycle
              <select
                value={form.cycleId}
                onChange={(e) =>
                  setForm({ ...form, cycleId: e.target.value, userId: "" })
                }
                required
              >
                <option value="">Pilih cycle…</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {cycleDisplayName(c)}
                  </option>
                ))}
              </select>
            </label>
            {selectedCycle && (
              <div className="asg-cycle-summary">
                <span className="asg-meta-pill">
                  <Icon name="book" size={12} />{" "}
                  {formatCyclePeriod(selectedCycle.day1_date, selectedCycle.endDate)}
                </span>
                <span className="asg-meta-pill is-muted">
                  {selectedCycle.students ?? cycleStudents.length} murid
                </span>
              </div>
            )}
            <label>
              Murid (opsional)
              <select
                value={form.userId}
                onChange={(e) =>
                  setForm({ ...form, userId: e.target.value })
                }
              >
                <option value="">Semua murid di cycle</option>
                {cycleStudents.map((st) => (
                  <option key={st.userId} value={st.userId}>
                    {st.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="asg-section">
            <span className="asg-step">2 · Posisi belajar</span>
            <div className="asg-day-block">
              <span className="asg-field-label">Hari ke-</span>
              <div
                className="asg-day-grid"
                role="group"
                aria-label="Pilih hari assignment"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={Number(form.day) === day ? "active" : ""}
                    aria-pressed={Number(form.day) === day}
                    onClick={() => setForm({ ...form, day })}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <div className="tea-field-row">
              <label>
                Jenis konten
                <select
                  value={form.kind}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kind: e.target.value,
                      refId: "",
                      contentQuery: "",
                    })
                  }
                >
                  <option value="material">Materi</option>
                  <option value="quiz">Quiz</option>
                </select>
              </label>
              <label>
                Kurikulum
                <select
                  value={form.curriculum}
                  onChange={(e) =>
                    setForm({ ...form, curriculum: e.target.value })
                  }
                >
                  <option value="">Semua / Umum</option>
                  {CURRICULA.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="asg-section">
            <span className="asg-step">3 · Konten</span>
            <div className="asg-content-search">
              <Icon name="search" size={16} />
              <input
                value={form.contentQuery}
                onChange={(e) =>
                  setForm({ ...form, contentQuery: e.target.value })
                }
                placeholder={`Cari ${form.kind === "material" ? "materi" : "quiz"}…`}
                aria-label="Cari konten"
              />
              {form.contentQuery && (
                <button
                  type="button"
                  aria-label="Hapus pencarian konten"
                  onClick={() => setForm({ ...form, contentQuery: "" })}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
            <label>
              Pilih {form.kind === "material" ? "materi" : "quiz"}
              <select
                value={form.refId}
                onChange={(e) =>
                  setForm({ ...form, refId: e.target.value })
                }
                required
              >
                <option value="">
                  {contentOptions.length
                    ? `Pilih ${form.kind === "material" ? "materi" : "quiz"}…`
                    : "Tidak ada konten yang cocok"}
                </option>
                {contentOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <span className="asg-hint">
              {contentOptions.length} konten tersedia
              {form.contentQuery
                ? ` untuk “${form.contentQuery}”`
                : form.kind === "material"
                  ? " · materi"
                  : " · quiz"}
            </span>
          </div>

          <div className="asg-submit-row">
            <button
              type="submit"
              className="btn primary asg-submit"
              disabled={busy || !form.cycleId || !form.refId}
            >
              {busy ? (
                <>
                  <Spinner size={15} /> Menyimpan…
                </>
              ) : (
                <>
                  <Icon name="check" size={15} /> Assign sekarang
                </>
              )}
            </button>
            <span className="asg-hint">
              {form.cycleId && form.refId
                ? `Akan di-assign ke ${cycleLabel(form.cycleId)} · Hari ${form.day}${form.curriculum ? ` · Kurikulum ${form.curriculum}` : ""}`
                : "Pilih cycle dan konten untuk mengaktifkan tombol."}
            </span>
          </div>
        </form>

        <section className="c4-panel asg-list-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Assignment tersimpan</span>
              <span className="c4-panel-sub">
                {visibleAssignments.length} assignment
                {listCycle !== "all" ? ` · ${cycleLabel(listCycle)}` : ""}
              </span>
            </div>
            <select
              className="asg-filter"
              value={listCycle}
              onChange={(e) => setListCycle(e.target.value)}
              aria-label="Filter cycle assignment"
            >
              <option value="all">Semua cycle</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {cycleDisplayName(c)}
                </option>
              ))}
            </select>
          </header>

          {visibleAssignments.length === 0 ? (
            <div className="asg-empty">
              <span className="c4-empty-icon">
                <Icon name="target" size={22} />
              </span>
              <strong>Belum ada assignment</strong>
              <p>
                Assignment yang kamu buat akan muncul di sini dan langsung
                tampil di dashboard murid.
              </p>
            </div>
          ) : (
            <div className="asg-list">
              {visibleAssignments.slice(0, 40).map((a) => (
                <article key={a.id} className="asg-card">
                  <span className="asg-day-badge">
                    <small>Hari</small>
                    <strong>{a.day}</strong>
                  </span>
                  <div className="asg-card-main">
                    <div className="asg-card-top">
                      <span className={`asg-kind ${a.kind}`}>
                        {a.kind === "material" ? "Materi" : "Quiz"}
                      </span>
                      {a.curriculum && (
                        <span className="asg-cur-chip">
                          Kurikulum {a.curriculum}
                        </span>
                      )}
                      <span className="asg-scope">
                        {a.user_id
                          ? `Untuk ${studentName(a.user_id)}`
                          : "Semua murid cycle"}
                      </span>
                    </div>
                    <strong className="asg-card-title">
                      {contentTitle(a)}
                    </strong>
                    <span className="asg-card-sub">
                      {cycleLabel(a.cycle_id)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="asg-del"
                    aria-label="Hapus assignment"
                    title="Hapus assignment"
                    disabled={deletingId === a.id}
                    onClick={() => removeAssignment(a.id)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function BulkImportPane() {
  const [mode, setMode] = useState("upload");
  const [file, setFile] = useState(null);
  const [csvText, setCsvText] = useState("");
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes)) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const pickFile = (next) => {
    if (!next) return;
    setFile(next);
    setMode("upload");
    setError(null);
    setReport(null);
  };

  const downloadTemplate = () => {
    const template = [
      "title,type,section,curriculum,body,url,description",
      '"Contoh Materi Teks",text,reading,2,"Isi materi ringkas di sini",,"Deskripsi singkat materi"',
      '"Contoh Video",video,listening,1,,https://www.youtube.com/watch?v=abc123,"Video pembelajaran"',
    ].join("\n");
    const blob = new Blob([template], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "template-import-materi-osee.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const fillExample = () => {
    setMode("paste");
    setCsvText(
      [
        "title,type,section,curriculum,body,url,description",
        '"Contoh Materi Teks",text,reading,2,"Isi materi ringkas di sini",,"Deskripsi singkat materi"',
        '"Contoh Video",video,listening,1,,https://www.youtube.com/watch?v=abc123,"Video pembelajaran"',
      ].join("\n"),
    );
    setError(null);
    setReport(null);
  };

  const clearForm = () => {
    setFile(null);
    setCsvText("");
    setReport(null);
    setError(null);
    setDragOver(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const canSubmit = !busy && (mode === "upload" ? Boolean(file) : Boolean(csvText.trim()));

  const submit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      let result;
      if (mode === "upload" && file) {
        const form = new FormData();
        form.append("file", file);
        result = await apiUpload("/materials/bulk", form);
      } else {
        result = await api("/materials/bulk", {
          method: "POST",
          body: { csv: csvText, filename: "import.csv" },
        });
      }
      setReport(result);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const lineCount = csvText.trim()
    ? csvText.trim().split(/\r?\n/).length
    : 0;

  return (
    <section className="imp-shell">
      <header className="imp-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="layers" size={13} /> IMPOR MASSAL
          </span>
          <h2>Import materi massal (CSV / Excel)</h2>
          <p>
            Tambahkan banyak materi sekaligus dari file CSV atau XLSX. Sistem
            memvalidasi setiap baris, mendeteksi duplikat judul + tipe + mapel,
            lalu menampilkan laporan lengkap.
          </p>
        </div>
        <div className="imp-hero-badges">
          <span className="imp-badge-pill">
            <Icon name="check" size={12} /> CSV
          </span>
          <span className="imp-badge-pill">
            <Icon name="check" size={12} /> XLSX multi-sheet
          </span>
          <span className="imp-badge-pill">
            <Icon name="check" size={12} /> Anti-duplikat
          </span>
        </div>
      </header>

      {error && (
        <div className="c4-notice is-error" role="alert">
          <Icon name="close" size={15} /> {error.message}
        </div>
      )}

      <div className="imp-layout">
        <form className="c4-panel imp-main" onSubmit={submit}>
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Sumber data</span>
              <span className="c4-panel-sub">
                Pilih salah satu metode impor
              </span>
            </div>
            <div className="imp-mode" role="tablist" aria-label="Mode impor">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "upload"}
                className={mode === "upload" ? "active" : ""}
                onClick={() => setMode("upload")}
              >
                Upload file
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "paste"}
                className={mode === "paste" ? "active" : ""}
                onClick={() => setMode("paste")}
              >
                Tempel CSV
              </button>
            </div>
          </header>

          {mode === "upload" ? (
            <div
              className={`imp-drop ${dragOver ? "is-over" : ""} ${file ? "has-file" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const dropped = e.dataTransfer?.files?.[0];
                if (dropped) pickFile(dropped);
              }}
            >
              <input
                ref={fileInputRef}
                id="imp-file-input"
                className="imp-file-input"
                type="file"
                accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="imp-file-card">
                  <span className="imp-file-icon">
                    <Icon name="book" size={22} />
                  </span>
                  <div className="imp-file-meta">
                    <strong>{file.name}</strong>
                    <span>
                      {formatBytes(file.size)} ·{" "}
                      {file.name.toLowerCase().endsWith(".xlsx")
                        ? "Excel workbook"
                        : "CSV / teks"}
                    </span>
                  </div>
                  <div className="imp-file-actions">
                    <label
                      htmlFor="imp-file-input"
                      className="btn secondary small"
                    >
                      Ganti file
                    </label>
                    <button
                      type="button"
                      className="imp-icon-btn is-danger"
                      aria-label="Hapus file"
                      onClick={() => {
                        setFile(null);
                        if (fileInputRef.current)
                          fileInputRef.current.value = "";
                      }}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              ) : (
                <label htmlFor="imp-file-input" className="imp-drop-label">
                  <span className="c4-empty-icon">
                    <Icon name="layers" size={22} />
                  </span>
                  <strong>Tarik &amp; lepas file di sini</strong>
                  <span>atau klik untuk memilih file dari perangkat</span>
                  <small>CSV, TXT, atau XLSX · maksimal 8 MB</small>
                </label>
              )}
            </div>
          ) : (
            <div className="imp-paste">
              <textarea
                className="imp-textarea"
                rows={10}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setReport(null);
                  setError(null);
                }}
                placeholder={"title,type,section,curriculum,body,url,description\nContoh Materi,text,reading,2,Isi materi,,Ringkasan"}
                aria-label="Tempel data CSV"
                spellCheck={false}
              />
              <div className="imp-paste-foot">
                <span className="imp-paste-count">
                  {lineCount} baris · {csvText.length} karakter
                </span>
                <div className="imp-paste-actions">
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={fillExample}
                  >
                    Isi contoh
                  </button>
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => setCsvText("")}
                    disabled={!csvText}
                  >
                    Bersihkan
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="imp-actions">
            <button
              type="submit"
              className="btn primary imp-submit"
              disabled={!canSubmit}
            >
              {busy ? (
                <>
                  <Spinner size={15} /> Mengimpor…
                </>
              ) : (
                <>
                  <Icon name="check" size={15} /> Impor materi
                </>
              )}
            </button>
            <button
              type="button"
              className="btn secondary small"
              onClick={clearForm}
              disabled={busy || (!file && !csvText && !report)}
            >
              Reset
            </button>
            <span className="imp-submit-hint">
              {mode === "upload"
                ? file
                  ? `Siap diimpor: ${file.name}`
                  : "Pilih file terlebih dahulu"
                : csvText.trim()
                  ? `${lineCount} baris siap divalidasi`
                  : "Tempel data CSV terlebih dahulu"}
            </span>
          </div>
        </form>

        <aside className="c4-panel imp-guide">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Panduan format</span>
              <span className="c4-panel-sub">
                Kolom header di baris pertama
              </span>
            </div>
            <button
              type="button"
              className="btn secondary small"
              onClick={downloadTemplate}
            >
              Unduh template
            </button>
          </header>
          <div className="imp-fields">
            {[
              ["title", "Wajib", "Judul materi (2–120 karakter)"],
              ["type", "Wajib", "text · video · audio"],
              ["section", "Wajib", "listening · structure · written · reading"],
              ["curriculum", "Opsional", "1–4 (kosongkan untuk materi umum)"],
              ["body", "Teks", "Isi materi untuk tipe text"],
              ["url", "Video/Audio", "URL http(s) atau link embed"],
              ["description", "Opsional", "Ringkasan maksimal 2000 karakter"],
            ].map(([field, badge, hint]) => (
              <div key={field} className="imp-field">
                <div className="imp-field-top">
                  <code>{field}</code>
                  <span
                    className={`imp-field-badge ${
                      badge === "Wajib"
                        ? "is-required"
                        : badge === "Opsional"
                          ? "is-optional"
                          : "is-cond"
                    }`}
                  >
                    {badge}
                  </span>
                </div>
                <span>{hint}</span>
              </div>
            ))}
          </div>
          <div className="imp-tips">
            <strong>Catatan penting</strong>
            <ul>
              <li>Duplikat dicek berdasarkan kombinasi judul + tipe + mapel.</li>
              <li>CSV mendukung pemisah koma, titik koma, atau tab.</li>
              <li>XLSX membaca semua worksheet berurutan.</li>
              <li>Baris gagal tidak menghentikan baris lain.</li>
            </ul>
          </div>
        </aside>
      </div>

      {report && (
        <section className="c4-panel imp-report" role="status">
          <header className="c4-panel-head imp-report-head">
            <div>
              <span className="c4-panel-title">Laporan impor</span>
              <span className="c4-panel-sub">
                {report.total} baris diproses
              </span>
            </div>
            <div className="imp-report-stats">
              <div className="imp-stat is-ok">
                <strong>{report.created}</strong>
                <span>Berhasil</span>
              </div>
              <div className="imp-stat is-warn">
                <strong>{report.skipped}</strong>
                <span>Duplikat</span>
              </div>
              <div className="imp-stat is-bad">
                <strong>{report.failed}</strong>
                <span>Gagal</span>
              </div>
              <div className="imp-stat">
                <strong>{report.total}</strong>
                <span>Total</span>
              </div>
            </div>
          </header>
          <div className="imp-report-list">
            {(report.report ?? []).map((row, index) => (
              <div
                key={`${row.line}-${index}`}
                className={`imp-row is-${row.status}`}
              >
                <span className="imp-row-line">Baris {row.line}</span>
                <span className="imp-row-title">{row.title}</span>
                <span className={`imp-row-badge is-${row.status}`}>
                  {row.status === "created"
                    ? "Berhasil"
                    : row.status === "duplicate"
                      ? "Duplikat"
                      : "Gagal"}
                </span>
                <span className="imp-row-msg">{row.message}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function TeacherCyclePane({ cycles, students, allStudents, onChanged }) {
  const [list, setList] = useState(cycles ?? []);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [activeCycleId, setActiveCycleId] = useState("");
  const [cycleStudents, setCycleStudents] = useState([]);
  const [enrollUserId, setEnrollUserId] = useState("");
  const membersRef = useRef(null);
  const pendingScrollRef = useRef(false);
  const directory =
    Array.isArray(allStudents) && allStudents.length
      ? allStudents
      : students;

  const reload = useCallback(async () => {
    try {
      const r = await api("/cycles");
      setList(r.cycles ?? []);
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, cycles]);

  const loadCycleStudents = useCallback(async (cycleId) => {
    if (!cycleId) {
      setCycleStudents([]);
      return;
    }
    try {
      const r = await api(`/cycles/${cycleId}/students`);
      setCycleStudents(r.students ?? []);
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    if (!pendingScrollRef.current || !activeCycleId) return;
    pendingScrollRef.current = false;
    const timer = setTimeout(() => {
      membersRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [activeCycleId, cycleStudents.length]);

  const openCycle = async (cycleId) => {
    pendingScrollRef.current = true;
    setActiveCycleId(cycleId);
    setEnrollUserId("");
    await loadCycleStudents(cycleId);
  };

  const createCycle = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      const r = await api("/cycles", {
        method: "POST",
        body: {
          name: name || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          studentIds: selectedIds,
        },
      });
      setMsg(`Cycle dibuat. ${r.enrolledCount ?? 0} murid terdaftar.`);
      setName("");
      setStartDate("");
      setEndDate("");
      setSelectedIds([]);
      setStudentQuery("");
      await reload();
      await onChanged?.();
      if (r.cycle?.id) {
        setActiveCycleId(r.cycle.id);
        await loadCycleStudents(r.cycle.id);
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const enroll = async () => {
    if (!activeCycleId || !enrollUserId || enrolling) return;
    const target = directory.find((st) => st.userId === enrollUserId);
    const isTransfer = Boolean(
      target?.cycleId && cycleFinished(target.cycleId),
    );
    if (isTransfer) {
      const oldCycle = findCycleById(target.cycleId);
      const oldName = oldCycle
        ? cycleDisplayName(oldCycle)
        : "cycle lama";
      if (
        !window.confirm(
          `${target.name || "Murid"} masih tercatat di ${oldName} yang sudah selesai. Pindahkan ke cycle ini?`,
        )
      )
        return;
    }
    setEnrolling(true);
    setMsg(null);
    setError(null);
    try {
      await api(`/cycles/${activeCycleId}/enroll`, {
        method: "POST",
        body: { userId: enrollUserId },
      });
      setEnrollUserId("");
      setMsg(
        isTransfer
          ? "Murid berhasil dipindahkan dari cycle lama ke cycle ini."
          : "Murid berhasil didaftarkan ke cycle.",
      );
      await loadCycleStudents(activeCycleId);
      await reload();
      await onChanged?.();
    } catch (e) {
      setError(e);
    } finally {
      setEnrolling(false);
    }
  };

  const filteredDirectory = directory.filter((st) => {
    const term = studentQuery.trim().toLowerCase();
    if (!term) return true;
    return `${st.name || ""} ${st.email || ""}`.toLowerCase().includes(term);
  });
  const totalStudents = list.reduce(
    (sum, cycle) => sum + Number(cycle.students ?? 0),
    0,
  );
  const activeCycle = list.find((cycle) => cycle.id === activeCycleId);
  const findCycleById = (id) =>
    list.find((cycle) => cycle.id === id) ||
    cycles.find((cycle) => cycle.id === id);
  const cycleFinished = (cycleId) => {
    const cycle = findCycleById(cycleId);
    if (!cycle) return false;
    if (cycle.effectiveStatus === "closed") return true;
    if (cycle.effectiveStatus === "expired") return true;
    if (cycle.effectiveStatus === "active") return false;
    if (cycle.effectiveStatus === "upcoming") return false;
    if (cycle.status === "closed") return true;
    const end =
      cycle.endDate ||
      cycle.end_date ||
      (cycle.day1_date
        ? new Date(
            Date.parse(`${cycle.day1_date}T00:00:00.000Z`) + 6 * 86400000,
          )
            .toISOString()
            .slice(0, 10)
        : null);
    if (!end) return false;
    const todayWib = new Date(Date.now() + 7 * 3600000)
      .toISOString()
      .slice(0, 10);
    return todayWib > end;
  };
  const isEnrolledElsewhere = (student) =>
    Boolean(student.cycleId) && !cycleFinished(student.cycleId);
  const toggleStudent = (userId) => {
    const student = directory.find((st) => st.userId === userId);
    if (!student || isEnrolledElsewhere(student)) return;
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };
  const selectableVisible = filteredDirectory.filter(
    (st) => !isEnrolledElsewhere(st),
  );
  const selectVisible = () =>
    setSelectedIds((prev) => [
      ...new Set([...prev, ...selectableVisible.map((st) => st.userId)]),
    ]);
  const availableForEnroll = directory.filter(
    (st) =>
      !cycleStudents.some((m) => m.userId === st.userId) &&
      !isEnrolledElsewhere(st),
  );
  const activeCycleFinished = activeCycleId
    ? cycleFinished(activeCycleId)
    : false;

  const closeCycle = async (cycleId) => {
    if (
      !window.confirm(
        "Tutup cycle ini? Murid tidak bisa didaftarkan baru ke cycle ini.",
      )
    )
      return;
    setMsg(null);
    setError(null);
    try {
      await api(`/cycles/${cycleId}`, {
        method: "PATCH",
        body: { status: "closed" },
      });
      setMsg("Cycle berhasil ditandai selesai.");
      await reload();
      await onChanged?.();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <section className="cyc-shell">
      <header className="cyc-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="refresh" size={13} /> MANAJEMEN CYCLE
          </span>
          <h2>Kelola cycle belajar murid</h2>
          <p>
            Buat cycle baru dengan nama dan periode, pilih murid yang mengikuti,
            lalu kelola anggota cycle dengan mudah. Cycle langsung bisa dipakai
            untuk Assign materi, quiz, dan kelas live.
          </p>
        </div>
        <div className="cyc-stats" aria-label="Ringkasan cycle">
          <div className="cyc-stat">
            <span>Total cycle</span>
            <strong>{list.length}</strong>
            <small>tersimpan</small>
          </div>
          <div className="cyc-stat">
            <span>Murid terdaftar</span>
            <strong>{totalStudents}</strong>
            <small>di semua cycle</small>
          </div>
        </div>
      </header>

      {msg && (
        <div className="c4-notice is-ok" role="status">
          <Icon name="check" size={15} /> {msg}
        </div>
      )}
      {error && (
        <div className="c4-notice is-error" role="alert">
          <Icon name="close" size={15} /> {error.message}
        </div>
      )}

      <div className="cyc-layout">
        <form className="c4-panel cyc-form" onSubmit={createCycle}>
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Buat cycle baru</span>
              <span className="c4-panel-sub">
                Nama, periode, dan murid peserta
              </span>
            </div>
            <span className="c4-count-chip">
              {selectedIds.length} murid dipilih
            </span>
          </header>

          <div className="cyc-section">
            <label>
              Nama cycle
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Misal: Cycle Desember Batch 1"
              />
            </label>
            <div className="tea-field-row">
              <label>
                Tanggal mulai
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label>
                Tanggal selesai
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </label>
            </div>
            <span className="cyc-hint">
              Kosongkan tanggal mulai untuk memakai Senin berikutnya secara
              otomatis.
            </span>
          </div>

          <div className="cyc-section">
            <div className="cyc-section-head">
              <span className="cyc-step">Pilih murid peserta</span>
              <div className="cyc-bulk">
                <button
                  type="button"
                  className="cyc-link"
                  onClick={selectVisible}
                  disabled={selectableVisible.length === 0}
                >
                  Pilih semua
                </button>
                <button
                  type="button"
                  className="cyc-link is-muted"
                  onClick={() => setSelectedIds([])}
                  disabled={selectedIds.length === 0}
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="cyc-search">
              <Icon name="search" size={16} />
              <input
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Cari nama atau email murid…"
                aria-label="Cari murid"
              />
              {studentQuery && (
                <button
                  type="button"
                  aria-label="Hapus pencarian murid"
                  onClick={() => setStudentQuery("")}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>

            {directory.length === 0 ? (
              <p className="cyc-hint">Belum ada akun murid.</p>
            ) : filteredDirectory.length === 0 ? (
              <p className="cyc-hint">
                Tidak ada murid yang cocok dengan “{studentQuery}”.
              </p>
            ) : (
              <>
                <div className="cyc-student-list">
                  {filteredDirectory.map((st) => {
                    const activeElsewhere = isEnrolledElsewhere(st);
                    const transferFrom =
                      Boolean(st.cycleId) && cycleFinished(st.cycleId);
                    const checked =
                      !activeElsewhere && selectedIds.includes(st.userId);
                    return (
                      <label
                        key={st.userId}
                        className={`cyc-student${checked ? " is-selected" : ""}${activeElsewhere ? " is-disabled" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={activeElsewhere}
                          onChange={() => toggleStudent(st.userId)}
                        />
                        <span className="cyc-check" aria-hidden="true">
                          <Icon name="check" size={12} />
                        </span>
                        <CharacterAvatar
                          avatarId={st.avatarId || "kura-kura"}
                          size={30}
                          label={`Avatar ${st.name || "murid"}`}
                        />
                        <span className="cyc-student-main">
                          <strong>{st.name}</strong>
                          <small>{st.email}</small>
                        </span>
                        {activeElsewhere && (
                          <span className="cyc-tag">Sudah di cycle</span>
                        )}
                        {transferFrom && (
                          <span
                            className="cyc-tag is-transfer"
                            title="Cycle lama sudah berakhir; murid akan dipindahkan ke cycle baru."
                          >
                            Pindah cycle
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {filteredDirectory.some(
                  (st) => st.cycleId && cycleFinished(st.cycleId),
                ) && (
                  <p className="cyc-hint">
                    Badge “Pindah cycle” berarti cycle lama sudah berakhir —
                    murid tetap bisa dipilih dan akan dipindahkan ke cycle baru.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="cyc-actions">
            <button
              type="submit"
              className="btn primary cyc-submit"
              disabled={busy}
            >
              {busy ? (
                <>
                  <Spinner size={15} /> Menyimpan…
                </>
              ) : (
                <>
                  <Icon name="plus" size={15} /> Simpan cycle
                </>
              )}
            </button>
            <span className="cyc-hint">
              Cycle baru langsung bisa digunakan untuk Assign dan Kelas Live.
            </span>
          </div>
        </form>

        <section className="c4-panel cyc-list-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Daftar cycle</span>
              <span className="c4-panel-sub">
                {list.length} cycle tersedia
              </span>
            </div>
          </header>

          {list.length === 0 ? (
            <div className="cyc-empty">
              <span className="c4-empty-icon">
                <Icon name="flag" size={22} />
              </span>
              <strong>Belum ada cycle</strong>
              <p>Buat cycle pertama lewat form di samping.</p>
            </div>
          ) : (
            <div className="cyc-list">
              {list.map((c) => {
                const active = activeCycleId === c.id;
                const status = c.effectiveStatus || c.status || "active";
                const statusLabel =
                  status === "closed"
                    ? "Ditutup"
                    : status === "expired"
                      ? "Selesai"
                      : status === "upcoming"
                        ? "Akan datang"
                        : "Aktif";
                return (
                  <article
                    key={c.id}
                    className={`cyc-card${active ? " is-active" : ""}`}
                  >
                    <span className="cyc-card-icon" aria-hidden="true">
                      <Icon name="flag" size={18} />
                    </span>
                    <div className="cyc-card-main">
                      <div className="cyc-card-top">
                        <strong>{cycleDisplayName(c)}</strong>
                        <span className={`cyc-status ${status}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <span className="cyc-card-sub">
                        {formatCyclePeriod(c.day1_date, c.endDate)}
                        {status === "expired" ? " · periode berakhir" : ""}
                      </span>
                      <span className="cyc-card-meta">
                        <Icon name="user" size={12} /> {c.students ?? 0} murid
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`btn small cyc-manage-btn ${active ? "primary" : "secondary"}`}
                      onClick={() => openCycle(c.id)}
                    >
                      <Icon name="user" size={13} />
                      {active ? "Sedang dikelola" : "Kelola murid"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {activeCycleId && (
        <section className="c4-panel cyc-members" ref={membersRef}>
          <header className="c4-panel-head cyc-members-head">
            <div>
              <span className="c4-panel-title">
                Murid di{" "}
                {activeCycle
                  ? cycleDisplayName(activeCycle)
                  : "cycle terpilih"}
              </span>
              <span className="c4-panel-sub">
                {cycleStudents.length} murid terdaftar
                {activeCycle
                  ? ` · ${formatCyclePeriod(activeCycle.day1_date, activeCycle.endDate)}`
                  : ""}
                {activeCycleFinished ? " · periode selesai" : ""}
              </span>
            </div>
            <div className="cyc-enroll-row">
              {activeCycleFinished ? (
                <>
                  <span className="cyc-finish-note">
                    <Icon name="lock" size={14} /> Cycle sudah selesai — daftarkan
                    murid di cycle baru.
                  </span>
                  {activeCycle && activeCycle.status !== "closed" && (
                    <button
                      type="button"
                      className="btn secondary small cyc-close-btn"
                      onClick={() => closeCycle(activeCycle.id)}
                    >
                      Tandai selesai
                    </button>
                  )}
                </>
              ) : (
                <>
                  <select
                    value={enrollUserId}
                    onChange={(e) => setEnrollUserId(e.target.value)}
                    aria-label="Pilih murid untuk didaftarkan"
                    disabled={availableForEnroll.length === 0}
                  >
                    <option value="">
                      {availableForEnroll.length === 0
                        ? "Semua murid sudah terdaftar"
                        : "Pilih murid…"}
                    </option>
                    {availableForEnroll.map((st) => {
                      const oldCycle = st.cycleId
                        ? findCycleById(st.cycleId)
                        : null;
                      const oldLabel = oldCycle
                        ? cycleDisplayName(oldCycle)
                        : "";
                      return (
                        <option key={st.userId} value={st.userId}>
                          {st.name}
                          {st.cycleId
                            ? ` · pindah dari ${oldLabel || "cycle lama"} (selesai)`
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    className="btn primary small cyc-enroll-btn"
                    onClick={enroll}
                    disabled={!enrollUserId || enrolling}
                  >
                    {enrolling ? (
                      "Mendaftarkan…"
                    ) : (
                      <>
                        <Icon name="plus" size={14} /> Daftarkan
                      </>
                    )}
                  </button>
                  {activeCycle && activeCycle.status !== "closed" && (
                    <button
                      type="button"
                      className="btn secondary small cyc-close-btn"
                      onClick={() => closeCycle(activeCycle.id)}
                    >
                      Tutup cycle
                    </button>
                  )}
                </>
              )}
            </div>
          </header>

          {!activeCycleFinished &&
            availableForEnroll.some((st) => st.cycleId) && (
              <div className="cyc-transfer-note">
                <Icon name="refresh" size={14} />
                <span>
                  Murid dengan label “pindah dari … (selesai)” masih tercatat
                  di cycle lama yang sudah berakhir. Mendaftarkan akan
                  memindahkan enrollment-nya ke cycle ini.
                </span>
              </div>
            )}

          {cycleStudents.length === 0 ? (
            <div className="cyc-empty">
              <span className="c4-empty-icon">
                <Icon name="user" size={22} />
              </span>
              <strong>Belum ada murid di cycle ini</strong>
              <p>Pilih murid di atas lalu tekan Daftarkan.</p>
            </div>
          ) : (
            <div className="cyc-member-grid">
              {cycleStudents.map((st) => (
                <article className="cyc-member" key={st.enrollmentId}>
                  <CharacterAvatar
                    avatarId={st.avatarId || "kura-kura"}
                    size={38}
                    label={`Avatar ${st.name || "murid"}`}
                  />
                  <div className="cyc-member-main">
                    <strong>{st.name}</strong>
                    <span>{st.email}</span>
                  </div>
                  <span className="cyc-progress-chip">
                    {st.completedCurricula ?? 0} kurikulum selesai
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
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
              avatarId={user.avatarId || "kura-kura"}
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

import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Mascot, Spinner, ErrorBox, Modal } from "../components/UI";
import { formatDate } from "../format";
import "../roadmap.css";
import "../osee.css";
import StudentDailyPanel from "../components/StudentDailyPanel";
import { SafeAudio, SafeVideo } from "../components/SafeMedia";

const TYPE_META = {
  mockup_vc: { label: "Mockup + Live", icon: "star" },
  self_learning: { label: "Self-Learning", icon: "book" },
  vc_self_learning: { label: "Live + Self-Learning", icon: "flag" },
  post_test: { label: "Post-Test", icon: "target" },
  official_test: { label: "Tes Resmi", icon: "trophy" },
};
const STATUS_LABEL = {
  past: "Hari lalu",
  current: "Hari ini",
  upcoming: "Mendatang",
};
const BANK_SUBJECTS = [
  { key: "listening", label: "Listening Comprehension" },
  { key: "structure", label: "Structure" },
  { key: "written", label: "Written Expression" },
  { key: "reading", label: "Reading" },
];
const SUBJECTS = [
  { key: "listening", label: "Listening Comprehension" },
  { key: "structure", label: "Structure" },
  { key: "written", label: "Written Expression" },
  { key: "reading", label: "Reading Comprehension" },
];
const bankTotal = (bank) =>
  bank
    ? BANK_SUBJECTS.reduce((sum, s) => sum + (bank.subjects[s.key] ?? 0), 0)
    : 0;
const VOUCHER_LABEL = {
  active: "Aktif",
  used: "Sudah Dipakai",
  expired: "Kadaluarsa",
};

function MaterialModal({ materialId, onClose, onCompleted }) {
  const [state, setState] = useState("loading"),
    [material, setMaterial] = useState(null),
    [error, setError] = useState(null);
  const load = useCallback(async () => {
    setState("loading");
    try {
      const r = await api(`/materials/${materialId}`);
      setMaterial(r.material);
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
  }, [materialId]);
  useEffect(() => {
    load();
  }, [load]);
  const complete = async () => {
    await api(`/materials/${materialId}/complete`, {
      method: "POST",
      body: {},
    });
    onCompleted();
    onClose();
  };
  return (
    <Modal title={material?.title ?? "Materi"} onClose={onClose}>
      {state === "loading" && <Spinner label="Membuka materi…" />}
      {state === "error" && <ErrorBox error={error} retry={load} />}
      {state === "ready" && (
        <div className="material-body">
          {material.type === "text" && (
            <p className="material-text">{material.body}</p>
          )}
          {material.type === "video" && (
            <SafeVideo src={material.url} title={material.title} />
          )}
          {material.type === "audio" && (
            <SafeAudio src={material.url} title={material.title} />
          )}
          <div className="material-actions">
            {material.completed ? (
              <span className="chip ok">Sudah selesai</span>
            ) : (
              <button className="btn primary" onClick={complete}>
                <Icon name="check" size={18} /> Tandai selesai
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function ContentRow({ icon, title, chip, chipClass = "muted", onClick }) {
  return (
    <button type="button" className="rmp-row" onClick={onClick}>
      <span className="rmp-row-icon">
        <Icon name={icon} size={14} />
      </span>
      <span className="rmp-row-title">{title}</span>
      <span className={`rmp-chip ${chipClass}`}>{chip}</span>
    </button>
  );
}

export default function Roadmap({ navigate }) {
  const [state, setState] = useState("loading"),
    [data, setData] = useState(null),
    [error, setError] = useState(null),
    [openMaterial, setOpenMaterial] = useState(null);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const g = ++generation.current;
    setState("loading");
    setError(null);
    try {
      const r = await api("/roadmap");
      if (g !== generation.current) return;
      setData(r);
      setState("ready");
    } catch (e) {
      if (g !== generation.current) return;
      if (e.status === 403 && e.code === "NOT_ENROLLED")
        setState("not-enrolled");
      else {
        setError(e);
        setState("error");
      }
    }
  }, []);
  useEffect(() => {
    load();
    return () => {
      generation.current++;
    };
  }, [load]);

  if (state === "loading")
    return <Spinner label="Menyiapkan roadmap 7 harimu…" />;
  if (state === "error") return <ErrorBox error={error} retry={load} />;
  if (state === "not-enrolled")
    return (
      <div className="rmp-shell">
        <header className="rmp-hero">
          <div className="c4-hero-copy">
            <span className="c4-eyebrow">
              <Icon name="flag" size={13} /> ROADMAP 7 HARI
            </span>
            <h2>Belum ada cycle</h2>
            <p>Roadmap akan muncul setelah kamu terdaftar di cycle belajar.</p>
          </div>
        </header>
        <section className="rmp-empty">
          <Mascot
            size={164}
            variant="santai"
            speech="Belum ada cycle, tenang ya!"
            tips={[
              "Belum ada cycle, tenang ya!",
              "Hubungi admin supaya cycle 7 harimu dimulai.",
              "Aku tunggu di sini.",
            ]}
          />
          <h2>Kamu belum terdaftar di cycle belajar.</h2>
          <p>
            Hubungi admin untuk dimasukkan ke cycle 7 hari. Setelah terdaftar,
            roadmap Day 1 sampai Day 7 akan muncul di sini.
          </p>
          <a className="btn secondary" href="#/learn">
            Kembali ke belajar
          </a>
        </section>
      </div>
    );

  const days = data.days;
  const pastCount = days.filter((d) => d.status === "past").length;
  const totalMaterials = days.reduce(
    (sum, d) => sum + (d.materials?.length ?? 0),
    0,
  );
  const completedMaterials = days.reduce(
    (sum, d) => sum + (d.materials?.filter((m) => m.completed).length ?? 0),
    0,
  );
  const quizzesDone = days.reduce(
    (sum, d) => sum + (d.quizzes?.filter((q) => q.bestScore > 0).length ?? 0),
    0,
  );
  const nextClass = days.find((d) => d.classSession && d.status !== "past");
  const voucherLabel = (voucher) =>
    voucher ? (VOUCHER_LABEL[voucher.status] ?? voucher.status) : "Belum";
  const mockupVoucher = days.find((d) => d.day === 1)?.voucher ?? null;
  const officialVoucher = days.find((d) => d.day === 7)?.voucher ?? null;
  const dayPct = Math.round((Math.min(data.currentDay, 7) / 7) * 100);
  const materialPct = totalMaterials
    ? Math.round((completedMaterials / totalMaterials) * 100)
    : 0;

  const renderMaterials = (materials) => (
    <div className="rmp-list">
      <span className="rmp-list-label">Materi</span>
      {materials.map((m) => (
        <ContentRow
          key={m.id}
          icon="book"
          title={m.title}
          chip={
            m.completed
              ? "Selesai"
              : `${m.type.toUpperCase()}${m.curriculum ? ` · C${m.curriculum}` : ""}`
          }
          chipClass={m.completed ? "ok" : "muted"}
          onClick={() => setOpenMaterial(m.id)}
        />
      ))}
    </div>
  );

  const renderQuizzes = (quizzes) => (
    <div className="rmp-list">
      <span className="rmp-list-label">Quiz</span>
      {quizzes.map((q) => (
        <ContentRow
          key={q.id}
          icon="target"
          title={q.title}
          chip={
            q.bestScore
              ? `Skor ${q.bestScore}`
              : `${q.curriculum ? `C${q.curriculum} · ` : ""}${q.timeLimit ? `${q.timeLimit}s` : "Mulai"}`
          }
          onClick={() => navigate(`quiz/${q.id}`)}
        />
      ))}
    </div>
  );

  return (
    <div className="rmp-shell">
      <StudentDailyPanel compact />

      <header className="rmp-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="flag" size={13} /> 7 HARI MENUJU SIAP
          </span>
          <h2>Roadmap belajarmu</h2>
          <p>
            Cycle dimulai <strong>{formatDate(data.cycle.day1Date)}</strong>.
            Setiap hari punya fokusnya sendiri — ikuti berurutan.
          </p>
        </div>
        <div className="rmp-hero-stats" aria-label="Ringkasan progres">
          <div className="rmp-stat">
            <span>Hari berjalan</span>
            <strong>
              {data.currentDay}
              <em>/7</em>
            </strong>
            <div className="rmp-bar">
              <i style={{ width: `${dayPct}%` }} />
            </div>
          </div>
          <div className="rmp-stat">
            <span>Materi selesai</span>
            <strong>
              {completedMaterials}
              <em>/{totalMaterials}</em>
            </strong>
            <div className="rmp-bar">
              <i style={{ width: `${materialPct}%` }} />
            </div>
          </div>
        </div>
      </header>

      <section className="rmp-progress" aria-label="Ringkasan progres">
        <div className="rmp-progress-card">
          <span className="rmp-progress-ico is-orange">
            <Icon name="flag" size={16} />
          </span>
          <div>
            <span>Hari selesai</span>
            <strong>{pastCount}/7</strong>
          </div>
        </div>
        <div className="rmp-progress-card">
          <span className="rmp-progress-ico is-green">
            <Icon name="book" size={16} />
          </span>
          <div>
            <span>Materi selesai</span>
            <strong>
              {completedMaterials}/{totalMaterials}
            </strong>
          </div>
        </div>
        <div className="rmp-progress-card">
          <span className="rmp-progress-ico is-blue">
            <Icon name="target" size={16} />
          </span>
          <div>
            <span>Quiz dikerjakan</span>
            <strong>{quizzesDone}</strong>
          </div>
        </div>
        <div className="rmp-progress-card">
          <span className="rmp-progress-ico is-purple">
            <Icon name="practice" size={16} />
          </span>
          <div>
            <span>Kelas berikutnya</span>
            <strong className="is-text">
              {nextClass ? `Day ${nextClass.day}` : "Belum dijadwalkan"}
            </strong>
          </div>
        </div>
        <div className="rmp-progress-card is-voucher">
          <span className="rmp-progress-ico is-gold">
            <Icon name="trophy" size={16} />
          </span>
          <div>
            <span>Voucher</span>
            <div className="rmp-voucher-lines">
              <small>
                Mockup · <strong>{voucherLabel(mockupVoucher)}</strong>
              </small>
              <small>
                Resmi · <strong>{voucherLabel(officialVoucher)}</strong>
              </small>
            </div>
          </div>
        </div>
      </section>

      <ol className="rmp-days">
        {data.days.map((d) => (
          <li className={`rmp-day is-${d.status}`} key={d.day}>
            <div className="rmp-day-badge" aria-hidden="true">
              <span>DAY</span>
              <strong>{d.day}</strong>
            </div>
            <div className="rmp-day-body">
              <div className="rmp-day-head">
                <span className={`rmp-type is-${d.type}`}>
                  <Icon name={TYPE_META[d.type].icon} size={14} />
                  {TYPE_META[d.type].label}
                </span>
                <span className={`rmp-status is-${d.status}`}>
                  {STATUS_LABEL[d.status]}
                </span>
              </div>
              <h2>{d.title}</h2>

              {d.subjects && (
                <ul className="rmp-subject-chips">
                  {d.subjects.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              )}

              {d.bank && bankTotal(d.bank) > 0 && (
                <div className="rmp-bank">
                  <span className="rmp-bank-label">
                    <Icon name="book" size={14} /> Bank soal · rotasi #
                    {d.bank.rotationWeek}
                  </span>
                  <span className="rmp-chip muted">
                    {bankTotal(d.bank)} soal
                  </span>
                  <a className="btn secondary small" href="#/bank">
                    Buka bank
                  </a>
                </div>
              )}

              {d.subjects ? (
                <div className="rmp-subject-grid">
                  {SUBJECTS.map((s) => {
                    const subjectMaterials = d.materials.filter(
                      (m) => m.section === s.key,
                    );
                    const subjectQuizzes = d.quizzes.filter(
                      (q) => q.section === s.key,
                    );
                    return (
                      <section className="rmp-subject" key={s.key}>
                        <header className="rmp-subject-head">
                          <span className={`rmp-subject-dot ${s.key}`} />
                          <span>{s.label}</span>
                        </header>
                        {subjectMaterials.length > 0 &&
                          renderMaterials(subjectMaterials)}
                        {subjectQuizzes.length > 0 &&
                          renderQuizzes(subjectQuizzes)}
                        {subjectMaterials.length === 0 &&
                          subjectQuizzes.length === 0 && (
                            <span className="rmp-subject-empty">
                              Belum ada materi atau quiz.
                            </span>
                          )}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <>
                  {d.materials?.length > 0 && renderMaterials(d.materials)}

                  {d.type === "post_test" ? (
                    <div className="rmp-posttest">
                      <div className="rmp-posttest-head">
                        <span className="rmp-posttest-title">
                          <Icon name="target" size={16} /> Post-Test
                        </span>
                        <span className="rmp-posttest-sub">
                          Uji pemahamanmu di akhir cycle.
                        </span>
                      </div>
                      {d.quizzes.length > 0 ? (
                        <div className="rmp-posttest-list">
                          {d.quizzes.map((q) => (
                            <div className="rmp-posttest-item" key={q.id}>
                              <span className="rmp-posttest-item-title">
                                {q.title}
                              </span>
                              {q.bestScore > 0 && (
                                <span className="rmp-chip ok">
                                  Skor {q.bestScore}
                                </span>
                              )}
                              <button
                                className="btn primary small"
                                onClick={() => navigate(`quiz/${q.id}`)}
                              >
                                <Icon name="target" size={14} /> Mulai Post-Test
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="rmp-posttest-empty">
                          Guru belum menetapkan post-test.
                        </p>
                      )}
                    </div>
                  ) : (
                    d.quizzes.length > 0 && renderQuizzes(d.quizzes)
                  )}
                </>
              )}

              <div className="rmp-actions">
                {d.classSession && (
                  <button
                    className="btn primary small"
                    onClick={() => navigate(`class/${d.classSession.id}`)}
                  >
                    <Icon name="practice" size={14} /> Masuk Kelas
                  </button>
                )}
                {d.voucher && (
                  <button
                    className="btn secondary small"
                    onClick={() => navigate("vouchers")}
                  >
                    <Icon name="trophy" size={14} /> Voucher{" "}
                    {d.voucher.type === "mockup" ? "Mockup" : "Resmi"} ·{" "}
                    {VOUCHER_LABEL[d.voucher.status] ?? d.voucher.status}
                  </button>
                )}
                {!d.classSession && d.hasClass && (
                  <span className="rmp-wait-chip">
                    <Icon name="practice" size={14} /> Kelas belum dijadwalkan
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <p className="rmp-footnote">
        Materi, quiz, dan kelas muncul sesuai jadwal hari. Tandai materi selesai
        agar guru bisa memantau progresmu.
      </p>

      {openMaterial && (
        <MaterialModal
          materialId={openMaterial}
          onClose={() => setOpenMaterial(null)}
          onCompleted={load}
        />
      )}
    </div>
  );
}

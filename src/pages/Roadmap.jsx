import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Mascot, Spinner, ErrorBox, Modal } from "../components/UI";
import { formatDate } from "../format";
import "../roadmap.css";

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
            <video className="material-media" controls src={material.url} />
          )}
          {material.type === "audio" && (
            <audio className="material-media" controls src={material.url} />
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
      <div className="rdm">
        <div className="page-heading">
          <div>
            <span className="eyebrow">ROADMAP 7 HARI</span>
            <h1>Belum ada cycle</h1>
          </div>
        </div>
        <section className="roadmap-empty">
          <Mascot
            size={164}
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

  return (
    <div className="rdm">
      <div className="page-heading">
        <div>
          <span className="eyebrow">7 HARI MENUJU SIAP</span>
          <h1>Roadmap belajarmu</h1>
        </div>
        <span className="course-count">Hari {data.currentDay} / 7</span>
      </div>
      <p className="roadmap-intro">
        Cycle ini dimulai <strong>{formatDate(data.cycle.day1Date)}</strong>.
        Setiap hari punya fokusnya sendiri. Ikuti berurutan.
      </p>
      <section className="progress-summary" aria-label="Ringkasan progres">
        <span className="progress-title">Ringkasan progres</span>
        <div className="progress-grid">
          <div className="progress-tile">
            <span className="progress-tile-head">
              <span className="progress-tile-icon">
                <Icon name="flag" size={16} />
              </span>
              <span className="progress-tile-label">Hari selesai</span>
            </span>
            <strong className="progress-tile-value">{pastCount}/7</strong>
          </div>
          <div className="progress-tile">
            <span className="progress-tile-head">
              <span className="progress-tile-icon">
                <Icon name="book" size={16} />
              </span>
              <span className="progress-tile-label">Materi selesai</span>
            </span>
            <strong className="progress-tile-value">
              {completedMaterials}/{totalMaterials}
            </strong>
          </div>
          <div className="progress-tile">
            <span className="progress-tile-head">
              <span className="progress-tile-icon">
                <Icon name="target" size={16} />
              </span>
              <span className="progress-tile-label">Quiz dikerjakan</span>
            </span>
            <strong className="progress-tile-value">{quizzesDone}</strong>
          </div>
          <div className="progress-tile">
            <span className="progress-tile-head">
              <span className="progress-tile-icon">
                <Icon name="practice" size={16} />
              </span>
              <span className="progress-tile-label">Kelas berikutnya</span>
            </span>
            <strong className="progress-tile-value is-text">
              {nextClass ? `Day ${nextClass.day}` : "Belum dijadwalkan"}
            </strong>
          </div>
          <div className="progress-tile progress-tile-voucher">
            <span className="progress-tile-head">
              <span className="progress-tile-icon">
                <Icon name="trophy" size={16} />
              </span>
              <span className="progress-tile-label">Voucher</span>
            </span>
            <span className="progress-voucher-row">
              Mockup
              <strong>{voucherLabel(mockupVoucher)}</strong>
            </span>
            <span className="progress-voucher-row">
              Resmi
              <strong>{voucherLabel(officialVoucher)}</strong>
            </span>
          </div>
        </div>
      </section>
      <ol className="roadmap-days">
        {data.days.map((d) => (
          <li className={`roadmap-day ${d.status}`} key={d.day}>
            <div className="roadmap-day-badge" aria-hidden="true">
              <span>DAY</span>
              <strong>{d.day}</strong>
            </div>
            <div className="roadmap-day-body">
              <div className="roadmap-day-head">
                <span className={`roadmap-type ${d.type}`}>
                  <Icon name={TYPE_META[d.type].icon} size={16} />
                  {TYPE_META[d.type].label}
                </span>
                <span className={`roadmap-status ${d.status}`}>
                  {STATUS_LABEL[d.status]}
                </span>
              </div>
              <h2>{d.title}</h2>

              {d.subjects && (
                <ul className="roadmap-subjects">
                  {d.subjects.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              )}

              {d.bank && bankTotal(d.bank) > 0 && (
                <div className="roadmap-bank">
                  <span className="roadmap-bank-label">
                    <Icon name="book" size={16} /> Bank soal · rotasi #
                    {d.bank.rotationWeek}
                  </span>
                  <span className="chip muted">{bankTotal(d.bank)} soal</span>
                  <a className="btn secondary small" href="#/bank">
                    Buka bank
                  </a>
                </div>
              )}

              {d.subjects ? (
                <div className="subject-groups">
                  {SUBJECTS.map((s) => {
                    const subjectMaterials = d.materials.filter(
                      (m) => m.section === s.key,
                    );
                    const subjectQuizzes = d.quizzes.filter(
                      (q) => q.section === s.key,
                    );
                    return (
                      <div className="subject-block" key={s.key}>
                        <div className="subject-block-head">
                          <span className="subject-block-name">{s.label}</span>
                        </div>

                        {subjectMaterials.length > 0 && (
                          <div className="content-list">
                            <span className="content-label">Materi</span>
                            {subjectMaterials.map((m) => (
                              <button
                                key={m.id}
                                className="content-row"
                                onClick={() => setOpenMaterial(m.id)}
                              >
                                <Icon name="book" size={16} />
                                <span>{m.title}</span>
                                <span
                                  className={`chip ${m.completed ? "ok" : "muted"}`}
                                >
                                  {m.completed
                                    ? "Selesai"
                                    : m.type.toUpperCase()}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {subjectQuizzes.length > 0 && (
                          <div className="content-list">
                            <span className="content-label">Quiz</span>
                            {subjectQuizzes.map((q) => (
                              <button
                                key={q.id}
                                className="content-row"
                                onClick={() => navigate(`quiz/${q.id}`)}
                              >
                                <Icon name="target" size={16} />
                                <span>{q.title}</span>
                                <span className="chip muted">
                                  {q.bestScore
                                    ? `Skor ${q.bestScore}`
                                    : q.timeLimit
                                      ? `${q.timeLimit}s`
                                      : "Mulai"}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {subjectMaterials.length === 0 &&
                          subjectQuizzes.length === 0 && (
                            <span className="subject-empty">
                              Belum ada materi atau quiz.
                            </span>
                          )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {d.materials.length > 0 && (
                    <div className="content-list">
                      <span className="content-label">Materi</span>
                      {d.materials.map((m) => (
                        <button
                          key={m.id}
                          className="content-row"
                          onClick={() => setOpenMaterial(m.id)}
                        >
                          <Icon name="book" size={16} />
                          <span>{m.title}</span>
                          <span
                            className={`chip ${m.completed ? "ok" : "muted"}`}
                          >
                            {m.completed ? "Selesai" : m.type.toUpperCase()}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {d.type === "post_test" ? (
                    <div className="post-test">
                      <div className="post-test-head">
                        <span className="post-test-title">
                          <Icon name="target" size={18} /> Post-Test
                        </span>
                        <span className="post-test-sub">
                          Uji pemahamanmu di akhir cycle.
                        </span>
                      </div>
                      {d.quizzes.length > 0 ? (
                        <div className="post-test-list">
                          {d.quizzes.map((q) => (
                            <div className="post-test-item" key={q.id}>
                              <span className="post-test-item-title">
                                {q.title}
                              </span>
                              {q.bestScore > 0 && (
                                <span className="chip ok">
                                  Skor {q.bestScore}
                                </span>
                              )}
                              <button
                                className="btn primary small"
                                onClick={() => navigate(`quiz/${q.id}`)}
                              >
                                <Icon name="target" size={16} /> Mulai Post-Test
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="post-test-empty">
                          Guru belum menetapkan post-test.
                        </p>
                      )}
                    </div>
                  ) : (
                    d.quizzes.length > 0 && (
                      <div className="content-list">
                        <span className="content-label">Quiz</span>
                        {d.quizzes.map((q) => (
                          <button
                            key={q.id}
                            className="content-row"
                            onClick={() => navigate(`quiz/${q.id}`)}
                          >
                            <Icon name="target" size={16} />
                            <span>{q.title}</span>
                            <span className="chip muted">
                              {q.bestScore
                                ? `Skor ${q.bestScore}`
                                : q.timeLimit
                                  ? `${q.timeLimit}s`
                                  : "Mulai"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )
                  )}
                </>
              )}

              <div className="roadmap-actions">
                {d.classSession && (
                  <button
                    className="btn primary small"
                    onClick={() => navigate(`class/${d.classSession.id}`)}
                  >
                    <Icon name="practice" size={16} /> Masuk Kelas
                  </button>
                )}
                {d.voucher && (
                  <button
                    className="btn secondary small"
                    onClick={() => navigate("vouchers")}
                  >
                    <Icon name="trophy" size={16} /> Voucher{" "}
                    {d.voucher.type === "mockup" ? "Mockup" : "Resmi"} ·{" "}
                    {VOUCHER_LABEL[d.voucher.status] ?? d.voucher.status}
                  </button>
                )}
                {!d.classSession && d.hasClass && (
                  <span className="roadmap-chip">
                    <Icon name="practice" size={15} /> Kelas belum dijadwalkan
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted-note">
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

import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Modal, Spinner, ErrorBox } from "../components/UI";
const families = [
  ["all", "Semua"],
  ["itp", "ITP"],
  ["ibt", "iBT"],
  ["toeic", "TOEIC"],
  ["ielts", "IELTS"],
];
export default function Courses({ onSelect, busy }) {
  const [catalog, setCatalog] = useState(null),
    [filter, setFilter] = useState("all"),
    [detail, setDetail] = useState(null),
    [error, setError] = useState(null),
    [loading, setLoading] = useState(true);
  const generation = useRef(0);
  async function load() {
    const g = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const r = await api("/courses");
      if (!Array.isArray(r.courses) || !r.legacy)
        throw new Error("Daftar jalur belum dapat dibaca. Coba lagi.");
      if (g === generation.current) setCatalog(r);
    } catch (e) {
      if (g === generation.current) setError(e);
    } finally {
      if (g === generation.current) setLoading(false);
    }
  }
  useEffect(() => {
    load();
    return () => {
      generation.current++;
    };
  }, []);
  if (loading) return <Spinner label="Membuka pilihan jalur…" />;
  if (error) return <ErrorBox error={error} retry={load} />;
  const shown = catalog.courses.filter(
      (c) => filter === "all" || c.family === filter,
    ),
    ready = catalog.courses.filter((c) => c.availability === "preview");
  return (
    <>
      <div className="page-heading course-heading">
        <div>
          <span className="eyebrow">SATU TUJUAN, BANYAK LANGKAH</span>
          <h1>Pilih tujuan belajarmu</h1>
        </div>
      </div>
      <p className="course-intro">
        Mulai dari latihan yang tersedia. Kamu bisa berpindah jalur tanpa
        kehilangan progress.
      </p>
      {!catalog.selectedCourseId && (
        <div className="course-choice-note" role="status">
          <Icon name="lock" size={18} />
          <p>
            Pilih satu jalur dulu. Setelah kamu menekan <strong>MULAI</strong>,
            menu <strong>Belajar</strong> dan <strong>Latihan</strong> di
            sidebar akan aktif.
          </p>
        </div>
      )}
      <div className="course-release-note">
        <Icon name="leaf" size={21} />
        <p>
          <strong>Masih bertumbuh.</strong> {ready.length} jalur punya starter
          lessons. Ini pratinjau materi, belum kurikulum lengkap atau prediksi
          skor ujian.
        </p>
      </div>
      <div className="course-filters" role="group" aria-label="Filter ujian">
        {families.map(([id, label]) => (
          <button
            key={id}
            className={
              filter === id ? "course-filter selected" : "course-filter"
            }
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="course-results-count">{shown.length} jalur ditampilkan</p>
      <div className="course-grid">
        {shown.map((c) => (
          <article
            key={c.id}
            data-course-id={c.id}
            className={`course-card ${catalog.selectedCourseId === c.id ? "current-course" : ""}`}
          >
            <div className="course-card-top">
              <span className={`course-badge course-badge-${c.color}`}>
                {c.badge}
              </span>
              <span
                className={`availability ${c.availability === "planned" ? "planned" : ""}`}
              >
                {c.availability === "planned" ? "Belum tersedia" : "Pratinjau"}
              </span>
            </div>
            <h2>{c.name}</h2>
            <p className="course-description">{c.description}</p>
            <div className="course-card-progress">
              {c.availability === "planned" ? (
                <span>Engine dan materi masih disiapkan.</span>
              ) : (
                <>
                  <strong>
                    {c.completedLessons}/{c.lessonCount}
                  </strong>
                  <span>pelajaran pratinjau selesai</span>
                </>
              )}
            </div>
            {c.availability === "preview" && (
              <div
                className="meter"
                role="progressbar"
                aria-label={`Progress ${c.name}`}
                aria-valuemin={0}
                aria-valuemax={c.lessonCount}
                aria-valuenow={c.completedLessons}
              >
                <span
                  style={{
                    width: `${(c.completedLessons / c.lessonCount) * 100}%`,
                  }}
                />
              </div>
            )}
            <div className="course-card-actions">
              {c.availability === "preview" && (
                <button
                  className="btn primary"
                  disabled={busy}
                  aria-label={`Belajar ${c.name}`}
                  onClick={() => onSelect(c.id)}
                >
                  {busy
                    ? "SEBENTAR…"
                    : catalog.selectedCourseId === c.id
                      ? "LANJUTKAN"
                      : "MULAI"}
                  <Icon name="arrow" size={17} />
                </button>
              )}
              <button
                className={`btn ${c.availability === "planned" ? "secondary full" : "course-plan"}`}
                aria-label={`Rencana ${c.name}`}
                onClick={() => setDetail(c)}
              >
                LIHAT RENCANA
              </button>
            </div>
          </article>
        ))}
      </div>
      <details className="legacy-access">
        <summary>Prototipe awal A1</summary>
        <p>
          Latihan Bahasa Inggris umum dari versi awal tetap ada. Ini bukan
          materi ujian, dan progress lamamu tidak dihapus.
        </p>
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => onSelect(catalog.legacy.id)}
        >
          Buka prototipe A1
        </button>
      </details>
      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <span className="roadmap-status">
            {detail.availability === "planned"
              ? "Belum tersedia untuk belajar"
              : "Starter tersedia · kurikulum belum lengkap"}
          </span>
          <p className="roadmap-coverage">{detail.coverageNote}</p>
          <h3 className="roadmap-heading">Arah materi berikutnya</h3>
          <ol className="course-roadmap">
            {detail.roadmap.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
          <p className="muted-note">
            Daftar ini adalah rencana, bukan pelajaran yang sudah diterbitkan.
            Konten original Luma; bukan materi resmi atau layanan yang
            berafiliasi dengan penyelenggara ujian.
          </p>
          <button className="btn primary full" onClick={() => setDetail(null)}>
            MENGERTI
          </button>
        </Modal>
      )}
    </>
  );
}

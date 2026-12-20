import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Modal, Spinner, ErrorBox } from "../components/UI";
import "../catalog.css";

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
    <div className="crs">
      <section className="crs-hero">
        <span className="eyebrow">SATU TUJUAN, BANYAK LANGKAH</span>
        <h1>Pilih tujuan belajarmu</h1>
        <p className="crs-intro">
          Mulai dari latihan yang tersedia. Kamu bisa berpindah jalur tanpa
          kehilangan progress.
        </p>
        <div className="crs-hero-meta">
          <span className="crs-badge-info ok">
            {ready.length} jalur pratinjau siap
          </span>
          <span className="crs-badge-info">
            {catalog.courses.length} jalur tersedia
          </span>
        </div>
      </section>

      {!catalog.selectedCourseId && (
        <div className="crs-note" role="status">
          <span className="crs-note-icon">
            <Icon name="lock" size={18} />
          </span>
          <p>
            Pilih satu jalur dulu. Setelah kamu menekan <strong>MULAI</strong>,
            menu <strong>Belajar</strong> dan <strong>Latihan</strong> di
            sidebar akan aktif.
          </p>
        </div>
      )}

      <div className="crs-release">
        <span className="crs-release-icon">
          <Icon name="leaf" size={20} />
        </span>
        <p>
          <strong>Masih bertumbuh.</strong> {ready.length} jalur punya starter
          lessons. Ini pratinjau materi, belum kurikulum lengkap atau prediksi
          skor ujian.
        </p>
      </div>

      <div className="crs-filters" role="group" aria-label="Filter ujian">
        {families.map(([id, label]) => (
          <button
            key={id}
            className={filter === id ? "crs-filter selected" : "crs-filter"}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="crs-count">{shown.length} jalur ditampilkan</p>
      <div className="crs-grid">
        {shown.map((c) => (
          <article
            key={c.id}
            data-course-id={c.id}
            className={`crs-card ${catalog.selectedCourseId === c.id ? "current" : ""} ${c.availability === "planned" ? "planned" : ""}`}
          >
            <div className="crs-card-top">
              <span className={`crs-badge ${c.color}`}>{c.badge}</span>
              <span
                className={`crs-avail ${c.availability === "planned" ? "planned" : ""}`}
              >
                {c.availability === "planned" ? "Belum tersedia" : "Pratinjau"}
              </span>
            </div>
            <h2>{c.name}</h2>
            <p className="crs-desc">{c.description}</p>
            <div className="crs-progress">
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
                className="crs-meter"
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
            <div className="crs-actions">
              {c.availability === "preview" && (
                <button
                  className="btn primary crs-start"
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
                className={`crs-plan ${c.availability === "planned" ? "full" : ""}`}
                aria-label={`Rencana ${c.name}`}
                onClick={() => setDetail(c)}
              >
                LIHAT RENCANA
              </button>
            </div>
          </article>
        ))}
      </div>
      <details className="crs-legacy">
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
          <div className="crs-modal">
            <span
              className={`crs-modal-status ${detail.availability === "planned" ? "planned" : ""}`}
            >
              {detail.availability === "planned"
                ? "Belum tersedia untuk belajar"
                : "Starter tersedia · kurikulum belum lengkap"}
            </span>
            <p className="crs-modal-coverage">{detail.coverageNote}</p>
            <h3>Arah materi berikutnya</h3>
            <ol className="crs-roadmap">
              {detail.roadmap.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
            <p className="muted-note">
              Daftar ini adalah rencana, bukan pelajaran yang sudah diterbitkan.
              Konten original SINAU; bukan materi resmi atau layanan yang
              berafiliasi dengan penyelenggara ujian.
            </p>
            <button
              className="btn primary full"
              onClick={() => setDetail(null)}
            >
              MENGERTI
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

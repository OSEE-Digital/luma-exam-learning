import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Modal, Spinner, ErrorBox } from "../components/UI";
import "../catalog.css";
import "../osee.css";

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
    <div className="cpx-shell">
      <header className="cpx-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="book" size={13} /> SATU TUJUAN, BANYAK LANGKAH
          </span>
          <h2>Pilih tujuan belajarmu</h2>
          <p className="cpx-intro">
            Mulai dari latihan yang tersedia. Kamu bisa berpindah jalur tanpa
            kehilangan progress.
          </p>
          <div className="cpx-hero-meta">
            <span className="cpx-chip is-ok">
              <Icon name="check" size={12} /> {ready.length} jalur pratinjau
              siap
            </span>
            <span className="cpx-chip">
              <Icon name="book" size={12} /> {catalog.courses.length} jalur
              tersedia
            </span>
          </div>
        </div>
        <div className="cpx-hero-stats" aria-label="Ringkasan jalur">
          <div className="cpx-stat">
            <span>Jalur siap</span>
            <strong>{ready.length}</strong>
            <small>pratinjau aktif</small>
          </div>
          <div className="cpx-stat">
            <span>Total jalur</span>
            <strong>{catalog.courses.length}</strong>
            <small>pilihan ujian</small>
          </div>
        </div>
      </header>

      {!catalog.selectedCourseId && (
        <div className="cpx-note" role="status">
          <span className="cpx-note-icon">
            <Icon name="lock" size={18} />
          </span>
          <p>
            Pilih satu jalur dulu. Setelah kamu menekan <strong>Mulai</strong>,
            menu <strong>Belajar</strong> dan <strong>Latihan</strong> di
            sidebar akan aktif.
          </p>
        </div>
      )}

      <div className="cpx-release">
        <span className="cpx-release-icon">
          <Icon name="leaf" size={18} />
        </span>
        <p>
          <strong>Masih bertumbuh.</strong> {ready.length} jalur punya starter
          lessons. Ini pratinjau materi, belum kurikulum lengkap atau prediksi
          skor ujian.
        </p>
      </div>

      <div className="cpx-toolbar">
        <div className="cpx-filters" role="group" aria-label="Filter ujian">
          {families.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={
                filter === id ? "cpx-filter is-active" : "cpx-filter"
              }
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="cpx-count">{shown.length} jalur ditampilkan</span>
      </div>

      <div className="cpx-grid">
        {shown.map((c) => {
          const current = catalog.selectedCourseId === c.id;
          const planned = c.availability === "planned";
          const pct = c.lessonCount
            ? Math.min(
                100,
                Math.round((c.completedLessons / c.lessonCount) * 100),
              )
            : 0;
          return (
            <article
              key={c.id}
              data-course-id={c.id}
              className={`cpx-card${current ? " is-current" : ""}${planned ? " is-planned" : ""}`}
            >
              <div className="cpx-card-top">
                <span className={`cpx-badge tone-${c.color}`}>{c.badge}</span>
                <span
                  className={`cpx-avail${planned ? " is-planned" : ""}`}
                >
                  {planned ? "Belum tersedia" : "Pratinjau"}
                </span>
              </div>
              <h2>{c.name}</h2>
              <p className="cpx-desc">{c.description}</p>

              <div className="cpx-progress">
                {planned ? (
                  <span className="cpx-planned-note">
                    <Icon name="lock" size={13} /> Engine dan materi masih
                    disiapkan.
                  </span>
                ) : (
                  <>
                    <div className="cpx-progress-head">
                      <strong>
                        {c.completedLessons}/{c.lessonCount}
                      </strong>
                      <span>{pct}% selesai</span>
                    </div>
                    <div
                      className="cpx-meter"
                      role="progressbar"
                      aria-label={`Progress ${c.name}`}
                      aria-valuemin={0}
                      aria-valuemax={c.lessonCount}
                      aria-valuenow={c.completedLessons}
                    >
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  </>
                )}
              </div>

              <div className="cpx-actions">
                {!planned && (
                  <button
                    type="button"
                    className="btn primary small cpx-start"
                    disabled={busy}
                    aria-label={`Belajar ${c.name}`}
                    onClick={() => onSelect(c.id)}
                  >
                    {busy
                      ? "Sebentar…"
                      : current
                        ? "Lanjutkan"
                        : "Mulai"}
                    <Icon name="arrow" size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn secondary small cpx-plan"
                  aria-label={`Rencana ${c.name}`}
                  onClick={() => setDetail(c)}
                >
                  Lihat rencana
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <details className="cpx-legacy">
        <summary>Prototipe awal A1</summary>
        <p>
          Latihan Bahasa Inggris umum dari versi awal tetap ada. Ini bukan
          materi ujian, dan progress lamamu tidak dihapus.
        </p>
        <button
          type="button"
          className="btn secondary small"
          disabled={busy}
          onClick={() => onSelect(catalog.legacy.id)}
        >
          Buka prototipe A1
        </button>
      </details>

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <div className="cpx-modal">
            <span
              className={`cpx-modal-status${detail.availability === "planned" ? " is-planned" : ""}`}
            >
              <Icon
                name={detail.availability === "planned" ? "lock" : "check"}
                size={13}
              />
              {detail.availability === "planned"
                ? "Belum tersedia untuk belajar"
                : "Starter tersedia · kurikulum belum lengkap"}
            </span>
            <p className="cpx-modal-coverage">{detail.coverageNote}</p>
            <h3>Arah materi berikutnya</h3>
            <ol className="cpx-roadmap">
              {detail.roadmap.map((item, i) => (
                <li key={i}>
                  <span>{i + 1}</span>
                  <p>{item}</p>
                </li>
              ))}
            </ol>
            <p className="cpx-modal-note">
              Daftar ini adalah rencana, bukan pelajaran yang sudah
              diterbitkan. Konten original Sinau; bukan materi resmi atau
              layanan yang berafiliasi dengan penyelenggara ujian.
            </p>
            <button
              type="button"
              className="btn primary small cpx-modal-btn"
              onClick={() => setDetail(null)}
            >
              Mengerti
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

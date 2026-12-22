import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import EmptyState from "./EmptyState";
import { Icon } from "./UI";
import "../admin-bank.css";
import "../osee.css";

const SUBJECTS = ["listening", "structure", "written", "reading"];
const SUBJECT_LABELS = {
  listening: "Listening",
  structure: "Structure",
  written: "Written",
  reading: "Reading",
};

const KIND_LABELS = {
  grammar: "Grammar",
  lesson: "Lesson",
  video: "Video",
  audio: "Audio",
  reading: "Reading",
  vocabulary: "Vocabulary",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
  pronunciation: "Pronunciation",
  dialogue: "Dialogue",
  passage: "Passage",
  structure: "Structure",
  written: "Written",
};

function kindLabel(key) {
  if (!key) return "Materi";
  if (KIND_LABELS[key]) return KIND_LABELS[key];
  return String(key)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function buildPageItems(current, totalPages) {
  if (totalPages <= 7)
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  const set = new Set([1, totalPages, current - 1, current, current + 1]);
  if (current <= 4) [2, 3, 4, 5].forEach((n) => set.add(n));
  if (current >= totalPages - 3)
    [totalPages - 1, totalPages - 2, totalPages - 3, totalPages - 4].forEach(
      (n) => set.add(n),
    );
  const sorted = [...set]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
  const items = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1)
      items.push(`ellipsis-${sorted[index - 1]}`);
    items.push(n);
  });
  return items;
}
const PAGE_SIZE = 8;

function materialSummary(payload) {
  if (!payload) return "";
  const text =
    payload.description ||
    payload.definition ||
    payload.rule ||
    payload.theory ||
    payload.framework ||
    payload.passage ||
    payload.question ||
    payload.example ||
    payload.tip ||
    "";
  return String(text).slice(0, 240);
}

function formatValue(value) {
  if (value == null) return "";
  if (Array.isArray(value))
    return value
      .map((item) =>
        typeof item === "object" ? JSON.stringify(item) : String(item),
      )
      .join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  return String(value);
}

function payloadFields(payload) {
  if (!payload || typeof payload !== "object") return [];
  return Object.entries(payload).filter(
    ([key, value]) =>
      !["id", "created_at", "audio_cached", "topic_key"].includes(key) &&
      value != null &&
      value !== "" &&
      !(Array.isArray(value) && value.length === 0),
  );
}

export function BankQuestions({ rotation }) {
  const [subject, setSubject] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [questions, setQuestions] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const subjectLabel = (key) =>
    SUBJECT_LABELS[key] || (key ? key[0].toUpperCase() + key.slice(1) : "");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (subject !== "all") params.set("subject", subject);
        if (query.trim()) params.set("q", query.trim());
        params.set("page", String(page));
        params.set("pageSize", String(PAGE_SIZE));
        const r = await api(`/admin/bank/questions?${params.toString()}`);
        if (cancelled) return;
        setQuestions(r.questions ?? []);
        setTotal(r.total ?? 0);
        setPages(r.pages ?? 1);
      } catch (e) {
        if (!cancelled) setError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = setTimeout(run, query.trim() ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subject, query, page, refreshKey]);

  const totalAll = SUBJECTS.reduce(
    (sum, item) => sum + (rotation?.counts?.[item] ?? 0),
    0,
  );
  const start = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(total, page * PAGE_SIZE);
  const hasFilter = subject !== "all" || Boolean(query.trim());
  const clearFilters = () => {
    setSubject("all");
    setQuery("");
    setPage(1);
  };

  return (
    <section className="bs-shell" aria-label="Bank soal">
      <header className="bs-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="book" size={13} /> BANK SOAL
          </span>
          <h2>Bank soal terpusat</h2>
          <p>
            Jelajahi soal yang dipakai rotasi mingguan murid. Filter berdasarkan
            mapel, cari pertanyaan, lalu lihat kunci jawaban dan pembahasannya.
          </p>
        </div>
        <div className="bs-stats" aria-label="Ringkasan bank soal">
          <div className="bs-stat">
            <span>Total bank</span>
            <strong>{totalAll}</strong>
            <small>semua mapel</small>
          </div>
          <div className="bs-stat">
            <span>Hasil tampil</span>
            <strong>{total}</strong>
            <small>{subject === "all" ? "semua mapel" : subjectLabel(subject)}</small>
          </div>
        </div>
      </header>

      <div className="bs-controls">
        <div
          className="bs-pills"
          role="tablist"
          aria-label="Filter mapel bank soal"
        >
          {["all", ...SUBJECTS].map((item) => (
            <button
              key={item}
              role="tab"
              aria-selected={subject === item}
              className={`bs-pill${subject === item ? " active" : ""}`}
              onClick={() => {
                setSubject(item);
                setPage(1);
              }}
            >
              {item === "all" ? "Semua" : subjectLabel(item)}
              <span className="bs-pill-count">
                {item === "all" ? totalAll : (rotation?.counts?.[item] ?? 0)}
              </span>
            </button>
          ))}
        </div>

        <div className="bs-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Cari pertanyaan, topik, atau kata kunci…"
            aria-label="Cari soal"
          />
          {query && (
            <button
              type="button"
              className="bs-search-clear"
              aria-label="Hapus pencarian"
              onClick={() => {
                setQuery("");
                setPage(1);
              }}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="bs-meta-row">
        <span>
          {loading
            ? "Memuat bank soal…"
            : total
              ? `Menampilkan ${start}–${end} dari ${total} soal`
              : "Tidak ada soal yang cocok"}
        </span>
        {hasFilter && (
          <button
            type="button"
            className="bs-reset-filter"
            onClick={clearFilters}
          >
            <Icon name="close" size={12} /> Reset filter
          </button>
        )}
      </div>

      {error ? (
        <div className="bs-state" role="alert">
          <span className="c4-empty-icon">
            <Icon name="close" size={22} />
          </span>
          <strong>Gagal memuat soal</strong>
          <p>{error.message}</p>
          <button
            type="button"
            className="btn secondary small"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            <Icon name="refresh" size={14} /> Coba lagi
          </button>
        </div>
      ) : loading ? (
        <div className="bs-grid" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="bs-card bs-skeleton">
              <div className="bs-skel-row">
                <span className="bs-skel-chip" />
                <span className="bs-skel-chip is-short" />
              </div>
              <span className="bs-skel-line" />
              <span className="bs-skel-line is-short" />
              <span className="bs-skel-line is-medium" />
            </div>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="bs-state">
          <span className="c4-empty-icon">
            <Icon name="search" size={22} />
          </span>
          <strong>Tidak ada soal ditemukan</strong>
          <p>
            {query
              ? `Tidak ada hasil untuk “${query}”.`
              : "Belum ada soal pada filter ini."}
          </p>
          {hasFilter && (
            <button
              type="button"
              className="btn secondary small"
              onClick={clearFilters}
            >
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <div className="bs-grid">
          {questions.map((q, index) => {
            const options = Array.isArray(q.payload?.options)
              ? q.payload.options
              : [];
            const accepted = Array.isArray(q.payload?.accepted)
              ? q.payload.accepted
              : q.payload?.accepted
                ? [q.payload.accepted]
                : [];
            const explanation =
              typeof q.payload?.explanation === "string"
                ? q.payload.explanation
                : "";
            const questionNo = (page - 1) * PAGE_SIZE + index + 1;
            return (
              <article className="bs-card" key={q.id}>
                <header className="bs-card-head">
                  <span className="bs-num">
                    Q{String(questionNo).padStart(2, "0")}
                  </span>
                  <span className={`bs-subject ${q.subject}`}>
                    {subjectLabel(q.subject)}
                  </span>
                  <span className="bs-id">#{String(q.id).slice(0, 8)}</span>
                </header>
                <p className="bs-prompt">
                  {q.payload?.prompt || "(tanpa pertanyaan)"}
                </p>
                {options.length > 0 && (
                  <ol className="bs-options">
                    {options.map((option, optionIndex) => {
                      const correct = accepted.includes(option);
                      return (
                        <li
                          key={optionIndex}
                          className={correct ? "is-correct" : ""}
                        >
                          <span className="bs-letter">
                            {"ABCDEFGH"[optionIndex] ?? optionIndex + 1}
                          </span>
                          <span className="bs-option-text">{option}</span>
                          {correct && (
                            <span className="bs-correct-icon">
                              <Icon name="check" size={12} />
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
                {explanation && (
                  <details className="bs-explain">
                    <summary>Lihat pembahasan</summary>
                    <p>{explanation}</p>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <nav className="bs-pager" aria-label="Paginasi soal">
          <div className="bs-pager-info">
            <span>
              Halaman <strong>{page}</strong> dari <strong>{pages}</strong>
            </span>
            <span className="bs-pager-range">
              Menampilkan {start}–{end} dari {total} soal
            </span>
          </div>
          <div className="bs-pager-controls">
            <button
              type="button"
              className="bs-page-btn"
              disabled={page <= 1}
              aria-label="Halaman sebelumnya"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <Icon name="back" size={14} />
              <span>Sebelumnya</span>
            </button>
            <div className="bs-page-numbers">
              {buildPageItems(page, pages).map((item) =>
                typeof item === "number" ? (
                  <button
                    key={item}
                    type="button"
                    className={`bs-page-number${item === page ? " is-active" : ""}`}
                    aria-label={`Halaman ${item}`}
                    aria-current={item === page ? "page" : undefined}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </button>
                ) : (
                  <span
                    key={item}
                    className="bs-page-ellipsis"
                    aria-hidden="true"
                  >
                    …
                  </span>
                ),
              )}
            </div>
            <button
              type="button"
              className="bs-page-btn"
              disabled={page >= pages}
              aria-label="Halaman berikutnya"
              onClick={() => setPage((value) => Math.min(pages, value + 1))}
            >
              <span>Berikutnya</span>
              <Icon name="arrow" size={14} />
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}

export function BankMaterials({ kinds }) {
  const [kind, setKind] = useState(() => {
    const preferred = kinds.find((item) => item.kind === "grammar");
    return preferred?.kind ?? kinds[0]?.kind ?? "";
  });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!kind && kinds.length > 0) setKind(kinds[0].kind);
  }, [kind, kinds]);

  useEffect(() => {
    if (!kind) return undefined;
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const r = await api(`/bank/materials/${encodeURIComponent(kind)}`);
        if (cancelled) return;
        setItems(r.items ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(e);
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [kind, refreshKey]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      const haystack = [
        item.title,
        item.section,
        item.testType,
        materialSummary(item.payload),
        ...payloadFields(item.payload).map(
          ([key, value]) => `${key} ${formatValue(value)}`,
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [items, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const totalAll = kinds.reduce((sum, item) => sum + item.count, 0);
  const start = filtered.length
    ? (currentPage - 1) * PAGE_SIZE + 1
    : 0;
  const end = Math.min(filtered.length, currentPage * PAGE_SIZE);
  const hasFilter = Boolean(query.trim());

  return (
    <section className="bs-shell" aria-label="Bank materi">
      <header className="bs-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="layers" size={13} /> BANK MATERI
          </span>
          <h2>Bank materi pembelajaran</h2>
          <p>
            Kumpulan materi referensi yang sama dengan yang tersedia untuk murid
            di menu Bank. Pilih jenis materi, cari topik, lalu buka isi
            materinya.
          </p>
        </div>
        <div className="bs-stats" aria-label="Ringkasan bank materi">
          <div className="bs-stat">
            <span>Total materi</span>
            <strong>{totalAll}</strong>
            <small>{kinds.length} jenis materi</small>
          </div>
          <div className="bs-stat">
            <span>Hasil tampil</span>
            <strong>{filtered.length}</strong>
            <small>{kind ? kindLabel(kind) : "pilih jenis"}</small>
          </div>
        </div>
      </header>

      {kinds.length === 0 ? (
        <div className="bs-state">
          <span className="c4-empty-icon">
            <Icon name="book" size={22} />
          </span>
          <strong>Belum ada bank materi</strong>
          <p>Materi bank akan tampil setelah diimpor admin.</p>
        </div>
      ) : (
        <>
          <div className="bs-controls">
            <div
              className="bs-pills"
              role="tablist"
              aria-label="Filter jenis bank materi"
            >
              {kinds.map((item) => (
                <button
                  key={item.kind}
                  role="tab"
                  aria-selected={kind === item.kind}
                  className={`bs-pill${kind === item.kind ? " active" : ""}`}
                  onClick={() => {
                    setKind(item.kind);
                    setQuery("");
                    setPage(1);
                  }}
                >
                  {kindLabel(item.kind)}
                  <span className="bs-pill-count">{item.count}</span>
                </button>
              ))}
            </div>

            <div className="bs-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari judul, topik, atau isi materi…"
                aria-label="Cari materi"
              />
              {query && (
                <button
                  type="button"
                  className="bs-search-clear"
                  aria-label="Hapus pencarian"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="bs-meta-row">
            <span>
              {loading
                ? "Memuat bank materi…"
                : filtered.length
                  ? `Menampilkan ${start}–${end} dari ${filtered.length} materi`
                  : "Tidak ada materi yang cocok"}
            </span>
            {hasFilter && (
              <button
                type="button"
                className="bs-reset-filter"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
              >
                <Icon name="close" size={12} /> Reset pencarian
              </button>
            )}
          </div>

          {error ? (
            <div className="bs-state" role="alert">
              <span className="c4-empty-icon">
                <Icon name="close" size={22} />
              </span>
              <strong>Gagal memuat materi</strong>
              <p>{error.message}</p>
              <button
                type="button"
                className="btn secondary small"
                onClick={() => setRefreshKey((value) => value + 1)}
              >
                <Icon name="refresh" size={14} /> Coba lagi
              </button>
            </div>
          ) : loading ? (
            <div className="bs-grid" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="bs-card bs-skeleton">
                  <div className="bs-skel-row">
                    <span className="bs-skel-chip" />
                    <span className="bs-skel-chip is-short" />
                  </div>
                  <span className="bs-skel-line" />
                  <span className="bs-skel-line is-short" />
                  <span className="bs-skel-line is-medium" />
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="bs-state">
              <span className="c4-empty-icon">
                <Icon name="search" size={22} />
              </span>
              <strong>Tidak ada materi ditemukan</strong>
              <p>
                {query
                  ? `Tidak ada hasil untuk “${query}”.`
                  : "Belum ada materi pada jenis ini."}
              </p>
              {hasFilter && (
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  Reset pencarian
                </button>
              )}
            </div>
          ) : (
            <div className="bs-grid">
              {visible.map((item, index) => {
                const summary = materialSummary(item.payload);
                const fields = payloadFields(item.payload);
                const number = (currentPage - 1) * PAGE_SIZE + index + 1;
                return (
                  <article className="bm-card" key={item.id}>
                    <header className="bm-card-head">
                      <span className="bm-index">
                        M{String(number).padStart(2, "0")}
                      </span>
                      <span className="bm-kind">{kindLabel(item.kind)}</span>
                      <span className="bm-id">
                        #{String(item.id).slice(0, 8)}
                      </span>
                    </header>
                    <h3 className="bm-title">{item.title}</h3>
                    {(item.section || item.testType) && (
                      <div className="bm-chips">
                        {item.section && (
                          <span className="bm-chip">{item.section}</span>
                        )}
                        {item.testType && (
                          <span className="bm-chip is-muted">
                            {item.testType}
                          </span>
                        )}
                      </div>
                    )}
                    {summary && <p className="bm-desc">{summary}</p>}
                    {fields.length > 0 && (
                      <details className="bm-more">
                        <summary>Lihat isi materi</summary>
                        <dl className="bm-fields">
                          {fields.map(([key, value]) => (
                            <React.Fragment key={key}>
                              <dt>{key}</dt>
                              <dd>{formatValue(value)}</dd>
                            </React.Fragment>
                          ))}
                        </dl>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <nav className="bs-pager" aria-label="Paginasi materi">
              <div className="bs-pager-info">
                <span>
                  Halaman <strong>{currentPage}</strong> dari{" "}
                  <strong>{totalPages}</strong>
                </span>
                <span className="bs-pager-range">
                  Menampilkan {start}–{end} dari {filtered.length} materi
                </span>
              </div>
              <div className="bs-pager-controls">
                <button
                  type="button"
                  className="bs-page-btn"
                  disabled={currentPage <= 1}
                  aria-label="Halaman sebelumnya"
                  onClick={() => setPage(Math.max(1, currentPage - 1))}
                >
                  <Icon name="back" size={14} />
                  <span>Sebelumnya</span>
                </button>
                <div className="bs-page-numbers">
                  {buildPageItems(currentPage, totalPages).map((item) =>
                    typeof item === "number" ? (
                      <button
                        key={item}
                        type="button"
                        className={`bs-page-number${
                          item === currentPage ? " is-active" : ""
                        }`}
                        aria-label={`Halaman ${item}`}
                        aria-current={
                          item === currentPage ? "page" : undefined
                        }
                        onClick={() => setPage(item)}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        className="bs-page-ellipsis"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ),
                  )}
                </div>
                <button
                  type="button"
                  className="bs-page-btn"
                  disabled={currentPage >= totalPages}
                  aria-label="Halaman berikutnya"
                  onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                >
                  <span>Berikutnya</span>
                  <Icon name="arrow" size={14} />
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

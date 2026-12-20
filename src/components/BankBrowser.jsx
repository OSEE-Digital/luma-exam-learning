import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import EmptyState from "./EmptyState";
import "../admin-bank.css";

const SUBJECTS = ["listening", "structure", "written", "reading"];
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
  }, [subject, query, page]);

  const totalAll = SUBJECTS.reduce(
    (sum, item) => sum + (rotation?.counts?.[item] ?? 0),
    0,
  );

  return (
    <section className="bank-admin" aria-label="Bank soal">
      <header className="bank-admin-head">
        <div>
          <span className="eyebrow">BANK SOAL</span>
          <h2>Bank soal</h2>
          <p className="muted-note">
            Soal yang sama dengan yang dipakai rotasi mingguan murid.
          </p>
        </div>
        <span className="bank-admin-total">{total} soal</span>
      </header>

      <div className="bank-toolbar">
        <div
          className="bank-tabs"
          role="tablist"
          aria-label="Filter mapel bank soal"
        >
          {["all", ...SUBJECTS].map((item) => (
            <button
              key={item}
              role="tab"
              aria-selected={subject === item}
              className={`bank-tab${subject === item ? " active" : ""}`}
              onClick={() => {
                setSubject(item);
                setPage(1);
              }}
            >
              {item === "all" ? "Semua" : item}
              <span className="bank-tab-count">
                {item === "all" ? totalAll : (rotation?.counts?.[item] ?? 0)}
              </span>
            </button>
          ))}
        </div>
        <div className="bank-search-wrap">
          <svg
            className="bank-search-icon"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            aria-hidden="true"
          >
            <circle
              cx="11"
              cy="11"
              r="7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <line
              x1="16.5"
              y1="16.5"
              x2="21"
              y2="21"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <input
            className="bank-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Cari soal…"
            aria-label="Cari soal"
          />
        </div>
      </div>

      {error ? (
        <EmptyState compact title="Gagal memuat soal" hint={error.message} />
      ) : loading ? (
        <p className="muted-note">Memuat soal…</p>
      ) : questions.length === 0 ? (
        <EmptyState
          compact
          title="Tidak ada soal"
          hint={
            query
              ? `Tidak ada hasil untuk “${query}”.`
              : "Belum ada soal di bank."
          }
        />
      ) : (
        <div className="bank-cards">
          {questions.map((q) => (
            <article className="bank-q" key={q.id}>
              <div className="bank-q-top">
                <span className={`bank-q-subject ${q.subject}`}>
                  {q.subject}
                </span>
              </div>
              <p className="bank-q-prompt">{q.payload?.prompt}</p>
              <ul className="bank-q-options">
                {(q.payload?.options ?? []).map((option, index) => (
                  <li
                    key={index}
                    className={
                      option === q.payload?.accepted?.[0] ? "correct" : ""
                    }
                  >
                    <span className="bank-opt-letter">{"ABCDEF"[index]}</span>
                    <span>{option}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="bank-pager" aria-label="Paginasi soal">
          <button
            className="btn secondary small"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            ‹ Sebelumnya
          </button>
          <span>
            Halaman {page} / {pages}
          </span>
          <button
            className="btn secondary small"
            disabled={page >= pages}
            onClick={() => setPage((value) => Math.min(pages, value + 1))}
          >
            Berikutnya ›
          </button>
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
  }, [kind]);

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

  return (
    <section className="bank-admin" aria-label="Bank materi">
      <header className="bank-admin-head">
        <div>
          <span className="eyebrow">BANK MATERI</span>
          <h2>Bank materi</h2>
          <p className="muted-note">
            Materi yang sama dengan yang tersedia untuk murid di menu Bank.
          </p>
        </div>
        <span className="bank-admin-total">{totalAll} materi</span>
      </header>

      {kinds.length === 0 ? (
        <EmptyState
          compact
          title="Belum ada bank materi"
          hint="Materi bank akan tampil setelah diimpor admin."
        />
      ) : (
        <>
          <div className="bank-toolbar">
            <div
              className="bank-tabs"
              role="tablist"
              aria-label="Filter jenis bank materi"
            >
              {kinds.map((item) => (
                <button
                  key={item.kind}
                  role="tab"
                  aria-selected={kind === item.kind}
                  className={`bank-tab${kind === item.kind ? " active" : ""}`}
                  onClick={() => {
                    setKind(item.kind);
                    setQuery("");
                    setPage(1);
                  }}
                >
                  {item.kind}
                  <span className="bank-tab-count">{item.count}</span>
                </button>
              ))}
            </div>
            <div className="bank-search-wrap">
              <svg
                className="bank-search-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <line
                  x1="16.5"
                  y1="16.5"
                  x2="21"
                  y2="21"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <input
                className="bank-search"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari materi…"
                aria-label="Cari materi"
              />
            </div>
          </div>

          {error ? (
            <EmptyState
              compact
              title="Gagal memuat materi"
              hint={error.message}
            />
          ) : loading ? (
            <p className="muted-note">Memuat materi…</p>
          ) : visible.length === 0 ? (
            <EmptyState
              compact
              title="Tidak ada materi"
              hint={
                query
                  ? `Tidak ada hasil untuk “${query}”.`
                  : "Belum ada materi pada jenis ini."
              }
            />
          ) : (
            <div className="bank-cards">
              {visible.map((item) => {
                const summary = materialSummary(item.payload);
                const fields = payloadFields(item.payload);
                return (
                  <article className="bank-mat" key={item.id}>
                    <div className="bank-mat-top">
                      <span className="bank-q-subject">{item.kind}</span>
                      {(item.section || item.testType) && (
                        <span className="chip muted">
                          {[item.section, item.testType]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                    <h3>{item.title}</h3>
                    {summary && <p className="bank-mat-desc">{summary}</p>}
                    {fields.length > 0 && (
                      <details className="bank-mat-more">
                        <summary>Lihat isi materi</summary>
                        <dl className="bank-mat-fields">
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
            <nav className="bank-pager" aria-label="Paginasi materi">
              <button
                className="btn secondary small"
                disabled={currentPage <= 1}
                onClick={() => setPage(Math.max(1, currentPage - 1))}
              >
                ‹ Sebelumnya
              </button>
              <span>
                Halaman {currentPage} / {totalPages}
              </span>
              <button
                className="btn secondary small"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
              >
                Berikutnya ›
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

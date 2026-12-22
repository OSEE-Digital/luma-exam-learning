import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "../api";
import { Icon, Mascot, Spinner, ErrorBox, Modal } from "../components/UI";
import EmptyState from "../components/EmptyState";
import "../program.css";
import "../bank.css";
import "../osee.css";
import { SafeAudio } from "../components/SafeMedia";

const SECTIONS = [
  {
    key: "listening",
    label: "Listening Comprehension",
    shortLabel: "Listening",
  },
  { key: "structure", label: "Structure", shortLabel: "Structure" },
  {
    key: "written",
    label: "Written Expression",
    shortLabel: "Written Expression",
  },
  { key: "reading", label: "Reading", shortLabel: "Reading" },
];

const QUICK_COUNTS = [10, 15, 20];
const PREFERRED_TRACK_IDS = ["itp-level-1", "toeic-lr", "ielts-academic"];

const KIND_LABEL = {
  grammar: "Grammar",
  lesson: "Lesson",
  vocabulary: "Vocabulary",
  strategy: "Strategi",
  video: "Video",
  writing: "Writing",
  listening: "Listening",
  pronunciation: "Pronunciation",
  speaking: "Speaking",
  band: "Band Score",
  diagnostic: "Diagnostic",
};

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const SKIP_FIELDS = new Set(["id", "created_at", "audio_cached"]);
const SOAL_PAGE_SIZE = 5;
const MAT_PAGE_SIZE = 8;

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
  return String(text).slice(0, 220);
}

function pageWindow(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((page) => pages.add(page));
  if (current >= total - 2)
    [total - 3, total - 2, total - 1].forEach((page) => pages.add(page));
  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);
  const out = [];
  sorted.forEach((page, index) => {
    if (index && page - sorted[index - 1] > 1) out.push("...");
    out.push(page);
  });
  return out;
}

function scrollToElement(ref) {
  const reduce = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  ref.current?.scrollIntoView({
    behavior: reduce ? "auto" : "smooth",
    block: "start",
  });
}

function Pagination({ page, totalPages, onChange, label }) {
  if (totalPages <= 1) return null;
  const pages = pageWindow(page, totalPages);
  return (
    <nav className="bank-pagination" aria-label={label}>
      <button
        type="button"
        className="bank-page-btn"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Halaman sebelumnya"
      >
        <Icon name="back" size={15} />
        <span>Sebelumnya</span>
      </button>
      <div className="bank-page-numbers">
        {pages.map((item, index) =>
          item === "..." ? (
            <span className="bank-page-ellipsis" key={`ellipsis-${index}`}>
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={
                item === page ? "bank-page-num active" : "bank-page-num"
              }
              onClick={() => onChange(item)}
              aria-current={item === page ? "page" : undefined}
              aria-label={`Halaman ${item}`}
            >
              {item}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        className="bank-page-btn"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="Halaman berikutnya"
      >
        <span>Berikutnya</span>
        <Icon name="arrow" size={15} />
      </button>
    </nav>
  );
}

function FieldValue({ value }) {
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) {
    if (value.every((x) => x === null || typeof x !== "object"))
      return (
        <ul>
          {value.map((x, i) => (
            <li key={i}>{String(x)}</li>
          ))}
        </ul>
      );
    return <pre>{JSON.stringify(value, null, 2)}</pre>;
  }
  if (typeof value === "object")
    return <pre>{JSON.stringify(value, null, 2)}</pre>;
  return <>{String(value)}</>;
}

function MaterialDetail({ item, onClose }) {
  const payload = item.payload ?? {};
  const fields = Object.entries(payload).filter(
    ([key, val]) => !SKIP_FIELDS.has(key) && val !== null && val !== "",
  );
  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="bank-mat-detail">
        <div className="bank-mat-badges">
          <span className="bank-mat-badge">
            {KIND_LABEL[item.kind] ?? item.kind}
          </span>
          {item.section && (
            <span className="bank-mat-badge section">{item.section}</span>
          )}
          {item.testType && (
            <span className="bank-mat-badge">{item.testType}</span>
          )}
        </div>
        {payload.youtube_id && (
          <a
            className="btn secondary small"
            href={`https://youtu.be/${payload.youtube_id}`}
            target="_blank"
            rel="noreferrer"
          >
            Buka video di YouTube
          </a>
        )}
        {fields.map(([key, val]) => (
          <div className="bank-mat-field" key={key}>
            <span className="bank-mat-label">{key.replace(/_/g, " ")}</span>
            <p className="bank-mat-value">
              <FieldValue value={val} />
            </p>
          </div>
        ))}
        {fields.length === 0 && (
          <p className="muted-note">Tidak ada detail tambahan.</p>
        )}
      </div>
    </Modal>
  );
}

function QuestionCard({ item, number, promptId, sectionKey, sectionLabel }) {
  const [expanded, setExpanded] = useState(false);
  const prompt = item.payload?.prompt ?? "Soal belum memiliki teks.";
  const options = item.payload?.options ?? [];
  const audioUrl = item.payload?.audioUrl;
  const detailId = `${promptId}-detail`;
  const wordCount = prompt.trim().split(/\s+/).filter(Boolean).length;
  const metaParts = [];
  if (audioUrl) metaParts.push("Audio");
  else if (
    (sectionKey === "reading" || sectionKey === "written") &&
    wordCount > 12
  )
    metaParts.push(`${wordCount} kata`);
  else if (options.length) metaParts.push(`${options.length} opsi jawaban`);
  else metaParts.push(`${wordCount} kata`);
  metaParts.push("TOEFL ITP");

  return (
    <article
      className={expanded ? "bank-item open" : "bank-item"}
      aria-labelledby={promptId}
    >
      <div className="bank-item-top">
        <div className="bank-item-heading">
          <span className="bank-item-section">{sectionLabel}</span>
          <span className="bank-item-num">#{number}</span>
        </div>
        <button
          type="button"
          className="bank-open-btn"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={detailId}
        >
          {expanded ? "Tutup Soal" : "Buka Soal"}{" "}
          <Icon name="arrow" size={13} />
        </button>
      </div>
      <div className="bank-item-main">
        <h3 className="bank-prompt" id={promptId}>
          {prompt}
        </h3>
        <span className="bank-item-meta">{metaParts.join(" · ")}</span>
      </div>

      {expanded && (
        <div className="bank-item-detail" id={detailId}>
          {audioUrl && (
            <SafeAudio
              className="bank-audio"
              src={audioUrl}
              title="Audio bank soal"
            />
          )}
          {options.length > 0 && (
            <ol className="bank-options">
              {options.map((option, optionIndex) => (
                <li className="bank-option" key={optionIndex}>
                  <span className="bank-letter">
                    {LETTERS[optionIndex] ?? optionIndex + 1}
                  </span>
                  <span>{option}</span>
                </li>
              ))}
            </ol>
          )}
          {!audioUrl && options.length === 0 && (
            <p className="muted-note">Soal ini belum memiliki opsi jawaban.</p>
          )}
        </div>
      )}
    </article>
  );
}

export default function Bank() {
  const [state, setState] = useState("loading");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("soal");
  const [section, setSection] = useState("listening");
  const [page, setPage] = useState(1);
  const [soalQuery, setSoalQuery] = useState("");
  const [courseState, setCourseState] = useState("loading");
  const [courseData, setCourseData] = useState(null);
  const [matKinds, setMatKinds] = useState(null);
  const [matKind, setMatKind] = useState(null);
  const [matItems, setMatItems] = useState([]);
  const [matState, setMatState] = useState("idle");
  const [matError, setMatError] = useState(null);
  const [matQuery, setMatQuery] = useState("");
  const [matPage, setMatPage] = useState(1);
  const [matKindsReload, setMatKindsReload] = useState(0);
  const [matReload, setMatReload] = useState(0);
  const [activeItem, setActiveItem] = useState(null);
  const generation = useRef(0);
  const soalTopRef = useRef(null);
  const matTopRef = useRef(null);

  const load = useCallback(async () => {
    const g = ++generation.current;
    setState("loading");
    setError(null);
    try {
      const result = await api("/bank/slice");
      if (g !== generation.current) return;
      setData(result);
      setState("ready");
    } catch (e) {
      if (g !== generation.current) return;
      if (e.status === 403 && e.code === "NOT_ENROLLED") {
        setState("not-enrolled");
      } else {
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

  useEffect(() => {
    let alive = true;
    api("/courses")
      .then((r) => {
        if (!alive) return;
        setCourseData(r);
        setCourseState("ready");
      })
      .catch(() => {
        if (!alive) return;
        setCourseState("error");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "materi" || matKinds !== null) return;
    let alive = true;
    setMatState("loading");
    setMatError(null);
    api("/bank/materials")
      .then((r) => {
        if (!alive) return;
        setMatKinds(r.kinds ?? []);
        if (r.kinds?.length) setMatKind(r.kinds[0].kind);
        else setMatState("ready");
      })
      .catch((e) => {
        if (!alive) return;
        if (e.status === 403 && e.code === "NOT_ENROLLED")
          setState("not-enrolled");
        else {
          setMatError(e);
          setMatState("error");
        }
      });
    return () => {
      alive = false;
    };
  }, [tab, matKinds, matKindsReload]);

  useEffect(() => {
    if (!matKind) return;
    let alive = true;
    setMatState("loading");
    setMatError(null);
    api(`/bank/materials/${matKind}`)
      .then((r) => {
        if (!alive) return;
        setMatItems(r.items ?? []);
        setMatState("ready");
      })
      .catch((e) => {
        if (!alive) return;
        setMatError(e);
        setMatState("error");
      });
    return () => {
      alive = false;
    };
  }, [matKind, matReload]);

  useEffect(() => {
    setPage(1);
  }, [section, soalQuery]);

  useEffect(() => {
    setMatPage(1);
  }, [matKind, matQuery]);

  const subjects = data?.subjects ?? {};
  const activeSection =
    SECTIONS.find((item) => item.key === section) ?? SECTIONS[0];
  const sectionItems = subjects[activeSection.key] ?? [];
  const filteredSoalItems = useMemo(() => {
    const query = soalQuery.trim().toLowerCase();
    if (!query) return sectionItems;
    return sectionItems.filter((item) => {
      const payload = item.payload ?? {};
      const text = [
        payload.prompt,
        ...(Array.isArray(payload.options) ? payload.options : []),
      ]
        .filter((value) => typeof value === "string")
        .join(" ")
        .toLowerCase();
      return text.includes(query);
    });
  }, [sectionItems, soalQuery]);

  const filteredMatItems = useMemo(() => {
    const query = matQuery.trim().toLowerCase();
    if (!query) return matItems;
    return matItems.filter((item) => {
      const text = [
        item.title,
        item.section,
        KIND_LABEL[item.kind] ?? item.kind,
        materialSummary(item.payload),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(query);
    });
  }, [matItems, matQuery]);

  if (state === "loading")
    return (
      <div className="bank bank-modern">
        <Spinner label="Memuat bank soal…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="bank bank-modern">
        <ErrorBox error={error} retry={load} />
      </div>
    );

  const total = SECTIONS.reduce(
    (sum, item) => sum + (subjects[item.key]?.length ?? 0),
    0,
  );
  const totalMateri = (matKinds ?? []).reduce((sum, k) => sum + k.count, 0);
  const activeSubjectCount = SECTIONS.filter(
    (item) => (subjects[item.key]?.length ?? 0) > 0,
  ).length;
  const allCourses = courseData?.courses ?? [];
  const preferredCourses = PREFERRED_TRACK_IDS.map((id) =>
    allCourses.find((course) => course.id === id),
  ).filter(Boolean);
  const trackCourses = preferredCourses.length
    ? preferredCourses
    : allCourses.slice(0, 3);

  const hero = (
    <header className="bank-head">
      <div className="bank-head-main">
        <span className="bank-head-eyebrow">
          <Icon name="practice" size={13} /> BANK SOAL &amp; MATERI
        </span>
        <h1>Bank Soal Mingguan</h1>
        <p className="bank-head-sub">
          Latihan soal terstruktur dan materi belajar mandiri untuk persiapan
          TOEFL ITP-mu.
        </p>
        {state === "ready" && data?.rotationWeek != null && (
          <span className="bank-week-pill">
            Pekan #{data.rotationWeek} · {total} Soal Aktif
          </span>
        )}
      </div>
      <div className="bank-head-side">
        {state === "ready" && (
          <div className="bank-tabs-seg" role="tablist" aria-label="Jenis bank">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "soal"}
              className={tab === "soal" ? "active" : ""}
              onClick={() => setTab("soal")}
            >
              <Icon name="practice" size={14} />
              <span>Bank Soal</span>
              <span className="bank-tab-count">{total}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "materi"}
              className={tab === "materi" ? "active" : ""}
              onClick={() => setTab("materi")}
            >
              <Icon name="book" size={14} />
              <span>Bank Materi</span>
              {matKinds && (
                <span className="bank-tab-count">{totalMateri}</span>
              )}
            </button>
          </div>
        )}
        <nav className="bank-breadcrumb" aria-label="Breadcrumb">
          <a href="#/learn">
            <Icon name="home" size={14} /> Dashboard
          </a>
          <span className="bank-breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <span aria-current="page">Bank Soal &amp; Jalur</span>
        </nav>
      </div>
    </header>
  );

  if (state === "not-enrolled")
    return (
      <div className="bank bank-modern">
        {hero}
        <section className="bank-enrolled-card">
          <Mascot
            size={156}
            variant="mikir"
            speech="Bank soal menunggu kamu!"
            tips={[
              "Bank soal menunggu kamu!",
              "Latih sedikit demi sedikit, ya.",
              "Aku temani sampai kamu siap.",
            ]}
          />
          <h2>Bank soal menunggu kamu</h2>
          <p>Bank materi tersedia setelah kamu terdaftar di cycle.</p>
          <a className="btn secondary" href="#/learn">
            Kembali ke belajar
          </a>
        </section>
      </div>
    );

  const soalTotal = filteredSoalItems.length;
  const soalTotalPages = Math.max(1, Math.ceil(soalTotal / SOAL_PAGE_SIZE));
  const safePage = Math.min(page, soalTotalPages);
  const pagedItems = filteredSoalItems.slice(
    (safePage - 1) * SOAL_PAGE_SIZE,
    safePage * SOAL_PAGE_SIZE,
  );
  const soalStart = soalTotal ? (safePage - 1) * SOAL_PAGE_SIZE + 1 : 0;
  const soalEnd = Math.min(safePage * SOAL_PAGE_SIZE, soalTotal);

  const matTotal = filteredMatItems.length;
  const matTotalPages = Math.max(1, Math.ceil(matTotal / MAT_PAGE_SIZE));
  const safeMatPage = Math.min(matPage, matTotalPages);
  const pagedMatItems = filteredMatItems.slice(
    (safeMatPage - 1) * MAT_PAGE_SIZE,
    safeMatPage * MAT_PAGE_SIZE,
  );
  const matStart = matTotal ? (safeMatPage - 1) * MAT_PAGE_SIZE + 1 : 0;
  const matEnd = Math.min(safeMatPage * MAT_PAGE_SIZE, matTotal);

  return (
    <div className="bank bank-modern">
      {hero}

      {tab === "soal" && (
        <>
          <section className="bank-quick" aria-labelledby="bank-quick-title">
            <div className="bank-quick-copy">
              <div className="bank-quick-title-row">
                <span className="bank-quick-icon" aria-hidden="true">
                  <Icon name="practice" size={17} />
                </span>
                <h2 id="bank-quick-title">Kuis Cepat Campuran</h2>
              </div>
              <p>
                Latih kecepatan ala kuis interaktif dari{" "}
                {activeSubjectCount || 4} materi TOEFL ITP.
              </p>
            </div>
            <div className="bank-quick-actions">
              <div
                className="bank-quick-counts"
                aria-label="Pilihan jumlah soal"
              >
                {QUICK_COUNTS.map((count) => (
                  <span
                    key={count}
                    className={
                      count === QUICK_COUNTS[0]
                        ? "bank-quick-count active"
                        : "bank-quick-count"
                    }
                  >
                    {count} Soal
                  </span>
                ))}
              </div>
              <a className="bank-quick-cta" href="#/quiz-session">
                Mulai Kuis Cepat <Icon name="arrow" size={15} />
              </a>
            </div>
          </section>

          <div className="bank-soal-toolbar">
            <div
              className="bank-subject-tabs"
              role="tablist"
              aria-label="Bagian bank soal"
            >
              {SECTIONS.map(({ key, label, shortLabel }) => {
                const count = subjects[key]?.length ?? 0;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={section === key}
                    aria-label={`${label} (${count})`}
                    className={
                      section === key
                        ? "bank-subject-tab active"
                        : "bank-subject-tab"
                    }
                    onClick={() => setSection(key)}
                  >
                    <strong>{shortLabel}</strong>
                    <small>({count})</small>
                  </button>
                );
              })}
            </div>
            <div className="bank-search bank-soal-search">
              <Icon name="search" size={15} />
              <input
                type="text"
                value={soalQuery}
                onChange={(event) => setSoalQuery(event.target.value)}
                placeholder="Cari soal…"
                aria-label="Cari soal"
              />
              {soalQuery && (
                <button
                  type="button"
                  className="bank-search-clear"
                  aria-label="Hapus pencarian soal"
                  onClick={() => setSoalQuery("")}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          </div>

          <section
            className="bank-panel"
            role="tabpanel"
            aria-label={activeSection.label}
            ref={soalTopRef}
          >
            <p className="bank-sr-only" aria-live="polite">
              Menampilkan {soalStart}–{soalEnd} dari {soalTotal} soal
            </p>
            {soalTotal === 0 ? (
              <EmptyState
                compact
                title={
                  soalQuery.trim() ? "Soal tidak ditemukan" : "Belum ada soal"
                }
                hint={
                  soalQuery.trim()
                    ? "Coba kata kunci lain atau pilih bagian lain."
                    : "Bank mapel ini masih kosong."
                }
              />
            ) : (
              <>
                <ol className="bank-items">
                  {pagedItems.map((item, index) => {
                    const number = (safePage - 1) * SOAL_PAGE_SIZE + index + 1;
                    const promptId = `bank-${activeSection.key}-${number}`;
                    return (
                      <li key={item.id ?? number}>
                        <QuestionCard
                          item={item}
                          number={number}
                          promptId={promptId}
                          sectionKey={activeSection.key}
                          sectionLabel={activeSection.shortLabel}
                        />
                      </li>
                    );
                  })}
                </ol>
                <Pagination
                  page={safePage}
                  totalPages={soalTotalPages}
                  onChange={(next) => {
                    setPage(next);
                    requestAnimationFrame(() => scrollToElement(soalTopRef));
                  }}
                  label="Navigasi halaman soal"
                />
              </>
            )}
          </section>

          <section className="bank-tracks" aria-labelledby="bank-tracks-title">
            <h2 id="bank-tracks-title">Jalur Tersedia</h2>
            {courseState === "ready" && trackCourses.length > 0 ? (
              <div className="bank-tracks-grid">
                {trackCourses.map((course) => {
                  const active = courseData?.selectedCourseId === course.id;
                  const planned = course.availability === "planned";
                  const lessonCount = course.lessonCount ?? 0;
                  const completedLessons = course.completedLessons ?? 0;
                  const pct = lessonCount
                    ? Math.round((completedLessons / lessonCount) * 100)
                    : 0;
                  return (
                    <article
                      key={course.id}
                      className={active ? "bank-track active" : "bank-track"}
                    >
                      <div className="bank-track-top">
                        <h3>{course.name}</h3>
                        {active ? (
                          <span className="bank-track-status">Aktif</span>
                        ) : (
                          <a
                            className="bank-track-switch"
                            href="#/courses"
                            aria-label={`Ganti jalur ke ${course.name}`}
                          >
                            Ganti Jalur
                          </a>
                        )}
                      </div>
                      {active ? (
                        <div className="bank-track-progress-row">
                          <span className="bank-track-pct">{pct}% Selesai</span>
                          <div
                            className="bank-track-bar"
                            role="progressbar"
                            aria-label={`Progress ${course.name}`}
                            aria-valuemin={0}
                            aria-valuemax={lessonCount}
                            aria-valuenow={Math.min(
                              completedLessons,
                              lessonCount,
                            )}
                          >
                            <span style={{ width: `${pct}%` }} />
                          </div>
                          <span className="bank-track-modules">
                            {completedLessons}/{lessonCount} Modul
                          </span>
                        </div>
                      ) : (
                        <div className="bank-track-foot">
                          <span className="bank-track-preview">
                            {planned ? "Belum tersedia" : "Pratinjau"}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : courseState === "loading" || courseState === "idle" ? (
              <p className="bank-tracks-note">Memuat jalur…</p>
            ) : courseState === "error" ? (
              <p className="bank-tracks-note">
                Daftar jalur belum bisa dimuat.{" "}
                <a href="#/courses">Buka halaman Jalur</a>
              </p>
            ) : (
              <p className="bank-tracks-note">
                Belum ada jalur tersedia.{" "}
                <a href="#/courses">Buka halaman Jalur</a>
              </p>
            )}
          </section>
        </>
      )}

      {tab === "materi" && (
        <>
          {(matKinds === null && matState !== "error") ||
          (matState === "loading" && !matItems.length) ? (
            <Spinner label="Memuat bank materi…" />
          ) : matState === "error" ? (
            <ErrorBox
              error={matError}
              retry={() => {
                if (matKinds === null) {
                  setMatKinds(null);
                  setMatKind(null);
                  setMatKindsReload((value) => value + 1);
                } else {
                  setMatItems([]);
                  setMatReload((value) => value + 1);
                }
              }}
            />
          ) : matKinds && matKinds.length === 0 ? (
            <EmptyState
              title="Belum ada materi"
              hint="Admin belum mengimpor bank materi."
            />
          ) : (
            <>
              <div className="bank-materi-controls" ref={matTopRef}>
                <div className="bank-materi-head">
                  <div className="bank-materi-title">
                    <span className="bank-materi-eyebrow">
                      <Icon name="book" size={13} /> MATERI BELAJAR MANDIRI
                    </span>
                    <p className="bank-rotation">
                      Materi belajar mandiri dari kurikulum (semua topik)
                    </p>
                  </div>
                  <span className="bank-result-count">
                    {matQuery.trim()
                      ? `${matTotal} hasil untuk “${matQuery.trim()}”`
                      : `Menampilkan ${matStart}–${matEnd} dari ${matTotal} materi`}
                  </span>
                </div>

                <div
                  className="bank-kind-tabs"
                  role="tablist"
                  aria-label="Jenis materi"
                >
                  {(matKinds ?? []).map((k) => (
                    <button
                      key={k.kind}
                      role="tab"
                      aria-selected={matKind === k.kind}
                      className={matKind === k.kind ? "active" : ""}
                      onClick={() => {
                        setMatKind(k.kind);
                        setMatQuery("");
                        setMatPage(1);
                      }}
                    >
                      {KIND_LABEL[k.kind] ?? k.kind}
                      <span>{k.count}</span>
                    </button>
                  ))}
                </div>

                <div className="bank-toolbar">
                  <div className="bank-search">
                    <Icon name="search" size={15} />
                    <input
                      type="text"
                      value={matQuery}
                      onChange={(event) => setMatQuery(event.target.value)}
                      placeholder="Cari judul materi, topik, atau kata kunci…"
                      aria-label="Cari materi"
                    />
                    {matQuery && (
                      <button
                        type="button"
                        className="bank-search-clear"
                        aria-label="Hapus pencarian"
                        onClick={() => setMatQuery("")}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {matState === "loading" ? (
                <Spinner label="Memuat materi…" />
              ) : matTotal === 0 ? (
                <EmptyState
                  compact
                  title={
                    matQuery.trim()
                      ? "Materi tidak ditemukan"
                      : "Belum ada materi"
                  }
                  hint={
                    matQuery.trim()
                      ? "Coba kata kunci lain atau pilih jenis materi lain."
                      : "Pilih jenis materi lain."
                  }
                />
              ) : (
                <>
                  <div className="bank-mat-grid">
                    {pagedMatItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="bank-mat-card"
                        onClick={() => setActiveItem(item)}
                      >
                        <div className="bank-mat-badges">
                          <span className="bank-mat-badge">
                            {KIND_LABEL[item.kind] ?? item.kind}
                          </span>
                          {item.section && (
                            <span className="bank-mat-badge section">
                              {item.section}
                            </span>
                          )}
                        </div>
                        <h3 className="bank-mat-title">{item.title}</h3>
                        <p className="bank-mat-summary">
                          {materialSummary(item.payload) ||
                            "Klik untuk melihat detail."}
                        </p>
                        <span className="bank-mat-more">
                          Lihat detail <Icon name="arrow" size={14} />
                        </span>
                      </button>
                    ))}
                  </div>
                  <Pagination
                    page={safeMatPage}
                    totalPages={matTotalPages}
                    onChange={(next) => {
                      setMatPage(next);
                      requestAnimationFrame(() => scrollToElement(matTopRef));
                    }}
                    label="Navigasi halaman materi"
                  />
                </>
              )}
            </>
          )}
        </>
      )}

      {activeItem && (
        <MaterialDetail item={activeItem} onClose={() => setActiveItem(null)} />
      )}
    </div>
  );
}

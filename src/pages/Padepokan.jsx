import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox, Mascot } from "../components/UI";
import EmptyState from "../components/EmptyState";
import { formatDate, formatDateTime } from "../format";
import "../program.css";
import "../padepokan.css";
import "../osee.css";
import { SafeAudio, SafeVideo } from "../components/SafeMedia";

const FALLBACK_TITLES = {
  0: "Pre-Test",
  1: "Live Briefing & Laporan Diagnostik",
  2: "Listening & Structure",
  3: "Written & Mentor Check-up",
  4: "Latihan Terpadu",
  5: "Simulasi & Pemantapan",
  6: "Review & Mentor Check-up",
  7: "Post-Test & Sertifikat",
};

const DAY_STATUS_LABEL = {
  past: "Selesai",
  current: "Hari ini",
  upcoming: "Akan datang",
};

function scoreOf(attempt) {
  if (attempt === null || attempt === undefined) return null;
  if (typeof attempt === "number") return attempt;
  const value =
    attempt.totalScore ?? attempt.total_score ?? attempt.total ?? attempt.score;
  return value === undefined ? null : value;
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function parseSubtopics(raw) {
  if (!raw) return [];
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          return [
            item.name ?? item.topic ?? item.key ?? item.label ?? "",
            formatValue(item.score ?? item.value ?? item.total ?? ""),
          ];
        }
        return [String(item), ""];
      })
      .filter(([key]) => key !== "");
  }
  if (value && typeof value === "object") return Object.entries(value);
  return [];
}

function subtopicsOf(attempt) {
  if (!attempt || typeof attempt === "number") return [];
  return parseSubtopics(
    attempt.subtopics ?? attempt.subTopics ?? attempt.sub_topic_scores,
  );
}

function parseDeltaSubtopics(raw) {
  if (!raw) return [];
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          return [
            item.name ?? item.topic ?? item.key ?? item.label ?? "",
            item.delta ?? item.diff ?? item.value ?? "",
          ];
        }
        return [String(item), ""];
      })
      .filter(([key]) => key !== "");
  }
  if (value && typeof value === "object") {
    return Object.entries(value).map(([key, item]) => [
      key,
      item && typeof item === "object"
        ? (item.delta ?? item.diff ?? item.value ?? JSON.stringify(item))
        : item,
    ]);
  }
  return [];
}

function weakTopicsOf(attempt, diagnostic) {
  const top = diagnostic?.weakTopics;
  if (Array.isArray(top) && top.length) return top;
  const own = attempt?.weakTopics ?? attempt?.weak_topics;
  if (Array.isArray(own)) return own;
  if (typeof own === "string" && own.trim()) return [own];
  return [];
}

function weakLabel(item) {
  if (item === null || item === undefined) return "";
  if (typeof item === "string" || typeof item === "number") return String(item);
  return (
    item.topic ??
    item.name ??
    item.label ??
    item.title ??
    item.id ??
    JSON.stringify(item)
  );
}

function formatWhen(value) {
  return formatDateTime(value);
}

function formatDelta(value) {
  if (typeof value === "number") return `${value > 0 ? "+" : ""}${value}`;
  return formatValue(value);
}

function prerequisiteText(prereq, hari) {
  if (prereq && typeof prereq === "object") {
    if (prereq.type === "time" && prereq.date)
      return `Materi Hari ${hari} terbuka pada ${formatDate(prereq.date)}.`;
    if (prereq.type === "completion") {
      if (prereq.requires === "pre_test")
        return "Selesaikan Pre-Test di Hari 0 terlebih dahulu.";
      if (prereq.day !== null && prereq.day !== undefined)
        return `Selesaikan semua materi Hari ${prereq.day} terlebih dahulu.`;
    }
  }
  if (hari === 2) return "Selesaikan Pre-Test di Hari 0 terlebih dahulu.";
  return `Selesaikan semua materi Hari ${hari - 1} terlebih dahulu.`;
}

function quizHref(href) {
  if (!href) return "#/quiz-session";
  if (String(href).startsWith("#")) return String(href);
  const path = String(href);
  return path.startsWith("/") ? `#${path}` : `#/${path}`;
}

const NODE_ICONS = {
  listening: "eye",
  structure: "practice",
  written: "guide",
  additional: "book",
  roblox: "flag",
};

function nodeStatusLabel(status) {
  const labels = {
    available: "Tersedia",
    completed: "Selesai",
    in_progress: "Sedang dikerjakan",
    locked: "Terkunci",
    upcoming: "Akan datang",
  };
  return labels[status] || status;
}

function DiagnosticStatus({ diagnostic, attemptKey, label }) {
  const attempt = diagnostic?.[attemptKey];
  const weakTopics = weakTopicsOf(attempt, diagnostic);
  if (attempt) {
    return (
      <div className="pd-status-box">
        <div className="pd-status-row">
          <span>Skor total {label}</span>
          <strong>{formatValue(scoreOf(attempt))}</strong>
        </div>
        {weakTopics.length > 0 && (
          <div>
            <span className="pd-label">Topik lemah</span>
            <div className="pd-chips">
              {weakTopics.map((item, index) => (
                <span className="chip expired" key={index}>
                  {weakLabel(item)}
                </span>
              ))}
            </div>
          </div>
        )}
        {diagnostic?.pending && (
          <p className="pd-msg info">
            Sebagian hasil diagnostik masih diproses.
          </p>
        )}
      </div>
    );
  }
  return (
    <p className="pd-muted">
      {diagnostic?.pending
        ? `Hasil ${label} masih diproses. Coba buka lagi nanti.`
        : `Hasil ${label} belum tersedia.`}
    </p>
  );
}

function PrePostTestCard({ kind, diagnostic }) {
  const isPre = kind === "pre";
  const endpoint = isPre
    ? "/blueprint/pre-test/launch"
    : "/blueprint/post-test/launch";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function launch() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api(endpoint);
      if (!result?.url) throw new Error("Tautan tes tidak tersedia.");
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pd-card pd-card-accent">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">{isPre ? "HARI 0" : "HARI 7"}</span>
          <h2>{isPre ? "Pre-Test" : "Post-Test"}</h2>
        </div>
        <span className="pd-badge info">
          <Icon name="target" size={14} /> Diagnostik
        </span>
      </div>
      <p className="pd-muted">
        {isPre
          ? "Ukur kemampuan awalmu supaya materi Padepokan bisa disesuaikan dengan kebutuhanmu."
          : "Ukur perkembanganmu setelah 7 hari belajar intensif. Hasilnya dibandingkan dengan Pre-Test."}
      </p>
      <div className="pd-actions">
        <button
          type="button"
          className="btn primary small"
          onClick={launch}
          disabled={busy}
        >
          <Icon name="arrow" size={16} />
          {busy
            ? "Menyiapkan tes…"
            : isPre
              ? "Mulai Pre-Test"
              : "Mulai Post-Test"}
        </button>
      </div>
      {error && <p className="pd-msg err">{error.message}</p>}
      <DiagnosticStatus
        diagnostic={diagnostic}
        attemptKey={isPre ? "pre_test" : "post_test"}
        label={isPre ? "Pre-Test" : "Post-Test"}
      />
    </section>
  );
}

function DiagnosticReport({ diagnostic }) {
  const attempt = diagnostic?.pre_test;
  if (!attempt) {
    return (
      <section className="pd-card">
        <div className="pd-card-head">
          <div>
            <span className="eyebrow">HARI 1</span>
            <h2>Laporan Diagnostik</h2>
          </div>
          <span className="pd-badge info">
            <Icon name="guide" size={14} /> Diagnostik
          </span>
        </div>
        <p className="pd-muted">
          {diagnostic?.pending
            ? "Laporan diagnostik masih diproses. Coba buka lagi nanti."
            : "Laporan diagnostik belum tersedia. Selesaikan Pre-Test di Hari 0 untuk melihat hasilnya."}
        </p>
      </section>
    );
  }
  const subtopics = subtopicsOf(attempt);
  const weakTopics = weakTopicsOf(attempt, diagnostic);
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">HARI 1</span>
          <h2>Laporan Diagnostik</h2>
        </div>
        <span className="pd-badge ok">
          <Icon name="check" size={14} /> Pre-Test selesai
        </span>
      </div>
      <div className="pd-grid">
        <div className="pd-stat">
          <span>Skor total</span>
          <strong>{formatValue(scoreOf(attempt))}</strong>
        </div>
        <div className="pd-stat">
          <span>Topik lemah</span>
          <strong>{weakTopics.length}</strong>
        </div>
      </div>
      {subtopics.length > 0 && (
        <div>
          <span className="pd-label">Rincian subtopik</span>
          <dl className="pd-subtopics">
            {subtopics.map(([key, value], index) => (
              <div key={`${key}-${index}`}>
                <dt>{key}</dt>
                <dd>{formatValue(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {weakTopics.length > 0 && (
        <div>
          <span className="pd-label">Topik lemah</span>
          <div className="pd-chips">
            {weakTopics.map((item, index) => (
              <span className="chip expired" key={index}>
                {weakLabel(item)}
              </span>
            ))}
          </div>
        </div>
      )}
      {diagnostic?.pending && (
        <p className="pd-msg info">Sebagian hasil diagnostik masih diproses.</p>
      )}
    </section>
  );
}

function AdditionalMaterials({ items }) {
  const list = Array.isArray(items) ? items : [];
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">HARI 1</span>
          <h2>Materi Tambahan</h2>
        </div>
        <span className="pd-badge">
          <Icon name="book" size={14} /> {list.length} materi
        </span>
      </div>
      {list.length === 0 ? (
        <p className="pd-muted">
          Belum ada materi tambahan yang terbuka untukmu.
        </p>
      ) : (
        <ul className="pd-materials">
          {list.map((material, index) => (
            <li key={material.id ?? index}>
              <div className="pd-material-head">
                <strong>{material.title || "Materi tambahan"}</strong>
                <span className="pd-chips">
                  {material.kind && (
                    <span className="chip active">{material.kind}</span>
                  )}
                  {material.section && (
                    <span className="chip">{material.section}</span>
                  )}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionJoin({ session }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  async function join() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setUnavailable(false);
    try {
      const result = await api(`/blueprint/sessions/${session.id}/join`, {
        method: "POST",
        body: {},
      });
      if (!result?.joinUrl) throw new Error("Tautan sesi belum tersedia.");
      window.open(result.joinUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      if (e.status === 409 || e.code === "UNAVAILABLE") setUnavailable(true);
      else setError(e);
    } finally {
      setBusy(false);
    }
  }

  const label =
    session.kind === "mentor_checkup" ? "Mentor Check-up" : "Live Briefing";
  const when = session.scheduledAt
    ? formatWhen(session.scheduledAt)
    : session.startedAt
      ? formatWhen(session.startedAt)
      : "Jadwal menyusul";
  return (
    <div className="pd-session">
      <div className="pd-row">
        <div className="pd-row-main">
          <strong className="pd-row-title">{label}</strong>
          <span className="pd-row-meta">
            {when}
            {session.provider ? ` · ${session.provider}` : ""}
          </span>
          {session.joined && (
            <span className="pd-chips">
              <span className="pd-chip ok">
                <Icon name="check" size={11} /> Sudah gabung
              </span>
            </span>
          )}
        </div>
        <div className="pd-row-action">
          <button
            type="button"
            className="pd-btn-outline"
            onClick={join}
            disabled={busy}
          >
            {busy
              ? "Menyambungkan…"
              : session.joined
                ? "Gabung lagi"
                : "Gabung Meet"}
          </button>
        </div>
      </div>
      {unavailable && (
        <p className="pd-msg err">
          Sesi belum tersedia. Coba lagi saat jadwal dimulai.
        </p>
      )}
      {error && <p className="pd-msg err">{error.message}</p>}
    </div>
  );
}

function LiveBriefing({ sessions }) {
  const list = sessions.filter((session) => session.kind === "live_briefing");
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">HARI 1</span>
          <h2>Live Briefing</h2>
        </div>
        <span className="pd-badge info">
          <Icon name="eye" size={14} /> Sesi langsung
        </span>
      </div>
      {list.length === 0 ? (
        <p className="pd-muted">
          Jadwal Live Briefing belum tersedia. Coba buka lagi nanti.
        </p>
      ) : (
        <div className="pd-session-list">
          {list.map((session) => (
            <SessionJoin session={session} key={session.id} />
          ))}
        </div>
      )}
    </section>
  );
}

function MentorCheckup({ hari, sessions }) {
  const list = sessions.filter(
    (session) =>
      session.kind === "mentor_checkup" && Number(session.day) === hari,
  );
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">HARI {hari}</span>
          <h2>Mentor Check-up</h2>
        </div>
        <span className="pd-badge info">
          <Icon name="user" size={14} /> Konsultasi
        </span>
      </div>
      {list.length === 0 ? (
        <p className="pd-muted">
          Jadwal mentor check-up untuk Hari {hari} belum tersedia.
        </p>
      ) : (
        <div className="pd-session-list">
          {list.map((session) => (
            <SessionJoin session={session} key={session.id} />
          ))}
        </div>
      )}
    </section>
  );
}

function ComparisonSection({ state, onRetry }) {
  if (state.status === "loading")
    return (
      <section className="pd-card">
        <Spinner label="Memuat perbandingan…" />
      </section>
    );
  if (state.status === "error")
    return (
      <section className="pd-card">
        <ErrorBox error={state.error} retry={onRetry} />
      </section>
    );
  if (!state.data) return null;
  const { pre, post, missingBaseline, pending, deltas } = state.data;
  const deltaSubtopics = parseDeltaSubtopics(deltas?.subtopics);
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">HARI 7</span>
          <h2>Perbandingan Pre-Test vs Post-Test</h2>
        </div>
        <span className="pd-badge info">
          <Icon name="practice" size={14} /> Perkembangan
        </span>
      </div>
      {missingBaseline && (
        <p className="pd-msg err">
          Baseline Pre-Test belum tersedia, jadi perbandingan belum bisa
          dihitung.
        </p>
      )}
      {pending && (
        <p className="pd-msg info">
          Hasil Post-Test masih diproses. Coba buka lagi nanti.
        </p>
      )}
      <div className="pd-grid">
        <div className="pd-stat">
          <span>Skor Pre-Test</span>
          <strong>{pre ? formatValue(scoreOf(pre)) : "—"}</strong>
        </div>
        <div className="pd-stat">
          <span>Skor Post-Test</span>
          <strong>{post ? formatValue(scoreOf(post)) : "—"}</strong>
        </div>
        <div className="pd-stat pd-stat-delta">
          <span>Selisih total</span>
          <strong>
            {deltas && deltas.total !== null && deltas.total !== undefined
              ? formatDelta(deltas.total)
              : "—"}
          </strong>
        </div>
      </div>
      {deltaSubtopics.length > 0 && (
        <div>
          <span className="pd-label">Selisih subtopik</span>
          <dl className="pd-subtopics">
            {deltaSubtopics.map(([key, value], index) => (
              <div key={`${key}-${index}`}>
                <dt>{key}</dt>
                <dd>{formatDelta(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function CertificateSection({ state, onRetry }) {
  if (state.status === "loading")
    return (
      <section className="pd-card">
        <Spinner label="Memuat sertifikat…" />
      </section>
    );
  if (state.status === "error")
    return (
      <section className="pd-card">
        <ErrorBox error={state.error} retry={onRetry} />
      </section>
    );
  if (!state.data) return null;
  const { issued, certificate, progress } = state.data;
  const percent = Math.max(0, Math.min(100, Number(progress?.percent ?? 0)));
  const completed = progress?.completed ?? 0;
  const total = progress?.total ?? 0;
  if (issued && certificate) {
    return (
      <section className="pd-card pd-certificate">
        <div className="pd-card-head">
          <div>
            <span className="eyebrow">SERTIFIKAT</span>
            <h2>Sertifikat Padepokan</h2>
          </div>
          <span className="pd-badge ok">
            <Icon name="trophy" size={14} /> Terbit
          </span>
        </div>
        <p className="pd-cert-name">{certificate.studentName || "Murid"}</p>
        <dl className="pd-subtopics">
          {certificate.cycleId && (
            <div>
              <dt>Cycle</dt>
              <dd>{certificate.cycleId}</dd>
            </div>
          )}
          {certificate.day1Date && (
            <div>
              <dt>Hari 1</dt>
              <dd>{formatDate(certificate.day1Date)}</dd>
            </div>
          )}
          {certificate.issuedAt && (
            <div>
              <dt>Diterbitkan</dt>
              <dd>{formatDate(certificate.issuedAt)}</dd>
            </div>
          )}
        </dl>
        <p className="pd-muted">
          Progres {percent}% · {completed}/{total} materi selesai
        </p>
      </section>
    );
  }
  return (
    <section className="pd-card">
      <div className="pd-card-head">
        <div>
          <span className="eyebrow">SERTIFIKAT</span>
          <h2>Sertifikat Padepokan</h2>
        </div>
        <span className="pd-badge">
          <Icon name="lock" size={14} /> Belum terbit
        </span>
      </div>
      <div
        className="pd-progress"
        role="progressbar"
        aria-label="Progres kelulusan Padepokan"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="pd-muted">
        Progres {percent}% · {completed}/{total} materi selesai
      </p>
      <p className="pd-muted">
        Sertifikat akan terbit otomatis setelah semua materi Padepokan selesai.
      </p>
    </section>
  );
}

function VideoPart({ video }) {
  const url = video.youtubeId
    ? `https://youtu.be/${video.youtubeId}`
    : video.url;
  return (
    <div className="pd-part">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="eye" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Video</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>{video.title || "Materi video"}</span>
        </div>
      </div>
      <SafeVideo src={url} title={video.title} />
    </div>
  );
}

function ReadingPart({ reading }) {
  const body = String(reading.body || "");
  const [open, setOpen] = useState(false);
  const limit = 280;
  const canCollapse = body.length > limit;
  const shown =
    open || !canCollapse ? body : `${body.slice(0, limit).trimEnd()}…`;
  return (
    <div className="pd-part">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="book" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Teks</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>{reading.title || "Materi bacaan"}</span>
        </div>
      </div>
      <div className="pd-reading-body">{shown}</div>
      {canCollapse && (
        <button
          type="button"
          className="pd-toggle"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Tutup bacaan" : "Baca selengkapnya"}
        </button>
      )}
    </div>
  );
}

function AudioPart({ audio }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pd-part">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="practice" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Audio</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>{audio.title || "Materi listening"}</span>
        </div>
      </div>
      <SafeAudio
        src={audio.audioUrl}
        title={audio.title}
        className="pd-audio"
      />
      {audio.transcript && audio.transcriptToggle !== false && (
        <>
          <button
            type="button"
            className="pd-toggle"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Sembunyikan transkrip" : "Tampilkan transkrip"}
          </button>
          {open && <div className="pd-transcript">{audio.transcript}</div>}
        </>
      )}
    </div>
  );
}

function QuizRow({ hari, node }) {
  const quiz = node.parts?.quiz;
  if (!quiz) return null;
  const label = node.displayTitle || node.title || quiz.subject || "Harian";
  const locked = node.status === "locked";
  const subject = quiz.subject || "all";
  const href = `#/quiz-session/${subject}/${hari}`;
  return (
    <div className={`pd-row pd-quiz-row ${locked ? "is-locked" : ""}`}>
      <div className="pd-row-main">
        <strong className="pd-row-title">
          Kuis {label} Hari {hari}
        </strong>
        <span className="pd-row-meta">
          {quiz.questionCount ?? 0} soal · Mini-quiz
          {locked ? " · selesaikan kurikulum sebelumnya" : ""}
        </span>
      </div>
      <div className="pd-row-action">
        {locked ? (
          <span className="pd-chip muted">
            <Icon name="lock" size={11} /> Terkunci
          </span>
        ) : quiz.canStart === false ? (
          <span className="pd-chip muted">Bank belum cukup</span>
        ) : (
          <a className="pd-btn-orange pd-btn-sm" href={href}>
            Mulai Kuis
          </a>
        )}
      </div>
    </div>
  );
}

function PersonalizedPart({ items, hari }) {
  const list = Array.isArray(items) ? items : [];
  return (
    <div className="pd-part pd-personalized">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="target" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Kurikulum 4</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>Soal personalized untukmu</span>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="pd-muted">
          Guru belum menambahkan soal personalized untukmu.
        </p>
      ) : (
        <>
          <ol className="pd-personalized-list">
            {list.map((item, index) => (
              <li key={item.id ?? item.questionId ?? index}>
                <span className="pd-personalized-num">{index + 1}</span>
                <div>
                  <strong>{item.prompt || "Soal latihan"}</strong>
                  <span className="pd-muted">
                    {item.subject ? `${item.subject} · ` : ""}
                    {Array.isArray(item.options)
                      ? `${item.options.length} pilihan`
                      : "Soal"}
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <a
            className="pd-btn-orange pd-btn-sm"
            href={`#/quiz-session/personalized/${hari}`}
          >
            Kerjakan Kurikulum 4 <Icon name="arrow" size={13} />
          </a>
        </>
      )}
    </div>
  );
}

function DailyProgressCard({ daily, loading }) {
  if (!daily)
    return (
      <section className="osee-daily">
        <div className="osee-daily-head">
          <h2>Daily Learning Progress</h2>
          <span className="osee-daily-badge">Target 180 menit</span>
        </div>
        <p className="pd-muted">
          {loading ? "Menghitung progres hari ini…" : "Progres belum tersedia."}
        </p>
      </section>
    );
  const percent = Math.min(
    100,
    Math.round((daily.minutes / daily.targetMinutes) * 100),
  );
  const statusText = {
    completed: "Completed",
    in_progress: "In Progress",
    locked: "Locked",
  };
  return (
    <section className="osee-daily" aria-label="Daily Learning Progress">
      <div className="osee-daily-head">
        <div>
          <span className="eyebrow">DAILY LEARNING PROGRESS</span>
          <h2>Target harian 180 menit</h2>
        </div>
        <span className={`osee-daily-badge ${daily.complete ? "ok" : ""}`}>
          {daily.minutes} / {daily.targetMinutes} menit
        </span>
      </div>
      <div
        className="osee-daily-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={daily.targetMinutes}
        aria-valuenow={daily.minutes}
        aria-label="Progres belajar harian"
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="osee-daily-grid">
        {daily.curricula.map((item) => (
          <div
            key={item.key}
            className={`osee-curriculum ${item.status}`}
          >
            <span className="osee-curriculum-num">C{item.curriculum}</span>
            <div className="osee-curriculum-main">
              <strong>{item.label || item.key}</strong>
              <span>
                {item.minutes} menit · {statusText[item.status] || item.status}
              </span>
            </div>
            <span className={`pd-chip ${item.completed ? "ok" : item.status === "locked" ? "muted" : "warn"}`}>
              {item.completed ? (
                <>
                  <Icon name="check" size={11} /> Completed
                </>
              ) : item.status === "locked" ? (
                <>
                  <Icon name="lock" size={11} /> Locked
                </>
              ) : (
                "In Progress"
              )}
            </span>
          </div>
        ))}
        <div
          className={`osee-curriculum game ${daily.gameCompleted ? "completed" : "optional"}`}
        >
          <span className="osee-curriculum-num">G</span>
          <div className="osee-curriculum-main">
            <strong>Game · Roblox</strong>
            <span>
              +{daily.gameTargetMinutes} menit opsional ·{" "}
              {daily.gameCompleted
                ? "sudah dimainkan"
                : "tidak menghambat target"}
            </span>
          </div>
          <span className={`pd-chip ${daily.gameCompleted ? "ok" : "muted"}`}>
            {daily.gameCompleted ? "Completed" : "Opsional"}
          </span>
        </div>
      </div>
      <p className="osee-daily-note">
        Target wajib: menyelesaikan 4 kurikulum × 45 menit = 180 menit. Game
        bersifat opsional.
        {typeof daily.trackedMinutes === "number"
          ? ` Waktu belajar aktif tercatat: ${daily.trackedMinutes} menit.`
          : ""}
      </p>
    </section>
  );
}

function FeedbackBox({ feedback }) {
  const fields = [
    ["motivation", "Motivasi belajar"],
    ["appreciation", "Apresiasi"],
    ["note", "Catatan guru"],
    ["evaluation", "Evaluasi kekurangan"],
    ["recommendation", "Rekomendasi peningkatan"],
  ].filter(([key]) => feedback?.[key]);
  return (
    <section className="osee-feedback" aria-label="Pesan kura-kura OSEE">
      <div className="osee-feedback-mascot" aria-hidden="true">
        <Mascot
          size={104}
          variant="catat"
          speech="Semangat belajarnya, ya!"
        />
      </div>
      <div className="osee-feedback-body">
        <span className="eyebrow">TURTLE MOTIVATION &amp; TEACHER FEEDBACK</span>
        <h2>Pesan untukmu</h2>
        {fields.length ? (
          <div className="osee-feedback-grid">
            {fields.map(([key, label]) => (
              <div key={key} className="osee-feedback-item">
                <span>{label}</span>
                <p>{feedback[key]}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="pd-muted">
            Belum ada catatan guru. Kura-kura OSEE tetap menemani: pelan-pelan
            juga sampai, satu langkah kecil hari ini tetap berarti!
          </p>
        )}
      </div>
    </section>
  );
}

function MaterialsPart({ materials }) {
  const list = Array.isArray(materials) ? materials : [];
  return (
    <div className="pd-part">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="book" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Materi</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>Materi tambahan</span>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="pd-muted">Belum ada materi tambahan.</p>
      ) : (
        <ul className="pd-materials">
          {list.map((material, index) => (
            <li key={material.id ?? index}>
              <div className="pd-material-head">
                <strong>{material.title || "Materi tambahan"}</strong>
                <span className="pd-chips">
                  {material.kind && (
                    <span className="chip active">{material.kind}</span>
                  )}
                  {material.section && (
                    <span className="chip">{material.section}</span>
                  )}
                </span>
              </div>
              {material.summary && (
                <p className="pd-muted">{material.summary}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RobloxPart({ instructions, hari, onChanged, completed }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);
  const instructionText = Array.isArray(instructions)
    ? instructions.join("\n")
    : typeof instructions === "string"
      ? instructions
      : instructions
        ? JSON.stringify(instructions)
        : "";

  async function redeem(event) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError({ message: "Masukkan kode Roblox terlebih dahulu." });
      setSuccess(null);
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await api("/blueprint/roblox/redeem", {
        method: "POST",
        body: { code: trimmed },
      });
      setSuccess(result);
      setCode("");
      await onChanged(hari);
    } catch (e) {
      if (e.code === "EXPIRED")
        setError({ message: e.message || "Kode sudah kedaluwarsa." });
      else if (e.code === "LOCKED")
        setError({ message: e.message || "Hari ini masih terkunci." });
      else setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pd-part pd-roblox">
      <div className="pd-part-head">
        <span className="pd-part-icon" aria-hidden="true">
          <Icon name="flag" size={15} />
        </span>
        <div className="pd-part-title">
          <span className="pd-part-type">Misi</span>
          <span className="pd-part-dot" aria-hidden="true">
            ·
          </span>
          <span>Roblox</span>
        </div>
        {completed && (
          <span className="pd-chip ok">
            <Icon name="check" size={11} /> Selesai
          </span>
        )}
      </div>
      {instructionText && (
        <div className="pd-reading-body">{instructionText}</div>
      )}
      <form className="pd-roblox-form" onSubmit={redeem}>
        <input
          type="text"
          aria-label="Kode Roblox"
          placeholder="Masukkan kode Roblox"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          disabled={busy}
        />
        <button
          type="submit"
          className="pd-btn-orange pd-btn-sm"
          disabled={busy}
        >
          {busy ? "Menukar…" : "Redeem"}
        </button>
      </form>
      {success && (
        <p className="pd-msg ok">
          Kode berhasil ditukar untuk Hari {success.day ?? hari}. Misi Roblox
          selesai!
        </p>
      )}
      {error && <p className="pd-msg err">{error.message}</p>}
    </div>
  );
}

function MaterialNode({ hari, node, completed, onChanged }) {
  const parts = node.parts || {};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function complete() {
    if (busy || completed) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/blueprint/nodes/${hari}/${node.key}/complete`, {
        method: "POST",
        body: {},
      });
      await onChanged(hari);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const status = completed ? "completed" : node.status || "available";
  const locked = status === "locked";
  const chipClass = completed
    ? "ok"
    : status === "in_progress"
      ? "warn"
      : status === "locked" || status === "upcoming"
        ? "muted"
        : "warn";
  const hasParts = Boolean(
    parts.video ||
      parts.reading ||
      parts.audio ||
      parts.materials ||
      parts.personalized?.length,
  );
  const title = node.displayTitle || node.title || node.key;

  return (
    <article
      className={`pd-material ${completed ? "completed" : ""} ${locked ? "is-locked" : ""}`}
    >
      <div className="pd-row pd-material-top">
        <span className="pd-icon-tile" aria-hidden="true">
          <Icon name={locked ? "lock" : NODE_ICONS[node.key] || "book"} size={19} />
        </span>
        <div className="pd-row-main">
          <h3 className="pd-row-title">{title}</h3>
          <span className="pd-row-meta">
            <Icon name="target" size={12} /> {node.durationMin ?? 45} menit
            {node.optional ? " · opsional" : ""}
          </span>
        </div>
        <span className={`pd-chip ${chipClass}`}>
          {completed && <Icon name="check" size={11} />}
          {completed ? "Completed" : locked ? "Locked" : status === "in_progress" ? "In Progress" : nodeStatusLabel(status)}
        </span>
      </div>
      {locked ? (
        <p className="pd-locked-note">
          <Icon name="lock" size={14} /> Selesaikan kurikulum sebelumnya
          terlebih dahulu. Status tersimpan otomatis di akunmu.
        </p>
      ) : hasParts ? (
        <div className="pd-material-parts">
          {parts.reading && <ReadingPart reading={parts.reading} />}
          {parts.video && <VideoPart video={parts.video} />}
          {parts.audio && <AudioPart audio={parts.audio} />}
          {Array.isArray(parts.personalized) && (
            <PersonalizedPart items={parts.personalized} hari={hari} />
          )}
          {parts.materials && <MaterialsPart materials={parts.materials} />}
        </div>
      ) : null}
      {!locked && (
        <div className="pd-material-foot">
          <button
            type="button"
            className="pd-btn-outline pd-btn-sm"
            onClick={complete}
            disabled={completed || busy}
          >
            <Icon name="check" size={14} />
            {completed ? "Sudah selesai" : busy ? "Menyimpan…" : "Tandai selesai"}
          </button>
          {error && <p className="pd-msg err">{error.message}</p>}
        </div>
      )}
    </article>
  );
}

function IntermediateDay({
  hari,
  entry,
  progress,
  sessions,
  fallbackPrerequisite,
  onRetry,
  onChanged,
}) {
  const mentorCard =
    hari === 3 || hari === 6 ? (
      <MentorCheckup hari={hari} sessions={sessions} />
    ) : null;

  if (!entry || entry.status === "loading") {
    return (
      <div className="pd-stack">
        {mentorCard}
        <section className="pd-card">
          <Spinner label="Memuat materi hari ini…" />
        </section>
      </div>
    );
  }

  if (entry.status === "locked") {
    const detail = prerequisiteText(
      entry.prerequisite ?? fallbackPrerequisite,
      hari,
    );
    const message = entry.message || "Hari ini masih terkunci.";
    return (
      <div className="pd-stack">
        {mentorCard}
        <section className="pd-card pd-lock">
          <div className="pd-lock-icon">
            <Icon name="lock" size={26} />
          </div>
          <span className="pd-badge locked">
            <Icon name="lock" size={13} /> Terkunci
          </span>
          <h2>Hari {hari} masih terkunci</h2>
          <p className="pd-muted">{message}</p>
          {detail && detail !== message && <p className="pd-muted">{detail}</p>}
        </section>
      </div>
    );
  }

  if (entry.status === "error") {
    return (
      <div className="pd-stack">
        {mentorCard}
        <section className="pd-card">
          <ErrorBox error={entry.error} retry={onRetry} />
        </section>
      </div>
    );
  }

  const nodes = Array.isArray(entry.data?.nodes) ? entry.data.nodes : [];
  const dayProgress = progress?.[String(hari)] || {};
  const materialNodes = nodes.filter((node) => node.key !== "roblox");
  const completedCount = materialNodes.filter(
    (node) => node.completed || dayProgress[node.key],
  ).length;
  const percent = materialNodes.length
    ? Math.round((completedCount / materialNodes.length) * 100)
    : 0;
  const robloxNode = nodes.find((node) => node.key === "roblox");
  const quizNodes = materialNodes.filter((node) => node.parts?.quiz);
  const mentorSessions = (sessions || []).filter(
    (session) =>
      session.kind === "mentor_checkup" && Number(session.day) === hari,
  );
  const showMentor = hari === 3 || hari === 6;

  return (
    <div className="pd-panels">
      <section className="pd-panel">
        <div className="pd-panel-head">
          <h2>Materi Self-Learning</h2>
          <span className="pd-panel-meta">
            {entry.data?.durationMin ?? 45} menit
          </span>
        </div>
        {materialNodes.length === 0 ? (
          <EmptyState
            compact
            title="Materi belum tersedia"
            hint="Materi untuk hari ini belum bisa ditampilkan."
          />
        ) : (
          materialNodes.map((node) => (
            <MaterialNode
              key={node.key}
              hari={hari}
              node={node}
              completed={Boolean(node.completed || dayProgress[node.key])}
              onChanged={onChanged}
            />
          ))
        )}
      </section>

      <section className="pd-panel">
        <div className="pd-panel-head">
          <h2>Evaluasi &amp; Kelas</h2>
        </div>
        {quizNodes.map((node) => (
          <QuizRow key={`quiz-${node.key}`} hari={hari} node={node} />
        ))}
        {showMentor && (
          <div className="pd-panel-block">
            {mentorSessions.length === 0 ? (
              <div className="pd-row">
                <div className="pd-row-main">
                  <strong className="pd-row-title">
                    Kelas Live · Mentor Check-up
                  </strong>
                  <span className="pd-row-meta">
                    Jadwal mentor check-up untuk Hari {hari} belum tersedia.
                  </span>
                </div>
                <span className="pd-chip muted">Belum tersedia</span>
              </div>
            ) : (
              mentorSessions.map((session) => (
                <SessionJoin key={session.id} session={session} />
              ))
            )}
          </div>
        )}
        {robloxNode && (
          <div className="pd-panel-block">
            <RobloxPart
              instructions={robloxNode.parts?.instructions}
              hari={hari}
              onChanged={onChanged}
              completed={Boolean(robloxNode.completed || dayProgress.roblox)}
            />
          </div>
        )}
        <div className="pd-row pd-progress-row">
          <div className="pd-row-main">
            <strong className="pd-row-title">Status Hari {hari}</strong>
            <span className="pd-row-meta">
              {completedCount}/{materialNodes.length} kurikulum selesai ·{" "}
              {entry.data?.durationMin ?? 45} menit per kurikulum
            </span>
            <div
              className="pd-progress"
              role="progressbar"
              aria-label={`Progres materi Hari ${hari}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
          </div>
          <span
            className={`pd-chip ${
              percent >= 100 ? "ok" : percent > 0 ? "warn" : "muted"
            }`}
          >
            {percent}%
          </span>
        </div>
      </section>
    </div>
  );
}

export default function Padepokan() {
  const [phase, setPhase] = useState("loading");
  const [blueprint, setBlueprint] = useState(null);
  const [days, setDays] = useState([]);
  const [selectedHari, setSelectedHari] = useState(0);
  const [diagnostic, setDiagnostic] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [progress, setProgress] = useState({});
  const [daily, setDaily] = useState(null);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [dayCache, setDayCache] = useState({});
  const [comparison, setComparison] = useState({
    status: "idle",
    data: null,
    error: null,
  });
  const [certificate, setCertificate] = useState({
    status: "idle",
    data: null,
    error: null,
  });

  const fetchNodes = useCallback(async (hari, { silent = false } = {}) => {
    setDayCache((prev) => {
      if (silent && prev[hari]?.status === "ready") return prev;
      return {
        ...prev,
        [hari]: { ...(prev[hari] || {}), status: "loading", error: null },
      };
    });
    try {
      const data = await api(`/blueprint/days/${hari}/nodes`);
      setDayCache((prev) => ({
        ...prev,
        [hari]: { status: "ready", data, error: null },
      }));
    } catch (e) {
      if (e.status === 403 && e.code === "LOCKED") {
        setDayCache((prev) => ({
          ...prev,
          [hari]: {
            status: "locked",
            message: e.message,
            prerequisite: e.prerequisite ?? null,
          },
        }));
      } else {
        setDayCache((prev) => ({
          ...prev,
          [hari]: { status: "error", error: e },
        }));
      }
    }
  }, []);

  const load = useCallback(async () => {
    setPhase("loading");
    setError(null);
    try {
      const bp = await api("/blueprint");
      setBlueprint(bp);
      if (!bp.enabled) {
        setPhase("disabled");
        return;
      }
      const [daysRes, diagRes, sessRes, progRes, dailyRes, fbRes] =
        await Promise.all([
          api("/blueprint/days"),
          api("/blueprint/diagnostic").catch(() => null),
          api("/blueprint/sessions").catch(() => null),
          api("/blueprint/progress").catch(() => null),
          api("/daily-progress").catch(() => null),
          api("/feedback/me").catch(() => null),
        ]);
      const dayList = Array.isArray(daysRes?.days) ? daysRes.days : [];
      setDays(dayList);
      setDiagnostic(diagRes);
      setSessions(Array.isArray(sessRes?.sessions) ? sessRes.sessions : []);
      setProgress(progRes?.days || {});
      setDaily(dailyRes);
      setFeedback(fbRes?.feedback ?? null);
      setSelectedHari(bp.currentHari ?? daysRes?.currentHari ?? 0);
      setDayCache({});
      setComparison({ status: "idle", data: null, error: null });
      setCertificate({ status: "idle", data: null, error: null });
      setPhase("ready");
    } catch (e) {
      if (e.status === 403 && e.code === "NOT_ENROLLED") {
        setPhase("not-enrolled");
      } else {
        setError(e);
        setPhase("error");
      }
    }
  }, []);

  const loadComparison = useCallback(async () => {
    setComparison((prev) => ({
      ...prev,
      status: prev.data ? prev.status : "loading",
      error: null,
    }));
    try {
      const data = await api("/blueprint/comparison");
      setComparison({ status: "ready", data, error: null });
    } catch (e) {
      setComparison({ status: "error", data: null, error: e });
    }
  }, []);

  const loadCertificate = useCallback(async () => {
    setCertificate((prev) => ({
      ...prev,
      status: prev.data ? prev.status : "loading",
      error: null,
    }));
    try {
      const data = await api("/blueprint/certificate");
      setCertificate({ status: "ready", data, error: null });
    } catch (e) {
      setCertificate({ status: "error", data: null, error: e });
    }
  }, []);

  const refreshAfterChange = useCallback(
    async (hari) => {
      await fetchNodes(hari, { silent: true });
      try {
        const result = await api("/blueprint/progress");
        setProgress(result?.days || {});
      } catch {
        // Progres akan disegarkan lagi saat hari dibuka ulang.
      }
      try {
        const dailyRes = await api(`/daily-progress?hari=${hari}`);
        setDaily(dailyRes);
      } catch {
        // Progres harian akan disegarkan lagi saat hari dibuka ulang.
      }
    },
    [fetchNodes],
  );

  useEffect(() => {
    load();
  }, [load]);

  const lastActivityRef = useRef(Date.now());
  useEffect(() => {
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((name) =>
      window.addEventListener(name, bump, { passive: true }),
    );
    return () => {
      events.forEach((name) => window.removeEventListener(name, bump));
    };
  }, []);

  useEffect(() => {
    if (phase !== "ready" || !blueprint?.enabled) return;
    if (selectedHari < 2 || selectedHari > 6) return;
    const entry = dayCache[selectedHari];
    if (!entry || entry.status !== "ready") return;
    const nodes = Array.isArray(entry.data?.nodes) ? entry.data.nodes : [];
    const activeNode =
      nodes.find(
        (node) => node.key !== "roblox" && !node.completed && !node.locked,
      ) || nodes.find((node) => node.key !== "roblox" && !node.locked);
    if (!activeNode) return;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastActivityRef.current > 120000) return;
      try {
        await api("/study-time", {
          method: "POST",
          body: {
            day: selectedHari,
            node: activeNode.key,
            seconds: 15,
          },
        });
        const dailyRes = await api(`/daily-progress?hari=${selectedHari}`);
        if (!cancelled) setDaily(dailyRes);
      } catch {
        // Aktivitas berikutnya akan mencoba lagi.
      }
    };
    const timer = setInterval(tick, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [phase, blueprint?.enabled, selectedHari, dayCache]);

  useEffect(() => {
    if (phase !== "ready" || !blueprint?.enabled) return;
    if (selectedHari < 2 || selectedHari > 6) return;
    fetchNodes(selectedHari);
  }, [selectedHari, phase, blueprint?.enabled, fetchNodes]);

  useEffect(() => {
    if (phase !== "ready" || !blueprint?.enabled) return;
    let active = true;
    setDailyLoading(true);
    api(`/daily-progress?hari=${selectedHari}`)
      .then((result) => {
        if (active) setDaily(result);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDailyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedHari, phase, blueprint?.enabled]);

  useEffect(() => {
    if (phase !== "ready" || !blueprint?.enabled) return;
    let active = true;
    if ([0, 1, 7].includes(selectedHari)) {
      api("/blueprint/diagnostic")
        .then((data) => {
          if (active) setDiagnostic(data);
        })
        .catch(() => {});
    }
    if (selectedHari === 7) {
      loadComparison();
      loadCertificate();
    }
    return () => {
      active = false;
    };
  }, [
    selectedHari,
    phase,
    blueprint?.enabled,
    loadComparison,
    loadCertificate,
  ]);

  useEffect(() => {
    if (phase !== "ready" || !blueprint?.enabled) return;
    if (![1, 3, 6].includes(Number(selectedHari))) return;
    let active = true;
    api("/blueprint/sessions")
      .then((result) => {
        if (active) setSessions(result?.sessions || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedHari, phase, blueprint?.enabled]);

  const dayItems = useMemo(() => {
    if (days.length)
      return days.map((day) => ({ ...day, hari: Number(day.hari) }));
    const current = blueprint?.currentHari ?? 0;
    return Array.from({ length: 8 }, (_, hari) => ({
      hari,
      key: `hari${hari}`,
      title: FALLBACK_TITLES[hari],
      status:
        hari < current ? "past" : hari === current ? "current" : "upcoming",
    }));
  }, [days, blueprint?.currentHari]);

  if (phase === "loading")
    return (
      <div className="pd">
        <Spinner label="Memuat Padepokan TOEFL…" />
      </div>
    );
  if (phase === "error")
    return (
      <div className="pd">
        <ErrorBox error={error} retry={load} />
      </div>
    );
  if (phase === "not-enrolled")
    return (
      <div className="pd">
        <EmptyState
          title="Kamu belum terdaftar di cycle belajar"
          hint="Hubungi admin untuk bergabung ke cycle, lalu buka kembali Padepokan."
        />
      </div>
    );
  if (phase === "disabled")
    return (
      <div className="pd">
        <section className="pd-card pd-disabled">
          <span className="eyebrow">PADEPOKAN TOEFL</span>
          <h1>Blueprint Padepokan belum diaktifkan untuk cycle ini</h1>
          <p className="pd-muted">
            Admin belum mengaktifkan Padepokan TOEFL untuk cycle belajarmu.
            Silakan kembali lagi nanti atau hubungi admin.
          </p>
        </section>
      </div>
    );

  const selectedDay =
    dayItems.find((day) => day.hari === Number(selectedHari)) || dayItems[0];
  const activeHari = Number(selectedDay?.hari ?? selectedHari);
  const selectedTitle =
    selectedDay?.title || FALLBACK_TITLES[activeHari] || `Hari ${activeHari}`;
  const entry = dayCache[activeHari];
  const currentHari = Number(blueprint?.currentHari ?? 0);
  let fallbackPrerequisite = null;
  if (blueprint?.config?.dripPolicy === "time" && blueprint?.day1Date) {
    const base = Date.parse(`${blueprint.day1Date}T00:00:00.000Z`);
    if (!Number.isNaN(base)) {
      fallbackPrerequisite = {
        type: "time",
        date: new Date(base + (activeHari - 1) * 86400000)
          .toISOString()
          .slice(0, 10),
      };
    }
  } else if (activeHari === 2) {
    fallbackPrerequisite = { type: "completion", requires: "pre_test" };
  } else if (activeHari > 2) {
    fallbackPrerequisite = { type: "completion", day: activeHari - 1 };
  }

  const liveSession =
    sessions.find((session) => session.kind === "live_briefing") ||
    sessions.find((session) => session.kind === "mentor_checkup");
  const liveHari =
    liveSession?.day !== undefined && liveSession?.day !== null
      ? Number(liveSession.day)
      : 1;

  return (
    <div className="pd pd-modern">
      <header className="pd-head">
        <div className="pd-head-copy">
          <h1>
            Padepokan TOEFL{" "}
            <span className="pd-h1-dot" aria-hidden="true">
              ·
            </span>{" "}
            Siklus 7 Hari
          </h1>
          <p className="pd-head-sub">
            Program intensif terpandu menuju skor target.
          </p>
          <div className="pd-meta">
            <span className="pd-badge ok">
              <Icon name="flame" size={13} /> Hari {currentHari}
            </span>
            {blueprint?.day1Date && (
              <span className="pd-badge">
                <Icon name="flag" size={13} /> Mulai{" "}
                {formatDate(blueprint.day1Date)}
              </span>
            )}
            {blueprint?.cycleId && (
              <span className="pd-badge">
                <Icon name="star" size={13} /> Cycle {blueprint.cycleId}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          className="pd-head-cta"
          onClick={() => setSelectedHari(liveHari)}
        >
          Masuk Kelas Live <Icon name="arrow" size={15} />
        </button>
      </header>

      <DailyProgressCard daily={daily} loading={dailyLoading} />
      <FeedbackBox feedback={feedback} />

      <nav className="pd-days" aria-label="Pilih hari Padepokan">
        {dayItems.map((day) => {
          const hari = Number(day.hari);
          const selected = hari === activeHari;
          const showCheck = day.status === "past" && !selected;
          const label = hari === 0 ? "Pre-Test" : `Hari ${hari}`;
          return (
            <button
              type="button"
              key={day.key || `hari-${hari}`}
              className={`pd-day-item ${day.status || ""} ${
                selected ? "selected" : ""
              } ${hari === 0 ? "pre" : ""}`}
              onClick={() => setSelectedHari(hari)}
              aria-current={selected ? "step" : undefined}
              aria-label={`${label}${DAY_STATUS_LABEL[day.status] ? `, ${DAY_STATUS_LABEL[day.status]}` : ""}`}
              title={day.title || FALLBACK_TITLES[hari]}
            >
              <span className="pd-day-circle" aria-hidden="true">
                {showCheck ? <Icon name="check" size={17} /> : hari}
              </span>
              <span className="pd-day-label">{label}</span>
              {day.status === "current" && (
                <span className="pd-day-caption">Hari ini</span>
              )}
            </button>
          );
        })}
      </nav>

      <section className="pd-day">
        <h2 className="pd-sr-only">
          Hari {activeHari}: {selectedTitle}
        </h2>

        {activeHari === 0 && (
          <div className="pd-stack">
            <PrePostTestCard kind="pre" diagnostic={diagnostic} />
          </div>
        )}

        {activeHari === 1 && (
          <div className="pd-stack">
            <LiveBriefing sessions={sessions} />
            <DiagnosticReport diagnostic={diagnostic} />
            <AdditionalMaterials items={diagnostic?.additionalUnlocked} />
          </div>
        )}

        {activeHari >= 2 && activeHari <= 6 && (
          <IntermediateDay
            hari={activeHari}
            entry={entry}
            progress={progress}
            sessions={sessions}
            fallbackPrerequisite={fallbackPrerequisite}
            onRetry={() => fetchNodes(activeHari)}
            onChanged={refreshAfterChange}
          />
        )}

        {activeHari === 7 && (
          <div className="pd-stack">
            <PrePostTestCard kind="post" diagnostic={diagnostic} />
            <ComparisonSection state={comparison} onRetry={loadComparison} />
            <CertificateSection state={certificate} onRetry={loadCertificate} />
          </div>
        )}
      </section>
    </div>
  );
}

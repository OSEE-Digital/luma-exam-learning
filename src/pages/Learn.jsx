import React, { useState } from "react";
import StudentDailyPanel from "../components/StudentDailyPanel";
import { Icon, Mascot, Modal } from "../components/UI";
import "../learn.css";
import "../osee.css";

export default function Learn({ data, onStart, busy }) {
  const [guide, setGuide] = useState(null),
    current = data.units
      .flatMap((u) => u.lessons)
      .find((l) => l.status === "current");
  const total = data.totalLessons || 0,
    done = data.completedLessons || 0,
    pct = total ? Math.round((done / total) * 100) : 0;
  const continuing = Boolean(
    current &&
    data.activeAttempts.some(
      (a) => a.lesson_id === current.id && a.mode === "learn",
    ),
  );
  return (
    <div className="lrn lrn-modern">
      <StudentDailyPanel compact />
      <section className="lrn-hero">
        <div className="lrn-hero-main">
          <span className="eyebrow">SETIAP LANGKAH BERARTI</span>
          <h1>Rute belajarmu</h1>
          <p className="lrn-hero-sub">
            {data.course?.availability !== "legacy" && (
              <>
                <strong>{data.course?.name}</strong> · Latihan kecil menuju
                tujuan besar.
              </>
            )}
          </p>
          <div className="lrn-hero-meta">
            <span className="lrn-badge ok">
              <Icon name="practice" filled size={13} /> Target harian{" "}
              {data.todayXp}/{data.user.dailyGoal} XP
            </span>
            <span className="lrn-badge">
              {done} / {total} selesai
            </span>
          </div>
          {current && (
            <div className="lrn-hero-actions">
              <button
                type="button"
                className="lrn-cta"
                disabled={busy}
                onClick={() => onStart(current.id)}
              >
                Lanjutkan belajar
                <Icon name="arrow" size={15} />
              </button>
            </div>
          )}
        </div>
        <div className="lrn-progress">
          <span className="lrn-progress-num">{pct}%</span>
          <span className="lrn-progress-label">progres jalur</span>
          <span className="lrn-progress-bar">
            <span style={{ width: `${pct}%` }} />
          </span>
        </div>
      </section>

      {data.course?.availability !== "legacy" && (
        <section className="lrn-context">
          <strong className="lrn-context-name">{data.course?.name}</strong>
          <span className="lrn-sr" data-testid="course-coverage">
            {data.course?.coverageNote}
          </span>
          <a href="#/courses" className="lrn-switch">
            Ganti jalur <Icon name="arrow" size={14} />
          </a>
        </section>
      )}

      {data.units.map((u, i) => {
        const unitDone = u.lessons.filter((l) => l.status === "done").length,
          unitTotal = u.lessons.length,
          unitComplete = unitTotal > 0 && unitDone === unitTotal;
        return (
          <section
            className={`lrn-unit lrn-unit-${u.color} ${u.lessons.length < 3 ? "is-short" : ""}`}
            key={u.id}
            aria-label={`Unit ${u.number}: ${u.title}`}
          >
            <div className="lrn-unit-card">
              <header className="lrn-unit-head">
                <div className="lrn-unit-title">
                  <div className="lrn-unit-kicker">
                    <span className="lrn-unit-number">Unit {u.number}</span>
                    <span className="lrn-unit-progress">
                      {unitDone}/{unitTotal} selesai
                    </span>
                  </div>
                  <h2>{u.title}</h2>
                  <p className="lrn-sr">{u.subtitle}</p>
                </div>
                <div className="lrn-unit-side">
                  <button
                    aria-label={`Panduan unit ${u.number}`}
                    className="lrn-guide-btn"
                    onClick={() => setGuide(u)}
                  >
                    <Icon name="guide" size={15} />
                    <span>PANDUAN</span>
                  </button>
                </div>
              </header>
              <div className="lrn-unit-bar" aria-hidden="true">
                <span
                  style={{
                    width: `${unitTotal ? (unitDone / unitTotal) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="lrn-path">
                {u.lessons.map((l, j) => {
                  const isCurrent = l.id === current?.id;
                  return (
                    <div
                      className={`lrn-step ${l.status} ${isCurrent ? "is-current" : ""}`}
                      key={l.id}
                    >
                      <div className="lrn-step-rail" aria-hidden="true">
                        <span className={`lrn-step-index ${l.status}`}>
                          {l.status === "locked" ? (
                            <Icon name="lock" size={15} />
                          ) : l.status === "done" ? (
                            <Icon name="check" size={16} />
                          ) : (
                            j + 1
                          )}
                        </span>
                        {j < u.lessons.length - 1 && (
                          <span className="lrn-step-line" />
                        )}
                      </div>
                      <button
                        className={`lrn-node ${l.status}`}
                        disabled={busy || l.status === "locked"}
                        aria-label={`${l.status === "done" ? "Ulangi" : l.status === "locked" ? "Terkunci:" : "Mulai"} ${l.title}`}
                        onClick={() => onStart(l.id)}
                      >
                        <span className="lrn-node-body">
                          <strong className="lrn-node-label">{l.title}</strong>
                          <span className="lrn-node-meta">
                            {l.status === "locked"
                              ? "Selesaikan langkah sebelumnya"
                              : l.status === "done"
                                ? "Selesai · boleh diulang"
                                : `${l.questions} tantangan`}
                          </span>
                        </span>
                        {isCurrent && (
                          <span className="lrn-start-tag">
                            {continuing ? "LANJUTKAN" : "MULAI DI SINI"}
                            <Icon name="arrow" size={13} />
                          </span>
                        )}
                        <span className="lrn-node-arrow" aria-hidden="true">
                          <Icon name="arrow" size={16} />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <footer className="lrn-unit-finish">
              <Icon name="leaf" size={18} />
              <span>
                {unitComplete
                  ? "Unit tuntas. Kamu berkembang!"
                  : "Satu langkah lebih dekat."}
              </span>
              {i === 0 && (
                <span className="lrn-buddy">
                  <Mascot
                    size={78}
                    variant="belajar"
                    speech="Aku temani, pelan-pelan ya!"
                    tips={[
                      "Satu langkah lebih dekat.",
                      "Tak perlu buru-buru, yang penting konsisten.",
                      "Aku temani, pelan-pelan ya!",
                    ]}
                  />
                </span>
              )}
            </footer>
          </section>
        );
      })}

      {guide && (
        <Modal title={`Panduan: ${guide.title}`} onClose={() => setGuide(null)}>
          <div className="lrn-guide">
            <span className="lrn-guide-eyebrow">
              CATATAN KECIL SEBELUM MULAI
            </span>
            <p className="lrn-guide-copy">{guide.guide}</p>
            <div className="lrn-guide-tip">
              <span className="lrn-guide-tip-icon">
                <Icon name="book" size={20} />
              </span>
              <p>
                Tak perlu hafal semuanya sekarang. Kamu akan menggunakannya
                langsung dalam latihan.
              </p>
            </div>
            <button className="btn primary full" onClick={() => setGuide(null)}>
              SIAP BELAJAR
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

import React, { useState } from "react";
import { Icon, Mascot, Modal } from "../components/UI";
import "../learn.css";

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
    <div className="lrn">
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
              <Icon name="practice" filled size={14} /> Target harian{" "}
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
                {continuing ? "Lanjutkan belajar" : "Mulai belajar"}
                <Icon name="arrow" size={17} />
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
          <div className="lrn-context-main">
            <span className="eyebrow">{data.course?.name}</span>
            <strong>Latihan kecil menuju tujuan besar.</strong>
            <p data-testid="course-coverage">{data.course?.coverageNote}</p>
          </div>
          <a href="#/courses" className="lrn-switch">
            Ganti jalur <Icon name="arrow" size={15} />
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
            <header className="lrn-unit-head">
              <div className="lrn-unit-title">
                <span className="lrn-unit-number">UNIT {u.number}</span>
                <h2>{u.title}</h2>
                <p>{u.subtitle}</p>
              </div>
              <div className="lrn-unit-side">
                <span className="lrn-unit-progress">
                  {unitDone}/{unitTotal} selesai
                </span>
                <button
                  aria-label={`Panduan unit ${u.number}`}
                  className="lrn-guide-btn"
                  onClick={() => setGuide(u)}
                >
                  <Icon name="guide" size={20} />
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
                      <span className="lrn-step-index">{j + 1}</span>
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
                      <span className="lrn-node-icon">
                        <Icon
                          name={
                            l.status === "locked"
                              ? "lock"
                              : l.status === "done"
                                ? "check"
                                : j === 2
                                  ? "flag"
                                  : "star"
                          }
                          size={26}
                          filled={l.status === "current" && j !== 2}
                        />
                      </span>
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
                          {data.activeAttempts.some(
                            (a) => a.lesson_id === l.id && a.mode === "learn",
                          )
                            ? "LANJUTKAN"
                            : "MULAI DI SINI"}
                        </span>
                      )}
                      <span className="lrn-node-arrow" aria-hidden="true">
                        <Icon name="arrow" size={18} />
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            <footer className="lrn-unit-finish">
              <Icon name="leaf" size={20} />
              <span>
                {unitComplete
                  ? "Unit tuntas. Kamu berkembang!"
                  : "Satu langkah lebih dekat."}
              </span>
              {i === 0 && (
                <span className="lrn-buddy" aria-hidden="true">
                  <Mascot size={64} />
                  <span>Aku temani, pelan-pelan ya!</span>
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

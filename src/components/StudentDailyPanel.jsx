import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Mascot } from "./UI";
import "../osee.css";

const STATUS_LABEL = {
  completed: "Completed",
  in_progress: "In Progress",
  locked: "Locked",
};

export default function StudentDailyPanel({ compact = false }) {
  const [daily, setDaily] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [personalized, setPersonalized] = useState([]);
  const [visible, setVisible] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, f, pers] = await Promise.all([
        api("/daily-progress"),
        api("/feedback/me").catch(() => ({ feedback: null })),
        api("/personalized/me").catch(() => ({ items: [] })),
      ]);
      setDaily(d);
      setFeedback(f?.feedback ?? null);
      setPersonalized(pers?.items ?? []);
      setVisible(true);
    } catch (e) {
      if (e.status !== 403) setVisible(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!visible || !daily) return null;
  const percent = Math.min(
    100,
    Math.round((daily.minutes / Math.max(1, daily.targetMinutes)) * 100),
  );
  const c4 = (daily.curricula ?? []).find((item) => item.key === "additional");
  const c4Locked = c4?.status === "locked";
  const feedbackFields = [
    ["motivation", "Motivasi belajar"],
    ["appreciation", "Apresiasi"],
    ["note", "Catatan guru"],
    ["evaluation", "Evaluasi kekurangan"],
    ["recommendation", "Rekomendasi peningkatan"],
  ].filter(([key]) => feedback?.[key]);

  return (
    <div className="osee-dashboard-panel">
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
        {!compact && (
          <div className="osee-daily-grid">
            {(daily.curricula ?? []).map((item) => (
              <div key={item.key} className={`osee-curriculum ${item.status}`}>
                <span className="osee-curriculum-num">C{item.curriculum}</span>
                <div className="osee-curriculum-main">
                  <strong>{item.label || item.key}</strong>
                  <span>
                    {item.minutes} menit ·{" "}
                    {STATUS_LABEL[item.status] || item.status}
                  </span>
                </div>
                <span
                  className={`pd-chip ${
                    item.completed
                      ? "ok"
                      : item.status === "locked"
                        ? "muted"
                        : "warn"
                  }`}
                >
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
          </div>
        )}
        <p className="osee-daily-note">
          4 kurikulum × 45 menit = 180 menit. Game +30 menit opsional dan tidak
          menghambat target.
        </p>
      </section>
      {personalized.length > 0 && (
        <section className="osee-daily" aria-label="Kurikulum 4 Personalized">
          <div className="osee-daily-head">
            <div>
              <span className="eyebrow">CURRICULUM 4 · PERSONALIZED</span>
              <h2>Soal pilihan gurumu ({personalized.length})</h2>
            </div>
            {c4Locked ? (
              <span className="osee-daily-badge">
                <Icon name="lock" size={12} /> Locked
              </span>
            ) : (
              <a
                className="btn primary small"
                href={`#/quiz-session/personalized/${daily.day ?? 2}`}
              >
                Kerjakan sekarang
              </a>
            )}
          </div>
          {c4Locked ? (
            <p className="pd-muted">
              Selesaikan Curriculum 1–3 terlebih dahulu untuk membuka
              Curriculum 4.
            </p>
          ) : (
            <ol className="pd-personalized-list">
              {personalized.slice(0, 3).map((item, index) => (
                <li key={item.id ?? item.questionId ?? index}>
                  <span className="pd-personalized-num">{index + 1}</span>
                  <div>
                    <strong>{item.prompt || "Soal latihan"}</strong>
                    <span className="pd-muted">
                      {item.subject || "latihan"} ·{" "}
                      {item.options?.length ?? 0} pilihan
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <section className="osee-feedback" aria-label="Turtle motivation">
        <div className="osee-feedback-mascot" aria-hidden="true">
          <Mascot
            size={84}
            variant="semangat"
            speech="Semangat belajarnya, ya!"
          />
        </div>
        <div className="osee-feedback-body">
          <span className="eyebrow">TURTLE MOTIVATION &amp; FEEDBACK</span>
          <h2>Pesan untukmu</h2>
          {feedbackFields.length ? (
            <div className="osee-feedback-grid">
              {feedbackFields.map(([key, label]) => (
                <div key={key} className="osee-feedback-item">
                  <span>{label}</span>
                  <p>{feedback[key]}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="pd-muted">
              Belum ada catatan guru. Kura-kura OSEE tetap menemani: pelan-pelan
              juga sampai!
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

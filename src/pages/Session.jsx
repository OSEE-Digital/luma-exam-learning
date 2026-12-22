import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import "../lesson-content.css";
import "../evidence.css";
import "../word-completion.css";
import "../session.css";
import AudioPrompt from "../components/AudioPrompt";
import {
  Brand,
  Icon,
  Mascot,
  Modal,
  Spinner,
  ErrorBox,
} from "../components/UI";
export default function Session({
  id,
  onExit,
  onPractice,
  startError,
  starting,
}) {
  const [attempt, setAttempt] = useState(null),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(null),
    [value, setValue] = useState(""),
    [selected, setSelected] = useState([]),
    [audioListened, setAudioListened] = useState(false),
    [exit, setExit] = useState(false),
    [loading, setLoading] = useState(true);
  const pending = useRef(null),
    submitted = useRef(false),
    questionHeading = useRef(null);
  async function load() {
    setLoading(true);
    setError(null);
    try {
      const a = await api(`/attempts/${id}`);
      setAttempt(a);
      setFeedback(null);
      setValue("");
      setSelected([]);
      pending.current = null;
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    api(`/attempts/${id}`)
      .then((a) => {
        if (active) setAttempt(a);
      })
      .catch((e) => {
        if (active) setError(e);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (!attempt) return;
    questionHeading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [attempt?.question?.id, attempt?.step, attempt?.completed]);
  async function check(e) {
    e?.preventDefault();
    if (
      submitted.current ||
      !attempt ||
      feedback ||
      (!pending.current && !ready)
    )
      return;
    submitted.current = true;
    setBusy(true);
    setError(null);
    const body = pending.current || {
      step: attempt.step,
      answer:
        attempt.question.kind === "arrange"
          ? selected.map((i) => attempt.question.tokens[i])
          : attempt.question.kind === "word"
            ? attempt.question.completion.prefix + value.trim()
            : value,
      requestId: crypto.randomUUID(),
    };
    pending.current = body;
    try {
      const result = await api(`/attempts/${id}/answer`, {
        method: "POST",
        body,
      });
      setFeedback(result);
      setAttempt((a) => ({
        ...a,
        hearts: result.hearts,
        solved: result.solved,
      }));
      pending.current = null;
    } catch (e) {
      if (e.code === "STALE_STEP" || e.code === "NO_HEARTS") {
        pending.current = null;
        await load();
      } else setError(e);
    } finally {
      setBusy(false);
      submitted.current = false;
    }
  }
  if (loading && !attempt)
    return (
      <div className="session-loading">
        <Brand />
        <Spinner label="Menyiapkan langkah berikutnya…" />
        {error && <ErrorBox error={error} retry={load} />}
      </div>
    );
  if (!attempt)
    return (
      <div className="session-loading">
        <Brand />
        <ErrorBox error={error} retry={load} />
        <button className="btn ghost" onClick={onExit}>
          KEMBALI KE JALUR
        </button>
      </div>
    );
  if (attempt.completed) {
    const r = attempt.result;
    return (
      <main className="completion">
        <Brand />
        <div className="completion-art">
          <Mascot
            size={230}
            variant="juara"
            celebrate
            speech="Kamu berhasil! Aku bangga."
            tips={[
              "Kamu berhasil! Aku bangga.",
              "Pelan-pelan, kamu jadi lebih bisa.",
              "Satu langkah lebih jauh dari kemarin!",
            ]}
          />
        </div>
        <span className="eyebrow">SATU LANGKAH LEBIH JAUH</span>
        <h1>Pelajaran tuntas!</h1>
        <p>
          {r.mode === "practice"
            ? "Pikiran lebih segar. Hati terisi lagi."
            : "Pelan-pelan, kamu jadi lebih bisa."}
        </p>
        <div className="result-stats">
          <div className="result-xp">
            <span>
              {r.mode === "practice" ? "HATI SEKARANG" : "XP DIDAPAT"}
            </span>
            <strong>
              <Icon
                name={r.mode === "practice" ? "heart" : "practice"}
                filled
                size={26}
              />
              {r.mode === "practice" ? `${r.hearts}/5` : `+${r.xpAwarded}`}
            </strong>
          </div>
          <div className="result-accuracy">
            <span>AKURASI</span>
            <strong>
              <Icon name="target" size={25} />
              {r.accuracy}%
            </strong>
          </div>
          <div className="result-streak">
            <span>STREAK</span>
            <strong>
              <Icon name="flame" filled size={24} />
              {r.streak} hari
            </strong>
          </div>
        </div>
        {r.xpAwarded === 0 && r.mode === "learn" && (
          <p className="muted-note">
            XP pelajaran ini sudah didapat hari ini. Mengulang tetap membantu
            belajarmu.
          </p>
        )}
        <button className="btn primary full" onClick={onExit}>
          KEMBALI KE JALUR
          <Icon name="arrow" size={20} />
        </button>
        {attempt.courseId !== "foundation-a1" && (
          <p className="muted-note">
            Akurasi latihan bukan skor ujian atau prediksi band.
          </p>
        )}
        <p className="completion-saved">
          <Icon name="check" size={17} />
          Progress sudah tersimpan di akunmu.
        </p>
      </main>
    );
  }
  const q = attempt.question,
    wordCount = value
      .normalize("NFKC")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length,
    locked = busy || Boolean(feedback) || Boolean(pending.current),
    answerReady =
      q.kind === "arrange"
        ? selected.length === q.tokens.length
        : q.kind === "word"
          ? /^[a-z]+$/i.test(value.trim()) &&
            value.trim().length === q.completion.missingLetters
          : value.trim().length > 0 &&
            (!q.answerPolicy || wordCount <= q.answerPolicy.maxWords),
    ready = answerReady && (!q.audio || audioListened),
    noHearts = attempt.hearts === 0 && attempt.mode === "learn" && !feedback;
  const mascotSpeech = feedback
    ? feedback.correct
      ? "Tepat sekali! Lanjut, ya."
      : "Pelan-pelan, cek lagi ya!"
    : q.kind === "evidence"
      ? "Cari kalimat yang benar-benar menjawab, ya!"
      : q.kind === "word"
        ? "Cek huruf yang hilang, pelan-pelan."
        : q.audio
          ? "Dengarkan lagi kalau perlu. Aku temani."
          : q.kind === "choice"
            ? "Pelan-pelan, cek subjek terdekatnya!"
            : "Pelan-pelan, baca perintahnya dulu.";
  const questionNumber = Math.min(attempt.step + 1, attempt.total);
  const sectionLabel = q.audio
    ? "DENGAR & PAHAMI"
    : q.kind === "word"
      ? "PULIHKAN KATA"
      : q.kind === "evidence"
        ? "CARI BUKTI"
        : q.kind === "choice"
          ? attempt.courseId === "itp-level-1"
            ? "STRUCTURE & WRITTEN EXPRESSION"
            : "KENALI MAKNA"
          : q.kind === "arrange"
            ? "RANGKAI KATA"
            : "COBA INGAT";
  const eyebrowText = `${sectionLabel} - SOAL ${questionNumber}/${attempt.total}`;
  const headerLabel =
    attempt.mode === "practice" ? "Latihan Pemulih" : attempt.title;
  const showQuestionArt = q.kind === "choice" && !q.stimuli?.length && !q.audio;
  const promptScene = (
    <div
      className={`prompt-scene ${q.stimuli?.length || q.kind === "word" || q.audio ? "reading-question" : ""}`}
    >
      <div
        className={`prompt-bubble ${q.kind === "word" ? "word-context" : ""}`}
        lang={
          attempt.courseId === "foundation-a1" && q.kind !== "choice"
            ? "id"
            : "en"
        }
      >
        {q.kind === "word" ? (
          <>
            {q.source.split("{{word}}")[0]}
            <span className="completion-token">
              <span className="completion-prefix" data-testid="word-prefix">
                {q.completion.prefix}
              </span>
              <input
                type="text"
                aria-label="Huruf yang hilang"
                aria-describedby="word-instruction"
                lang="en"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                disabled={locked}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                aria-invalid={value.trim().length > 0 && !ready}
                style={{
                  "--letter-count": Math.max(3, q.completion.missingLetters),
                }}
              />
            </span>
            {q.source.split("{{word}}")[1]}
          </>
        ) : (
          q.source
        )}
      </div>
    </div>
  );
  const questionRow = (
    <div
      className={`session-question-row ${showQuestionArt ? "with-art" : ""}`}
    >
      {showQuestionArt && (
        <div className="session-question-art" aria-hidden="true">
          <svg viewBox="0 0 170 160" fill="none">
            <ellipse cx="88" cy="147" rx="60" ry="7" fill="#eedfce" />
            <path
              d="M30 45c20-12 42-12 58 0 18-12 40-12 60 0v78c-20-12-42-12-60 0-16-12-38-12-58 0z"
              fill="#f6a04c"
              stroke="#4b2c1d"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M44 55c14-7 30-7 44 0 14-7 30-7 46 0v62c-16-7-32-7-46 0-14-7-30-7-44 0z"
              fill="#fff8ec"
              stroke="#4b2c1d"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M88 55v62"
              stroke="#4b2c1d"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M55 72h21M55 84h17M104 72h20M104 84h16"
              stroke="#4b2c1d"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M109 130 145 76l12 8-36 54-14 4z"
              fill="#ffc97a"
              stroke="#4b2c1d"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="m145 76 12 8"
              stroke="#4b2c1d"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M42 27c8-9 21-8 27-3-3 10-15 15-26 12"
              fill="#ff9b45"
              stroke="#4b2c1d"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="m28 35-8-4M35 21l-2-10M50 19l6-8"
              stroke="#4b2c1d"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}
      {promptScene}
    </div>
  );
  return (
    <div className={`lesson-page ${feedback ? "has-feedback" : ""}`}>
      <header className="lesson-header">
        <button
          type="button"
          className="icon-button"
          aria-label="Simpan dan keluar dari pelajaran"
          onClick={() => setExit(true)}
        >
          <Icon name="close" size={29} />
        </button>
        <span className="session-brand" role="img" aria-label="sinau.">
          <span aria-hidden="true">sinau.</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M20 3C9 2 2 7 4 14s14 8 16-11M6 18l9-9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <div className="lesson-progress">
          <div
            className="meter"
            role="progressbar"
            aria-label="Kemajuan pelajaran"
            aria-valuemin={0}
            aria-valuemax={attempt.total}
            aria-valuenow={attempt.solved}
          >
            <span
              style={{ width: `${(attempt.solved / attempt.total) * 100}%` }}
            />
          </div>
        </div>
        <span className="stat pink session-hearts">
          <Icon name="heart" filled size={25} />
          <b>{attempt.mode === "practice" ? "∞" : attempt.hearts}</b>
        </span>
        <span className="session-header-label">{headerLabel}</span>
      </header>
      {noHearts ? (
        <main className="no-hearts">
          <Mascot
            size={184}
            variant="santai"
            speech="Istirahat dulu, aku tunggu di sini."
            tips={[
              "Istirahat dulu, aku tunggu di sini.",
              "Latihan pemulih tidak memakai hati.",
              "Kembali lagi saat sudah segar, ya.",
            ]}
          />
          <h1>
            Hatimu habis,
            <br />
            bukan semangatmu.
          </h1>
          <p>
            Ambil jeda dengan latihan tanpa batas hati.
            <br />
            Sesi ini tersimpan, jadi kamu bisa kembali nanti.
          </p>
          {startError && (
            <p className="form-error" role="alert">
              {startError.message}
            </p>
          )}
          <button
            className="btn primary"
            disabled={starting}
            onClick={() => onPractice(attempt.lessonId)}
          >
            {starting ? "MENYIAPKAN…" : "PULIHKAN SATU HATI"}
          </button>
          <button className="btn ghost" onClick={onExit}>
            KEMBALI KE JALUR
          </button>
        </main>
      ) : (
        <form
          onSubmit={
            feedback
              ? (e) => {
                  e.preventDefault();
                  load();
                }
              : check
          }
        >
          <main
            className={`challenge ${q.stimuli?.length ? "has-stimuli" : ""} ${q.kind === "word" ? "has-word" : ""} ${q.audio ? "has-audio" : ""}`}
          >
            <span className="eyebrow">{eyebrowText}</span>
            <h1 ref={questionHeading} tabIndex={-1}>
              {q.prompt}
            </h1>
            {q.audio && (
              <AudioPrompt
                key={`${attempt.id}:${attempt.step}`}
                attemptId={attempt.id}
                question={q}
                onListened={setAudioListened}
              />
            )}
            {q.kind === "evidence" && (
              <>
                {questionRow}
                <p className="evidence-instruction">
                  Pilih satu kalimat dalam dokumen. Cari bukti yang menjawab
                  pertanyaan, bukan hanya kata yang mirip.
                </p>
              </>
            )}
            {q.stimuli?.length > 0 && (
              <div className="stimulus-stack">
                {q.stimuli.map((s) => (
                  <section className="stimulus" key={s.id} aria-label={s.title}>
                    <h2>
                      <Icon name="book" size={18} />
                      {s.title}
                    </h2>
                    {q.kind === "evidence" ? (
                      <div
                        className="stimulus-body evidence-body"
                        lang="en"
                        role="group"
                        aria-label={`Kalimat dalam ${s.title}`}
                      >
                        {s.sentences.map((sentence, i) => (
                          <button
                            key={sentence.id}
                            type="button"
                            className={`evidence-sentence ${value === sentence.id ? "selected" : ""} ${value === sentence.id && feedback ? (feedback.correct ? "is-correct" : "is-incorrect") : ""}`}
                            aria-label={sentence.text}
                            aria-pressed={value === sentence.id}
                            disabled={locked}
                            onClick={() => setValue(sentence.id)}
                          >
                            <span
                              className="sentence-number"
                              aria-hidden="true"
                            >
                              {i + 1}
                            </span>
                            <span className="sentence-text">
                              {sentence.text}
                            </span>
                            {value === sentence.id && (
                              <Icon
                                name={
                                  feedback && !feedback.correct
                                    ? "close"
                                    : "check"
                                }
                                size={19}
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="stimulus-body" lang="en">
                        {s.body}
                      </p>
                    )}
                  </section>
                ))}
              </div>
            )}
            {q.kind !== "evidence" && questionRow}
            {q.kind === "word" && (
              <p
                id="word-instruction"
                data-testid="word-instruction"
                className="word-instruction"
              >
                Bagian awal <strong>{q.completion.prefix}</strong> sudah tetap.
                Isi hanya {q.completion.missingLetters} huruf yang hilang, bukan
                seluruh kata.
                <span
                  className={
                    value.trim().length > 0 && !ready ? "word-invalid" : ""
                  }
                >
                  {value.trim().length}/{q.completion.missingLetters} huruf ·
                  Gunakan A–Z tanpa spasi di dalam kata. Huruf besar dan spasi
                  tepi diabaikan.
                </span>
              </p>
            )}
            {q.kind === "choice" && (
              <div
                className="choices"
                role="group"
                aria-label="Pilihan jawaban"
              >
                {q.options.map((option, i) => (
                  <button
                    key={option}
                    type="button"
                    className={`${value === option ? "choice selected" : "choice"}${q.audio && feedback && !feedback.correct && value === option ? " is-incorrect" : ""}`}
                    aria-invalid={Boolean(
                      q.audio &&
                      feedback &&
                      !feedback.correct &&
                      value === option,
                    )}
                    aria-label={option}
                    aria-pressed={value === option}
                    disabled={locked}
                    onClick={() => setValue(option)}
                  >
                    <kbd>{String.fromCharCode(65 + i)}</kbd>
                    <span>{option}</span>
                    {value === option && (
                      <Icon
                        name={
                          q.audio && feedback && !feedback.correct
                            ? "close"
                            : "check"
                        }
                        size={23}
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
            {feedback?.audioTranscript && (
              <section
                className="audio-transcript"
                data-testid="audio-transcript"
                aria-label="Transkrip audio"
              >
                <h2>Transkrip · sesudah menjawab</h2>
                {feedback.audioTranscript.map((t, i) => (
                  <p key={i}>
                    <strong>{t.speaker}: </strong>
                    <span lang="en">{t.text}</span>
                  </p>
                ))}
              </section>
            )}
            {q.kind === "arrange" && (
              <>
                <div className="answer-line" aria-label="Kalimat yang disusun">
                  {selected.length ? (
                    selected.map((i, pos) => (
                      <button
                        type="button"
                        className="word-chip"
                        key={i}
                        disabled={locked}
                        aria-label={`Hapus ${q.tokens[i]}`}
                        onClick={() =>
                          setSelected((s) => s.filter((_, p) => p !== pos))
                        }
                      >
                        {q.tokens[i]}
                      </button>
                    ))
                  ) : (
                    <span>Ketik? Kali ini, pilih kata di bawah.</span>
                  )}
                </div>
                <div className="word-bank" aria-label="Bank kata">
                  {q.tokens.map((token, i) => (
                    <button
                      type="button"
                      key={i}
                      disabled={locked || selected.includes(i)}
                      aria-label={
                        selected.includes(i) ? `Terpilih: ${token}` : token
                      }
                      className={
                        selected.includes(i) ? "word-chip used" : "word-chip"
                      }
                      onClick={() => setSelected((s) => [...s, i])}
                    >
                      {token}
                    </button>
                  ))}
                </div>
                <p className="exercise-hint">
                  Klik kata dalam jawaban untuk mengembalikannya.
                </p>
              </>
            )}
            {q.kind === "text" && (
              <label
                className={`typing-label ${q.answerPolicy ? "constrained-answer" : ""}`}
              >
                Jawabanmu
                <textarea
                  aria-label="Jawabanmu"
                  aria-describedby="answer-policy"
                  lang="en"
                  autoCapitalize="sentences"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    q.answerPolicy
                      ? "Tulis jawaban singkatmu…"
                      : "Tulis terjemahanmu di sini…"
                  }
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  maxLength={200}
                  disabled={locked}
                />
                <span
                  id="answer-policy"
                  data-testid="answer-policy"
                  className={
                    q.answerPolicy && wordCount > q.answerPolicy.maxWords
                      ? "over-word-limit"
                      : ""
                  }
                >
                  {q.answerPolicy
                    ? `Maksimal ${q.answerPolicy.maxWords} kata · ${wordCount} kata terisi. Huruf besar dan spasi diabaikan; ejaan dan tanda baca tetap diperiksa.`
                    : "Huruf besar dan tanda baca tidak memengaruhi jawaban."}
                </span>
              </label>
            )}
            <div className="session-mascot">
              <Mascot
                size={88}
                variant={
                  feedback
                    ? feedback.correct
                      ? "aha"
                      : "menghibur"
                    : q.audio
                      ? "listening"
                      : "mikir"
                }
                speech={mascotSpeech}
                tips={[
                  "Pelan-pelan, cek subjek terdekatnya!",
                  "Tidak apa-apa kalau belum tahu.",
                  "Aku temani sampai jawabanmu siap.",
                ]}
              />
            </div>
          </main>
          <footer
            className={`lesson-footer ${feedback ? (feedback.correct ? "correct" : "incorrect") : ""}`}
          >
            {feedback && (
              <div className="feedback" data-testid="feedback" role="status">
                <div className="feedback-icon">
                  <Icon name={feedback.correct ? "check" : "book"} size={29} />
                </div>
                <div>
                  <h2>
                    {feedback.correct
                      ? "Tepat sekali!"
                      : "Belum tepat, nggak apa-apa."}
                  </h2>
                  {!feedback.correct && (
                    <p>
                      <strong>Jawaban: {feedback.correctAnswer}</strong>
                    </p>
                  )}
                  <p>{feedback.explanation}</p>
                </div>
              </div>
            )}
            <div className="lesson-actions">
              <div>
                {error ? (
                  <p className="form-error" role="alert">
                    {error.message}
                    <br />
                    Jawabanmu belum terkonfirmasi. Kirim ulang dengan aman.
                  </p>
                ) : feedback ? (
                  <span className="footer-note">
                    {feedback.correct
                      ? "Langkah kecil yang bagus."
                      : "Kita ulangi lagi nanti, ya."}
                  </span>
                ) : (
                  <>
                    <span className="session-skip" aria-hidden="true">
                      Lewati
                    </span>
                    <span className="footer-note">
                      {attempt.mode === "practice"
                        ? "Di sini, salah tidak mengurangi hati."
                        : "Tidak apa-apa kalau belum tahu."}
                    </span>
                  </>
                )}
              </div>
              <button
                className="btn primary"
                type="submit"
                disabled={
                  busy || loading || (!feedback && !ready && !pending.current)
                }
              >
                {busy || loading
                  ? "SEBENTAR…"
                  : feedback
                    ? "LANJUT"
                    : pending.current
                      ? "COBA KIRIM LAGI"
                      : "PERIKSA"}
                <Icon name="arrow" size={19} />
              </button>
            </div>
          </footer>
        </form>
      )}
      {exit && (
        <Modal title="Simpan dulu langkahmu?" onClose={() => setExit(false)}>
          <p>
            Jawaban yang sudah dikonfirmasi server tetap tersimpan. Kamu bisa
            melanjutkan sesi ini kapan saja.
          </p>
          <button className="btn primary full" onClick={onExit}>
            SIMPAN & KELUAR
          </button>
          <button className="btn ghost full" onClick={() => setExit(false)}>
            TETAP BELAJAR
          </button>
        </Modal>
      )}
    </div>
  );
}

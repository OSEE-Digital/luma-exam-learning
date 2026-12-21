import React from "react";
import { Icon, Mascot } from "../components/UI";
import "../practice.css";

const reviewDate = (day) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));

const statusLabel = (status) =>
  status === "reinforce"
    ? "Perlu penguatan"
    : status === "baseline"
      ? "Mulai jadwal ulasan"
      : "Waktunya diulas";

const statusNote = (item) =>
  item.status === "baseline"
    ? "Pelajaran lama ini belum punya catatan jadwal ulasan. Mulai dari satu sesi."
    : item.status === "reinforce"
      ? `${item.lastMistakes} kesalahan pada sesi tuntas terakhir. Coba lagi tanpa kehilangan hati.`
      : `Jadwal ulasan: ${reviewDate(item.dueDay)}.`;

export default function Practice({ data, onStart, busy }) {
  const review = data.review;
  const available = data.units
    .flatMap((u) => u.lessons)
    .filter((l) => l.status !== "locked");
  return (
    <div className="prac">
      <section className="prac-hero">
        <div className="prac-hero-main">
          <span className="eyebrow">TAK ADA LANGKAH YANG SIA-SIA</span>
          <h1>Ulangi. Pahami. Kuasai.</h1>
          <p className="prac-hero-sub">
            Ruang aman untuk salah. Latihan tanpa kehilangan hati — selesaikan
            satu sesi, pulihkan satu hati.
          </p>
          <div className="prac-hero-meta">
            <span className="prac-badge ok">
              <Icon name="heart" filled size={14} /> +1 HATI
            </span>
            <span className="prac-badge">
              Tanpa XP · tanpa buka pelajaran baru
            </span>
          </div>
        </div>
        <div className="prac-hero-mascot">
          <Mascot
            size={154}
            speech="Ruang aman untuk salah!"
            tips={[
              "Ruang aman untuk salah!",
              "Selesaikan satu sesi, pulihkan satu hati.",
              "Pelan-pelan, kamu pasti bisa.",
            ]}
          />
        </div>
      </section>

      <section className="prac-review" aria-labelledby="review-heading">
        <div className="prac-review-head">
          <span className="prac-review-mark">
            <Icon name="book" size={22} />
          </span>
          <div>
            <span className="eyebrow">SEDIKIT DEMI SEDIKIT, DIINGAT LAGI</span>
            <h2 id="review-heading">Ulasan untuk hari ini</h2>
          </div>
        </div>
        {review ? (
          <>
            <p data-testid="review-summary" className="prac-review-summary">
              {review.dueCount} jatuh tempo · {review.baselineCount} belum
              dijadwalkan · Jadwal WIB
            </p>
            <p className="prac-review-intro">
              Pelajaran dengan kesalahan pada sesi tuntas terakhir disarankan
              untuk penguatan. Ulasan bersih berikutnya dijadwalkan bertahap;
              mengulang lebih awal tidak memperpanjang jedanya.
            </p>
            {review.recommendations.length ? (
              <div className="prac-review-list">
                {review.recommendations.map((item) => (
                  <article
                    key={item.lessonId}
                    className={`prac-review-card ${item.status}`}
                    data-review-lesson={item.lessonId}
                  >
                    <div className="prac-review-card-body">
                      <span className={`prac-status ${item.status}`}>
                        {statusLabel(item.status)}
                      </span>
                      <h3>{item.title}</h3>
                      <p>{statusNote(item)}</p>
                    </div>
                    <button
                      className="prac-review-start"
                      type="button"
                      disabled={busy}
                      aria-label={`Ulas ${item.title}`}
                      onClick={() => onStart(item.lessonId, "practice")}
                    >
                      ULAS SEKARANG <Icon name="arrow" size={18} />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="prac-review-empty" data-testid="review-empty">
                {data.completedLessons === 0
                  ? "Selesaikan satu pelajaran untuk memulai jadwal ulasanmu. Latihan pemulih tetap tersedia di bawah."
                  : "Belum ada ulasan yang perlu dikerjakan sekarang. Kamu tetap boleh berlatih lebih awal."}
              </p>
            )}
            {review.upcoming.length > 0 && (
              <div className="prac-upcoming" data-testid="review-upcoming">
                <h3>Berikutnya · {review.upcomingCount} pelajaran</h3>
                <div className="prac-upcoming-list">
                  {review.upcoming.map((item) => (
                    <article
                      className="prac-upcoming-card"
                      data-review-lesson={item.lessonId}
                      key={item.lessonId}
                    >
                      <div>
                        <h4>{item.title}</h4>
                        <p>
                          Ulas lagi pada{" "}
                          <strong>{reviewDate(item.dueDay)}</strong>
                        </p>
                      </div>
                      <span className="prac-upcoming-icon">
                        <Icon name="book" size={20} />
                      </span>
                    </article>
                  ))}
                </div>
              </div>
            )}
            <p className="prac-disclaimer">
              Jadwal ini panduan latihan tingkat pelajaran, bukan nilai
              penguasaan atau prediksi skor ujian. Ulasan memakai aturan latihan
              pemulih: tanpa XP atau membuka pelajaran baru.
            </p>
          </>
        ) : (
          <p>
            Jadwal ulasan belum tersedia. Muat ulang halaman setelah pembaruan.
          </p>
        )}
      </section>

      <div className="prac-section-head">
        <div>
          <span className="eyebrow">LATIHAN PEMULIH</span>
          <h2>Pilih latihanmu</h2>
        </div>
        <span className="prac-count">{available.length} tersedia</span>
      </div>
      <div className="prac-list">
        {available.map((l) => (
          <button
            key={l.id}
            className="prac-row"
            onClick={() => onStart(l.id, "practice")}
            disabled={busy}
            aria-label={`Latihan ${l.title}`}
          >
            <span className="prac-icon">
              <Icon name={l.status === "done" ? "book" : "star"} size={24} />
            </span>
            <span className="prac-row-body">
              <strong>{l.title}</strong>
              <small>
                {l.description} · {l.questions} tantangan
              </small>
            </span>
            <span className="prac-row-arrow">
              <Icon name="arrow" />
            </span>
          </button>
        ))}
      </div>
      <p className="muted-note">
        Latihan pemulih tidak memberi XP atau membuka pelajaran berikutnya.
        Streak tetap dihitung saat sesi tuntas.
      </p>
    </div>
  );
}

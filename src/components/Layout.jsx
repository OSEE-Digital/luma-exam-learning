import React, { useState } from "react";
import { Brand, Icon, Mascot, Modal } from "./UI";
import { CharacterAvatar } from "./Avatar";
import { formatDate } from "../format";

const ROLE_LABEL = { murid: "Murid", guru: "Guru", admin: "Admin" };

export default function Layout({ page, data, navigate, children }) {
  const [info, setInfo] = useState(null),
    u = data.user;
  const menu = [
    ["roadmap", "guide", "Roadmap"],
    ["padepokan", "star", "Padepokan"],
    ["vouchers", "trophy", "Voucher"],
    ["payment", "flag", "Pembayaran"],
    ["bank", "target", "Bank Soal"],
    ["quiz-session", "star", "Kuis"],
    ["courses", "book", "Jalur"],
    ["learn", "home", "Belajar"],
    ["practice", "practice", "Latihan"],
    ["profile", "user", "Profil"],
  ];
  const topbarTitle =
    page === "padepokan"
      ? "Padepokan · TOEFL"
      : page === "courses" || !u.activeCourseId
        ? "Tujuan belajarmu"
        : data.course?.name || "Bahasa Inggris";
  const topbarNote =
    page === "padepokan"
      ? "Siklus 7 Hari"
      : page === "courses" || !u.activeCourseId
        ? "Pilih jalur · simpan langkah"
        : data.course?.availability === "legacy"
          ? "Prototipe awal · A1"
          : "Starter lessons · pratinjau";
  const topbarFlag =
    page === "padepokan"
      ? "PD"
      : page === "courses" || !u.activeCourseId
        ? "GO"
        : data.course?.badge || "EN";
  return (
    <div className={`app-shell page-${page}`}>
      <aside className="sidebar">
        <a href="#/learn" className="brand-link" aria-label="Sinau — beranda">
          <Brand />
        </a>
        <a
          href="#/profile"
          className="sidebar-user"
          title={u.email || u.name}
          aria-label={`Profil ${u.name}`}
        >
          <CharacterAvatar
            avatarId={u.avatarId || "kura-kura"}
            size={36}
            label={u.name ? `Avatar ${u.name}` : undefined}
          />
          <span className="sidebar-user-main">
            <span className="sidebar-user-name">{u.name}</span>
            <span className="sidebar-user-role">
              {ROLE_LABEL[u.role] ?? "Murid"}
            </span>
          </span>
          <span className="sidebar-user-chevron" aria-hidden="true">
            ›
          </span>
        </a>
        <nav aria-label="Navigasi utama">
          {menu.map(([id, icon, label]) => (
            <a
              key={id}
              aria-label={label}
              href={`#/${id}`}
              className={page === id ? "nav-item active" : "nav-item"}
              aria-current={page === id ? "page" : undefined}
            >
              <Icon name={icon} size={27} />
              <span>{label}</span>
              {id === "learn" && <span className="nav-dot" />}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="seed-icon">
            <Icon name="leaf" size={25} />
          </div>
          <strong>Sedikit setiap hari.</strong>
          <p>
            Langkah kecilmu hari ini
            <br />
            tetap berarti.
          </p>
          <span className="beta-label">SINAU · VERSI AWAL</span>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <div className="course-label">
            <span
              className={`english-flag ${
                page === "padepokan"
                  ? "flag-orange"
                  : page === "courses" || !u.activeCourseId
                    ? "flag-go"
                    : `flag-${data.course?.color || "green"}`
              }`}
              aria-hidden="true"
            >
              {topbarFlag}
            </span>
            <div>
              <strong title={topbarTitle}>{topbarTitle}</strong>
              <small>{topbarNote}</small>
            </div>
          </div>
          <div className="top-stats">
            <button
              className="stat orange"
              onClick={() => setInfo("streak")}
              aria-label={`Streak ${u.streak} hari`}
            >
              <Icon name="flame" filled />
              <b>{u.streak}</b>
            </button>
            <span className="stat blue" aria-label={`${u.xp} XP`}>
              <Icon name="practice" filled />
              <b>{u.xp}</b>
            </span>
            <button
              className="stat pink"
              onClick={() => setInfo("hearts")}
              aria-label={`${u.hearts} hati tersisa`}
            >
              <Icon name="heart" filled />
              <b>{u.hearts}</b>
            </button>
          </div>
        </header>
        <div className="workspace">
          <main className="main-content" id="main-content">
            {children}
          </main>
          <aside className="rightbar">
            <section className="goal-card">
              <div className="card-title">
                <h2>Target hari ini</h2>
                <Icon name="target" size={25} />
              </div>
              <div className="goal-line">
                <Icon name="practice" filled size={36} />
                <div>
                  <strong>
                    {data.todayXp} <span>/ {u.dailyGoal} XP</span>
                  </strong>
                  <p>
                    {data.todayXp >= u.dailyGoal
                      ? "Target tercapai. Hebat!"
                      : "Satu langkah lagi menuju konsisten."}
                  </p>
                </div>
              </div>
              <div
                className="meter"
                role="progressbar"
                aria-label="Target XP harian"
                aria-valuemin={0}
                aria-valuemax={u.dailyGoal}
                aria-valuenow={Math.min(data.todayXp, u.dailyGoal)}
              >
                <span
                  style={{
                    width: `${Math.min(100, (data.todayXp / u.dailyGoal) * 100)}%`,
                  }}
                />
              </div>
            </section>
            <section className="streak-card">
              <div className="card-title">
                <h2>Jaga langkahmu</h2>
                <Icon name="flame" className="orange" filled />
              </div>
              <p>
                {u.streak
                  ? `${u.streak} hari berturut-turut. Lanjutkan!`
                  : "Hari pertama selalu istimewa."}
              </p>
              <div className="week">
                {data.week.map((d) => (
                  <div key={d.day}>
                    <span>
                      {new Date(d.day + "T12:00:00+07:00")
                        .toLocaleDateString("id-ID", { weekday: "short" })
                        .slice(0, 1)}
                    </span>
                    <i
                      className={d.active ? "day active" : "day"}
                      title={formatDate(d.day)}
                    >
                      {d.active ? <Icon name="check" size={17} /> : <span />}
                    </i>
                  </div>
                ))}
              </div>
              <small>Kalender belajar mengikuti WIB.</small>
            </section>
            <section className="buddy-card">
              <Mascot
                size={148}
                variant="menyapa"
                speech="Satu langkah kecil tetap berarti!"
                tips={[
                  "Tak perlu sempurna. Salah hari ini, lebih paham besok.",
                  "Satu langkah kecil tetap berarti!",
                  "Aku temani sampai kamu siap latihan.",
                ]}
              />
              <h2>Tak perlu sempurna.</h2>
              <p>
                Salah hari ini, lebih paham besok.
                <br />
                Yuk, latihan tanpa kehilangan hati.
              </p>
              <button
                className="btn secondary full"
                onClick={() => navigate("practice")}
              >
                AYO LATIHAN
              </button>
            </section>
            <div className="sidebar-disclaimer">
              Belajar dengan konten orisinal.
              <br />
              Tidak berafiliasi dengan Duolingo, ETS, atau IELTS.
            </div>
          </aside>
        </div>
      </div>
      {info && (
        <Modal
          title={
            info === "hearts"
              ? "Ruang untuk mencoba"
              : "Satu hari, satu langkah"
          }
          onClose={() => setInfo(null)}
        >
          <div
            className={`modal-stat ${info === "hearts" ? "pink" : "orange"}`}
          >
            <Icon
              name={info === "hearts" ? "heart" : "flame"}
              filled
              size={48}
            />
            <strong>
              {info === "hearts"
                ? `${u.hearts} / 5 hati`
                : `${u.streak} hari streak`}
            </strong>
          </div>
          <p>
            {info === "hearts"
              ? "Jawaban salah dalam pelajaran memakai satu hati. Selesaikan latihan untuk memulihkan satu hati. Latihan tidak mengurangi hati."
              : "Selesaikan satu pelajaran atau latihan setiap hari untuk menjaga streak. Pengulangan pada hari yang sama tidak menambah hari. Kalender mengikuti WIB."}
          </p>
          <button
            className="btn primary full"
            onClick={() => {
              setInfo(null);
              if (info === "hearts") navigate("practice");
            }}
          >
            {info === "hearts" ? "PULIHKAN LEWAT LATIHAN" : "MENGERTI"}
          </button>
        </Modal>
      )}
    </div>
  );
}

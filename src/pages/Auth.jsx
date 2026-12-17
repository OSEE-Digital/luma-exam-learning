import React, { useState } from "react";
import { api } from "../api";
import { Brand, Mascot, Icon } from "../components/UI";
import { AVATAR_CATALOG, CharacterAvatar } from "../components/Avatar";
import "../auth.css";

export default function Auth({ onAuthenticated }) {
  const [mode, setMode] = useState("register"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [goal, setGoal] = useState(20),
    [role, setRole] = useState("student"),
    [avatarId, setAvatarId] = useState("luma-turtle");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await api(`/auth/${mode}`, {
        method: "POST",
        body: {
          ...data,
          ...(mode === "register" ? { dailyGoal: goal, role, avatarId } : {}),
        },
      });
      onAuthenticated(r.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="au">
      <header className="au-header">
        <Brand />
        <button
          className="btn ghost au-switch"
          onClick={() => {
            setMode(mode === "register" ? "login" : "register");
            setError("");
          }}
        >
          {mode === "register" ? "SUDAH PUNYA AKUN?" : "BUAT AKUN BARU"}
        </button>
      </header>
      <main className="au-main">
        <section className="au-story">
          <span className="au-speech">Pelan-pelan juga sampai.</span>
          <div className="au-mascot">
            <span className="au-orbit one">hello!</span>
            <Mascot size={230} />
            <span className="au-orbit two">halo!</span>
          </div>
          <h1>
            Langkah kecil.
            <br />
            <span>Dunia lebih luas.</span>
          </h1>
          <p>
            Bahasa Inggris jadi kebiasaan kecil yang seru.
            <br />
            Satu pelajaran, satu pencapaian baru.
          </p>
          <div className="au-benefits">
            <span>
              <Icon name="check" />
              Latihan singkat
            </span>
            <span>
              <Icon name="check" />
              Progress milikmu
            </span>
          </div>
        </section>
        <section className="au-panel">
          <div className="au-panel-head">
            <span className="eyebrow">BAHASA INGGRIS · UNTUK PEMULA</span>
            <h2>
              {mode === "register"
                ? "Mulai cerita barumu."
                : "Senang kamu kembali!"}
            </h2>
            <p>
              {mode === "register"
                ? "Buat akun, lalu ambil langkah pertamamu."
                : "Masuk dan lanjutkan langkah terakhir."}
            </p>
          </div>
          <form onSubmit={submit} key={mode} className="au-form">
            {mode === "register" && (
              <>
                <fieldset className="au-fieldset">
                  <legend>Daftar sebagai</legend>
                  <div className="au-roles">
                    {[
                      ["student", "Murid", "Belajar, kuis & tanya guru"],
                      ["teacher", "Guru", "Kelola kuis & jawab murid"],
                    ].map(([val, label, sub]) => (
                      <button
                        key={val}
                        type="button"
                        className={
                          role === val ? "au-role selected" : "au-role"
                        }
                        aria-pressed={role === val}
                        disabled={busy}
                        onClick={() => setRole(val)}
                      >
                        <strong>{label}</strong>
                        <span>{sub}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="au-field">
                  <span>Nama panggilan</span>
                  <input
                    name="name"
                    autoComplete="nickname"
                    placeholder="Panggil kamu siapa?"
                    minLength={2}
                    maxLength={40}
                    required
                    disabled={busy}
                  />
                </label>
                <fieldset className="au-fieldset au-avatars">
                  <legend>Pilih karakter avatar</legend>
                  <div className="au-avatar-strip">
                    {AVATAR_CATALOG.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        className={
                          avatarId === av.id
                            ? "au-avatar selected"
                            : "au-avatar"
                        }
                        aria-label={`Pilih avatar ${av.name}`}
                        aria-pressed={avatarId === av.id}
                        disabled={busy}
                        onClick={() => setAvatarId(av.id)}
                        title={av.name}
                      >
                        <CharacterAvatar avatarId={av.id} size={40} />
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            <label className="au-field">
              <span>Email</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                required
                maxLength={254}
                disabled={busy}
              />
            </label>
            <label className="au-field" htmlFor="password">
              <span>Kata sandi</span>
            </label>
            <div className="au-password">
              <input
                id="password"
                name="password"
                type={show ? "text" : "password"}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                placeholder="Minimal 10 karakter"
                minLength={10}
                maxLength={128}
                required
                disabled={busy}
              />
              <button
                type="button"
                aria-label={
                  show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                }
                onClick={() => setShow(!show)}
              >
                <Icon name="eye" size={22} />
              </button>
            </div>
            {mode === "register" && (
              <fieldset className="au-fieldset au-goals">
                <legend>Target kecilmu setiap hari</legend>
                <div className="au-goal-grid">
                  {[10, 20, 30].map((n, i) => (
                    <button
                      key={n}
                      type="button"
                      className={goal === n ? "au-goal selected" : "au-goal"}
                      aria-pressed={goal === n}
                      onClick={() => setGoal(n)}
                    >
                      <strong>{n} XP</strong>
                      <span>{["Santai", "Konsisten", "Semangat"][i]}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="btn primary full au-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? "SEBENTAR…" : mode === "register" ? "BUAT AKUN" : "MASUK"}
              <Icon name="arrow" size={19} />
            </button>
          </form>
          <p className="au-note">
            Akun disimpan di server Luma, bukan akun Duolingo. Gunakan kata
            sandi khusus untuk versi awal ini. Verifikasi email dan reset kata
            sandi belum tersedia.
          </p>
        </section>
      </main>
      <footer className="au-footer">
        Dibuat untuk langkah pertamamu.{" "}
        <span>Konten orisinal · Tidak berafiliasi dengan Duolingo</span>
      </footer>
    </div>
  );
}

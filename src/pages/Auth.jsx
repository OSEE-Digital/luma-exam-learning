import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Brand, Icon } from "../components/UI";
import AvatarPicker from "../components/AvatarPicker";
import {
  CharacterAvatar,
  DEFAULT_AVATAR_ID,
  getAvatarMeta,
} from "../components/Avatar";
import "../auth.css";

function computeAuthScale() {
  if (typeof window === "undefined") return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw < 1000) return null;
  const scale = Math.max(vw / 1344, vh / 756);
  const visibleWidth = vw / scale;
  const visibleHeight = vh / scale;
  if (visibleWidth < 940 || visibleHeight < 725) return null;
  return Math.round(scale * 10000) / 10000;
}
export default function Auth({ onAuthenticated }) {
  const [scale, setScale] = useState(computeAuthScale);
  const scaled = scale !== null;
  useEffect(() => {
    const onResize = () => setScale(computeAuthScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [mode, setMode] = useState("register"),
    [role, setRole] = useState("murid"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [goal, setGoal] = useState(20),
    [avatarId, setAvatarId] = useState(DEFAULT_AVATAR_ID);
  const isLogin = mode === "login";
  const selectedAvatarMeta = getAvatarMeta(avatarId);
  const speechTips = isLogin
    ? [
        "Senang melihatmu lagi.",
        "Lanjutkan dari tempat kamu berhenti.",
        "Aku temani, pelan-pelan ya!",
      ]
    : [
        "Pelan-pelan juga sampai.",
        "Bahasa Inggris jadi kebiasaan kecil yang seru.",
        "Aku temani dari langkah pertama!",
      ];
  const [speechStep, setSpeechStep] = useState(0);
  const [hop, setHop] = useState(false);
  const hopTimer = useRef(null);
  useEffect(() => () => clearTimeout(hopTimer.current), []);
  useEffect(() => {
    setSpeechStep(0);
  }, [mode]);
  function pokeMascot() {
    setSpeechStep((step) => (step + 1) % speechTips.length);
    setHop(true);
    clearTimeout(hopTimer.current);
    hopTimer.current = setTimeout(() => setHop(false), 560);
  }
  function switchMode(next) {
    setMode(next);
    setError("");
    setShow(false);
  }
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
          ...(mode === "register" ? { dailyGoal: goal, avatarId, role } : {}),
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
    <div className={scaled ? "au-viewport is-scaled" : "au-viewport"}>
      <div
        className={
          (isLogin ? "au is-login" : "au is-register") +
          (scaled ? " is-scaled" : "")
        }
        style={scaled ? { transform: `scale(${scale})` } : undefined}
      >
        <header className="au-header">
          <Brand />
          <button
            className="btn ghost au-switch"
            type="button"
            onClick={() => switchMode(isLogin ? "register" : "login")}
          >
            {isLogin ? "BUAT AKUN BARU" : "SUDAH PUNYA AKUN?"}
          </button>
        </header>
        <main className="au-main">
          <section className="au-story">
            <span className="au-speech" aria-live="polite">
              {speechTips[speechStep % speechTips.length]}
            </span>
            <div className="au-mascot">
              <button
                type="button"
                className="au-mascot-btn"
                onClick={pokeMascot}
                aria-label="Kura-kura Sinau — klik untuk pesan semangat"
                title="Klik aku untuk pesan semangat!"
              >
                <img
                  className={hop ? "au-mascot-art hop" : "au-mascot-art"}
                  src="/sinau/mascot-auth.png?v=2"
                  alt=""
                  width="322"
                  height="261"
                  draggable="false"
                />
              </button>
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
          <section className={isLogin ? "au-panel is-login" : "au-panel"}>
            <div className="au-panel-head">
              <span className="eyebrow">
                {isLogin
                  ? "SELAMAT DATANG KEMBALI"
                  : "BAHASA INGGRIS · UNTUK PEMULA"}
              </span>
              <h2>{isLogin ? "Masuk ke akunmu." : "Mulai cerita barumu."}</h2>
              {isLogin && (
                <p>
                  Lanjutkan langkah belajar dari tempat kamu berhenti. Semua
                  progress-mu tetap tersimpan.
                </p>
              )}
            </div>
            <form
              onSubmit={submit}
              key={mode}
              className="au-form"
              aria-busy={busy}
            >
              {!isLogin && (
                <>
                  <fieldset className="au-roles-field">
                    <legend>DAFTAR SEBAGAI</legend>
                    <div className="au-roles">
                      <button
                        type="button"
                        className={
                          role === "murid" ? "au-role selected" : "au-role"
                        }
                        aria-pressed={role === "murid"}
                        disabled={busy}
                        onClick={() => {
                          setRole("murid");
                          setError("");
                        }}
                      >
                        Murid
                      </button>
                      <button
                        type="button"
                        className={
                          role === "guru" ? "au-role selected" : "au-role"
                        }
                        aria-pressed={role === "guru"}
                        disabled={busy}
                        onClick={() => {
                          setRole("guru");
                          setError("");
                        }}
                      >
                        Guru
                      </button>
                    </div>
                    <p id="au-role-hint" className="au-role-hint au-sr">
                      {role === "guru"
                        ? "Akun guru langsung membuka dashboard untuk mengelola materi dan memantau murid."
                        : "Belajar mandiri dengan roadmap 7 hari dan latihan singkat."}
                    </p>
                  </fieldset>
                  <label className="au-field au-name-field">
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
                  <fieldset className="au-fieldset au-avatar-field">
                    <legend>PILIH KARAKTER AVATAR</legend>
                    <div className="au-avatar-preview">
                      <span className="au-avatar-preview-art">
                        <CharacterAvatar
                          avatarId={avatarId}
                          size={48}
                          label={`Avatar ${selectedAvatarMeta.name}`}
                        />
                      </span>
                      <span className="au-avatar-preview-text">
                        <strong>{selectedAvatarMeta.name}</strong>
                        <span>{selectedAvatarMeta.tagline}</span>
                      </span>
                      <span className="au-avatar-preview-check">
                        <Icon name="check" size={11} /> Dipilih
                      </span>
                    </div>
                    <AvatarPicker
                      compact
                      showHeader={false}
                      showNames={false}
                      value={avatarId}
                      onChange={setAvatarId}
                      disabled={busy}
                    />
                  </fieldset>
                </>
              )}
              {isLogin ? (
                <div className="au-login-fields">
                  <label className="au-field au-field-login" htmlFor="email">
                    <span>Email</span>
                    <span className="au-input-wrap">
                      <Icon name="mail" size={18} />
                      <input
                        id="email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        autoComplete="email"
                        placeholder="nama@email.com"
                        required
                        maxLength={254}
                        disabled={busy}
                        aria-invalid={Boolean(error)}
                      />
                    </span>
                  </label>
                  <div className="au-field au-field-login">
                    <label htmlFor="password">Kata sandi</label>
                    <div className="au-input-wrap au-password">
                      <Icon name="lock" size={18} />
                      <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Masukkan kata sandi"
                        minLength={10}
                        maxLength={128}
                        required
                        disabled={busy}
                        aria-invalid={Boolean(error)}
                      />
                      <button
                        type="button"
                        aria-label={
                          show
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        aria-pressed={show}
                        onClick={() => setShow(!show)}
                      >
                        <Icon name="eye" size={19} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="au-row">
                  <label className="au-field au-field-email" htmlFor="email">
                    <span className="au-sr">Email</span>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="Email"
                      required
                      maxLength={254}
                      disabled={busy}
                    />
                  </label>
                  <div className="au-field au-field-password">
                    <label className="au-sr" htmlFor="password">
                      Kata sandi
                    </label>
                    <div className="au-password">
                      <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Kata sandi"
                        minLength={10}
                        maxLength={128}
                        required
                        disabled={busy}
                      />
                      <button
                        type="button"
                        aria-label={
                          show
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        onClick={() => setShow(!show)}
                      >
                        <Icon name="eye" size={18} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {!isLogin && (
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
                <p className="form-error au-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="btn primary full au-submit"
                type="submit"
                disabled={busy}
              >
                {busy ? "SEBENTAR…" : isLogin ? "MASUK" : "BUAT AKUN"}
                <Icon name="arrow" size={isLogin ? 18 : 15} />
              </button>
            </form>
            {isLogin ? (
              <p className="au-login-alt">
                Belum punya akun?{" "}
                <button
                  type="button"
                  className="au-link"
                  onClick={() => switchMode("register")}
                >
                  Daftar sekarang
                </button>
              </p>
            ) : (
              <p className={`au-guru-note au-role-note is-${role}`}>
                {role === "guru"
                  ? "Akun Guru langsung membuka dashboard guru. Akun Admin tetap dibuat oleh Admin."
                  : "Akun Murid membuka roadmap 7 hari, Padepokan, dan latihan singkat."}
              </p>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

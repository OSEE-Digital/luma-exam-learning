import React, { useState, useEffect } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import AvatarPicker from "../components/AvatarPicker";
import {
  CharacterAvatar,
  DEFAULT_AVATAR_ID,
  getAvatarMeta,
} from "../components/Avatar";
import "../features.css";
import "../profile-edit.css";
import "../osee.css";

export default function Profile({ data, onRefresh, onLogout }) {
  const [name, setName] = useState(data.user.name),
    [goal, setGoal] = useState(data.user.dailyGoal),
    [avatarId, setAvatarId] = useState(data.user.avatarId || DEFAULT_AVATAR_ID),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);

  useEffect(() => {
    setName(data.user.name);
    setGoal(data.user.dailyGoal);
    setAvatarId(data.user.avatarId || DEFAULT_AVATAR_ID);
  }, [data.user.name, data.user.dailyGoal, data.user.avatarId]);

  const selectedAvatarMeta = getAvatarMeta(avatarId || DEFAULT_AVATAR_ID);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api("/profile", {
        method: "PATCH",
        body: { name, dailyGoal: goal },
      });
      if (avatarId !== (data.user.avatarId || DEFAULT_AVATAR_ID)) {
        await api("/profile/identity", {
          method: "PATCH",
          body: { name: name.trim(), avatarId },
        });
      }
      await onRefresh();
      setSaved(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const completedLessons =
    data.allCompletedLessons ?? data.completedLessons ?? 0;
  const courseLabel = data.user.activeCourseId
    ? data.course?.name
    : "Belum memilih jalur";

  return (
    <div className="prf-shell">
      <header className="prf-heading">
        <div>
          <span className="c4-eyebrow">
            <Icon name="user" size={13} /> INI PERJALANANMU
          </span>
          <h1>Profil belajarmu</h1>
          <p>
            Kelola identitas, avatar, dan ritme belajar yang nyaman untukmu.
          </p>
        </div>
        <div className="prf-heading-actions">
          <a className="btn secondary small" href="#/profile-edit">
            <Icon name="user" size={14} /> Ubah nama &amp; avatar
          </a>
        </div>
      </header>

      <section className="prf-hero">
        <div className="prf-hero-id">
          <span className="prf-hero-avatar">
            <CharacterAvatar
              avatarId={avatarId || DEFAULT_AVATAR_ID}
              size={92}
              label={data.user.name ? `Avatar ${data.user.name}` : undefined}
            />
          </span>
          <div className="prf-hero-text">
            <span className="prf-hero-eyebrow">PROFIL MURID</span>
            <h2>{data.user.name}</h2>
            <span className="prf-hero-email">{data.user.email}</span>
            <div className="prf-hero-chips">
              <span className="prf-chip is-course">
                <Icon name="book" size={12} /> {courseLabel}
              </span>
              <span className="prf-chip">
                <Icon name="flame" size={12} /> {data.user.streak} hari streak
              </span>
              <span className="prf-chip is-muted">
                <Icon name="target" size={12} /> Target {goal} XP/hari
              </span>
            </div>
          </div>
        </div>
        <div className="prf-hero-actions">
          <a className="btn secondary small" href="#/avatar">
            <Icon name="user" size={14} /> Ganti Avatar
          </a>
        </div>
      </section>

      <section className="prf-stats" aria-label="Statistik belajar">
        <div className="prf-stat">
          <span className="prf-stat-icon is-blue">
            <Icon name="practice" size={18} />
          </span>
          <div>
            <span>Total XP</span>
            <strong>{data.user.xp}</strong>
            <small>akumulasi latihan</small>
          </div>
        </div>
        <div className="prf-stat">
          <span className="prf-stat-icon is-orange">
            <Icon name="flame" size={18} />
          </span>
          <div>
            <span>Hari streak</span>
            <strong>{data.user.streak}</strong>
            <small>belajar beruntun</small>
          </div>
        </div>
        <div className="prf-stat">
          <span className="prf-stat-icon is-green">
            <Icon name="book" size={18} />
          </span>
          <div>
            <span>Pelajaran tuntas</span>
            <strong>{completedLessons}</strong>
            <small>selesai dipelajari</small>
          </div>
        </div>
        <div className="prf-stat">
          <span className="prf-stat-icon is-purple">
            <Icon name="target" size={18} />
          </span>
          <div>
            <span>Target harian</span>
            <strong>
              {goal}
              <em> XP</em>
            </strong>
            <small>per hari</small>
          </div>
        </div>
      </section>

      <div className="prf-layout">
        <form className="c4-panel prf-form" onSubmit={save}>
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Atur profil &amp; ritme</span>
              <span className="c4-panel-sub">
                Perubahan langsung diterapkan ke akunmu
              </span>
            </div>
          </header>

          {error && (
            <div className="c4-notice is-error" role="alert">
              <Icon name="close" size={15} /> {error}
            </div>
          )}
          {saved && (
            <div className="c4-notice is-ok" role="status">
              <Icon name="check" size={15} /> Profil tersimpan.
            </div>
          )}

          <label className="prf-field">
            <span>Nama panggilan</span>
            <div className="prf-input">
              <Icon name="user" size={15} />
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
                minLength={2}
                maxLength={40}
                required
                disabled={busy}
              />
            </div>
          </label>

          <div className="prf-avatar-block">
            <div className="prf-avatar-head">
              <div>
                <span className="prf-block-label">Karakter avatar</span>
                <span className="prf-block-sub">
                  Ganti teman belajarmu kapan saja
                </span>
              </div>
              <span className="prf-avatar-selected">
                <CharacterAvatar
                  avatarId={avatarId || DEFAULT_AVATAR_ID}
                  size={30}
                  label={`Avatar ${selectedAvatarMeta.name}`}
                />
                {selectedAvatarMeta.name}
              </span>
            </div>
            <AvatarPicker
              compact
              showHeader={false}
              showNames={false}
              value={avatarId || DEFAULT_AVATAR_ID}
              onChange={(id) => {
                setAvatarId(id);
                setSaved(false);
              }}
              disabled={busy}
              title="Pilih Karaktermu"
              subtitle="Ganti teman belajarmu kapan saja."
            />
          </div>

          <fieldset className="prf-goals">
            <legend>Target harian</legend>
            <div>
              {[10, 20, 30].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} XP`}
                  aria-pressed={goal === n}
                  className={goal === n ? "prf-goal selected" : "prf-goal"}
                  disabled={busy}
                  onClick={() => {
                    setGoal(n);
                    setSaved(false);
                  }}
                >
                  <strong>{n} XP</strong>
                  <span>per hari</span>
                </button>
              ))}
            </div>
          </fieldset>
          <p className="prf-hint">
            Hari belajar berganti pukul 00.00 WIB. Pilih target yang terasa
            ringan untuk diulang.
          </p>

          <div className="prf-form-actions">
            <button
              className="btn primary small prf-save"
              disabled={busy}
              type="submit"
            >
              {busy ? (
                "Menyimpan…"
              ) : (
                <>
                  <Icon name="check" size={14} /> Simpan perubahan
                </>
              )}
            </button>
            <span className="prf-hint">
              Progress tersimpan di akunmu dan tetap ada setelah masuk lagi.
            </span>
          </div>
        </form>

        <aside className="prf-side">
          <section className="c4-panel prf-info-panel">
            <header className="c4-panel-head">
              <div>
                <span className="c4-panel-title">Info akun</span>
                <span className="c4-panel-sub">Ringkasan akun aktif</span>
              </div>
            </header>
            <div className="prf-info-list">
              <div className="prf-info-row">
                <span className="prf-info-ico">
                  <Icon name="mail" size={14} />
                </span>
                <div>
                  <span>Email</span>
                  <strong>{data.user.email}</strong>
                </div>
              </div>
              <div className="prf-info-row">
                <span className="prf-info-ico">
                  <Icon name="book" size={14} />
                </span>
                <div>
                  <span>Jalur belajar</span>
                  <strong>{courseLabel}</strong>
                </div>
              </div>
              <div className="prf-info-row">
                <span className="prf-info-ico">
                  <Icon name="target" size={14} />
                </span>
                <div>
                  <span>Target harian</span>
                  <strong>{goal} XP per hari</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="c4-panel prf-session-panel">
            <header className="c4-panel-head">
              <div>
                <span className="c4-panel-title">Sesi akun</span>
                <span className="c4-panel-sub">
                  Keluar dengan aman dari perangkat ini
                </span>
              </div>
            </header>
            <button
              className="btn small prf-logout"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await onLogout();
                } catch (e) {
                  setError(e.message);
                  setBusy(false);
                }
              }}
            >
              <Icon name="exit" size={16} />
              Keluar dari akun
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

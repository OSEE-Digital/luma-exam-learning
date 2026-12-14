import React, { useState, useEffect } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import {
  AVATAR_CATALOG,
  CharacterAvatar,
  getAvatarMeta,
} from "../components/Avatar";

export default function Profile({ data, onRefresh, onLogout }) {
  const [name, setName] = useState(data.user.name),
    [goal, setGoal] = useState(data.user.dailyGoal),
    [role, setRole] = useState(data.user.role || "student"),
    [avatarId, setAvatarId] = useState(data.user.avatarId || "luma-turtle"),
    [bio, setBio] = useState(data.user.bio || ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);

  useEffect(() => {
    setName(data.user.name);
    setGoal(data.user.dailyGoal);
    setRole(data.user.role || "student");
    setAvatarId(data.user.avatarId || "luma-turtle");
    setBio(data.user.bio || "");
  }, [
    data.user.name,
    data.user.dailyGoal,
    data.user.role,
    data.user.avatarId,
    data.user.bio,
  ]);

  const activeAvatar = getAvatarMeta(avatarId);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api("/profile", {
        method: "PATCH",
        body: { name, dailyGoal: goal, role, avatarId, bio },
      });
      await onRefresh();
      setSaved(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">INI PERJALANANMU</span>
          <h1>Profil belajarmu</h1>
        </div>
      </div>
      <div className="profile-intro">
        <CharacterAvatar
          avatarId={avatarId}
          size={84}
          className="profile-hero-avatar"
          label={`Avatar ${data.user.name}`}
        />
        <div>
          <div className="profile-name-row">
            <h2>{data.user.name}</h2>
            <span
              className={`role-pill ${role === "teacher" ? "teacher" : "student"}`}
            >
              {role === "teacher" ? "Guru" : "Murid"}
            </span>
          </div>
          <p>{data.user.email}</p>
          {data.user.bio && <p className="profile-bio">{data.user.bio}</p>}
          <span className="level-badge">
            {data.user.activeCourseId
              ? data.course?.name
              : "Belum memilih jalur"}
          </span>
        </div>
      </div>
      <div className="profile-stats">
        <div>
          <Icon name="practice" className="blue" />
          <strong>{data.user.xp}</strong>
          <span>Total XP</span>
        </div>
        <div>
          <Icon name="flame" className="orange" />
          <strong>{data.user.streak}</strong>
          <span>Hari streak</span>
        </div>
        <div>
          <Icon name="book" className="green" />
          <strong>{data.allCompletedLessons ?? data.completedLessons}</strong>
          <span>Pelajaran tuntas</span>
        </div>
      </div>
      <form className="profile-form" onSubmit={save}>
        <h2>Atur profil &amp; ritmemu</h2>
        <fieldset className="role-picker">
          <legend>Peran akun</legend>
          <div className="role-grid">
            {[
              ["student", "Murid", "Ikut jalur belajar, kuis & live chat guru"],
              [
                "teacher",
                "Guru",
                "Buat/impor bank soal kuis, host PIN room & balas chat murid",
              ],
            ].map(([val, label, sub]) => (
              <button
                key={val}
                type="button"
                className={role === val ? "role-card selected" : "role-card"}
                aria-pressed={role === val}
                disabled={busy}
                onClick={() => {
                  setRole(val);
                  setSaved(false);
                }}
              >
                <strong>{label}</strong>
                <span>{sub}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Nama panggilan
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
        </label>
        <fieldset className="avatar-picker">
          <legend>
            Karakter avatar · <span>{activeAvatar.name}</span>
          </legend>
          <div className="avatar-grid">
            {AVATAR_CATALOG.map((av) => (
              <button
                key={av.id}
                type="button"
                className={
                  avatarId === av.id
                    ? "avatar-tile selected"
                    : "avatar-tile"
                }
                aria-label={av.name}
                aria-pressed={avatarId === av.id}
                disabled={busy}
                onClick={() => {
                  setAvatarId(av.id);
                  setSaved(false);
                }}
              >
                <CharacterAvatar avatarId={av.id} size={52} />
                <strong>{av.name.split(" ")[0]}</strong>
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Bio singkat (opsional)
          <input
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              setSaved(false);
            }}
            placeholder={
              role === "teacher"
                ? "Misal: Guru TOEFL ITP & IELTS OSEE"
                : "Misal: Target TOEFL ITP 550"
            }
            maxLength={120}
            disabled={busy}
          />
        </label>
        <fieldset className="goals">
          <legend>Target harian</legend>
          <div>
            {[10, 20, 30].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} XP`}
                aria-pressed={goal === n}
                className={goal === n ? "goal selected" : "goal"}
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
        <p className="muted-note">
          Hari belajar berganti pukul 00.00 WIB. Pilih target yang terasa ringan
          untuk diulang.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="save-success" role="status">
            <Icon name="check" size={19} />
            Profil tersimpan.
          </p>
        )}
        <button className="btn primary full" disabled={busy} type="submit">
          {busy ? "MENYIMPAN…" : "SIMPAN PERUBAHAN"}
        </button>
      </form>
      <button
        className="btn logout-button full"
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
        <Icon name="exit" size={20} />
        KELUAR DARI AKUN
      </button>
      <p className="muted-note">
        Progress tersimpan di akunmu. Kamu bisa melanjutkan setelah masuk lagi.
      </p>
    </>
  );
}

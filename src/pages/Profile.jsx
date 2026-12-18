import React, { useState, useEffect } from "react";
import { api } from "../api";
import { Icon } from "../components/UI";
import {
  AVATAR_CATALOG,
  CharacterAvatar,
  getAvatarMeta,
} from "../components/Avatar";
import "../features.css";
export default function Profile({ data, onRefresh, onLogout }) {
  const [name, setName] = useState(data.user.name),
    [goal, setGoal] = useState(data.user.dailyGoal),
    [avatarId, setAvatarId] = useState(data.user.avatarId || "luma-turtle"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    setName(data.user.name);
    setGoal(data.user.dailyGoal);
    setAvatarId(data.user.avatarId || "luma-turtle");
  }, [data.user.name, data.user.dailyGoal, data.user.avatarId]);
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
      if (avatarId !== (data.user.avatarId || "luma-turtle")) {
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
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">INI PERJALANANMU</span>
          <h1>Profil belajarmu</h1>
        </div>
        <a className="btn secondary small" href="#/profile-edit">
          <Icon name="user" size={16} /> Ubah nama &amp; avatar
        </a>
      </div>
      <div className="profile-intro">
        <CharacterAvatar
          className="profile-avatar"
          avatarId={avatarId || "luma-turtle"}
          size={83}
          label={data.user.name ? `Avatar ${data.user.name}` : undefined}
        />
        <div>
          <h2>{data.user.name}</h2>
          <p>{data.user.email}</p>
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
        <h2>Atur ritmemu</h2>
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
        <fieldset className="profile-avatar-picker">
          <legend>
            Karakter avatar · <span>{getAvatarMeta(avatarId).name}</span>
          </legend>
          <div className="profile-avatar-grid">
            {AVATAR_CATALOG.map((av) => (
              <button
                key={av.id}
                type="button"
                className={
                  avatarId === av.id
                    ? "profile-avatar-tile selected"
                    : "profile-avatar-tile"
                }
                aria-label={`Pilih avatar ${av.name}`}
                aria-pressed={avatarId === av.id}
                disabled={busy}
                onClick={() => {
                  setAvatarId(av.id);
                  setSaved(false);
                }}
              >
                <CharacterAvatar avatarId={av.id} size={46} />
                <strong>{av.name.split(" ")[0]}</strong>
              </button>
            ))}
          </div>
        </fieldset>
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

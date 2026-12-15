import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import "../features.css";
import "../profile-edit.css";

const AVATAR_COLORS = {
  "turtle-green": "#4fae2d",
  "owl-blue": "#1f9fd6",
  "fox-orange": "#e78b16",
  "cat-pink": "#ee6472",
  "bear-brown": "#a9743f",
  panda: "#3c4a52",
};
const AVATAR_LABEL = {
  "turtle-green": "Kura-kura",
  "owl-blue": "Burung Hantu",
  "fox-orange": "Rubah",
  "cat-pink": "Kucing",
  "bear-brown": "Beruang",
  panda: "Panda",
};
const avatarLabel = (id) =>
  AVATAR_LABEL[id] ||
  String(id)
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function ProfileEdit({ standalone = false }) {
  const [status, setStatus] = useState("loading"),
    [loadError, setLoadError] = useState(null),
    [identity, setIdentity] = useState(null),
    [name, setName] = useState(""),
    [avatarId, setAvatarId] = useState(null),
    [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false),
    [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError(null);
    try {
      const r = await api("/profile/identity");
      setIdentity(r);
      setName(r.name ?? "");
      setAvatarId(r.avatarId ?? null);
      setStatus("ready");
    } catch (e) {
      setLoadError(e);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setFormError("Nama panggilan harus 2–40 karakter.");
      return;
    }
    setSaving(true);
    setFormError("");
    setSaved(false);
    try {
      const r = await api("/profile/identity", {
        method: "PATCH",
        body: { name: trimmed, avatarId },
      });
      setName(r.name ?? trimmed);
      setAvatarId(r.avatarId ?? null);
      setSaved(true);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const back = !standalone ? (
    <a className="pe-back" href="#/profile">
      <Icon name="back" size={18} /> Kembali
    </a>
  ) : null;

  if (status === "loading")
    return (
      <div className="pe">
        {back}
        <Spinner label="Memuat profil…" />
      </div>
    );

  if (status === "error")
    return (
      <div className="pe">
        {back}
        <ErrorBox error={loadError} retry={load} />
      </div>
    );

  const avatars =
    Array.isArray(identity?.avatars) && identity.avatars.length > 0
      ? identity.avatars
      : Object.keys(AVATAR_COLORS);
  const initial = (name || "?").trim().slice(0, 1).toUpperCase() || "?";
  const color = AVATAR_COLORS[avatarId] || "#4fae2d";

  return (
    <div className="pe">
      {back}
      <div className="pe-card">
        <aside className="pe-preview">
          <div
            className="pe-avatar"
            style={{ background: color }}
            aria-hidden="true"
          >
            {initial}
          </div>
          <div className="pe-preview-name">{name.trim() || "Nama kamu"}</div>
          <div className="pe-preview-sub">
            {avatarId ? avatarLabel(avatarId) : "Belum pilih avatar"}
          </div>
        </aside>

        <form className="pe-form" onSubmit={save}>
          <div className="pe-head">
            <span className="eyebrow">IDENTITAS</span>
            <h1>Ubah profil</h1>
            <p className="pe-sub">
              Atur nama panggilan dan avatar yang tampil di aplikasi.
            </p>
          </div>

          <label className="pe-field">
            <span>Nama panggilan</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
              minLength={2}
              maxLength={40}
              required
              autoComplete="nickname"
              disabled={saving}
            />
            <small>{name.trim().length}/40 · 2–40 karakter</small>
          </label>

          <div className="pe-avatars">
            <span className="pe-label">Pilih avatar</span>
            <div className="pe-avatar-grid">
              {avatars.map((id) => {
                const selected = avatarId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={selected ? "pe-opt selected" : "pe-opt"}
                    aria-pressed={selected}
                    disabled={saving}
                    onClick={() => {
                      setAvatarId(id);
                      setSaved(false);
                    }}
                  >
                    <span
                      className="pe-opt-tile"
                      style={{ background: AVATAR_COLORS[id] || "#4fae2d" }}
                      aria-hidden="true"
                    >
                      {initial}
                    </span>
                    <span className="pe-opt-name">{avatarLabel(id)}</span>
                    {selected && (
                      <span className="pe-check" aria-hidden="true">
                        <Icon name="check" size={13} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {formError && (
            <p className="pe-error" role="alert">
              {formError}
            </p>
          )}
          {saved && (
            <p className="pe-ok" role="status">
              <Icon name="check" size={18} /> Perubahan tersimpan.
            </p>
          )}

          <div className="pe-actions">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan perubahan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

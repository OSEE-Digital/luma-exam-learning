import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import {
  AVATAR_CATALOG,
  CharacterAvatar,
  getAvatarMeta,
} from "../components/Avatar";
import "../features.css";
import "../profile-edit.css";

export default function ProfileEdit({ standalone = false, onUpdated }) {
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
      onUpdated?.({
        name: r.name ?? trimmed,
        avatarId: r.avatarId ?? null,
      });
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
      : AVATAR_CATALOG.map((a) => a.id);
  const selectedMeta = avatarId ? getAvatarMeta(avatarId) : null;

  return (
    <div className="pe">
      {back}
      <div className="pe-card">
        <aside className="pe-preview">
          <div className="pe-avatar-preview">
            <CharacterAvatar
              avatarId={avatarId || "luma-turtle"}
              size={96}
              label={selectedMeta?.name || "Avatar Luma Kura"}
            />
          </div>
          <div className="pe-preview-name">{name.trim() || "Nama kamu"}</div>
          <div className="pe-preview-sub">
            {selectedMeta?.name || "Belum pilih avatar"}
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
                const meta = getAvatarMeta(id);
                const selected = avatarId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={
                      selected ? "pe-avatar-btn selected" : "pe-avatar-btn"
                    }
                    aria-label={`Pilih avatar ${meta.name}`}
                    aria-pressed={selected}
                    title={meta.name}
                    disabled={saving}
                    onClick={() => {
                      setAvatarId(id);
                      setSaved(false);
                    }}
                  >
                    <CharacterAvatar avatarId={id} size={44} />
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

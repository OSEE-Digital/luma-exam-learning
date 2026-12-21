import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import AvatarPicker from "../components/AvatarPicker";
import {
  CharacterAvatar,
  DEFAULT_AVATAR_ID,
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
      setAvatarId(r.avatarId ?? DEFAULT_AVATAR_ID);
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
      setAvatarId(r.avatarId ?? DEFAULT_AVATAR_ID);
      setSaved(true);
      onUpdated?.({
        name: r.name ?? trimmed,
        avatarId: r.avatarId ?? DEFAULT_AVATAR_ID,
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

  const selectedMeta = avatarId ? getAvatarMeta(avatarId) : null;

  return (
    <div className="pe">
      {back}
      <div className="pe-card">
        <aside className="pe-preview">
          <span className="pe-preview-kicker">Profil &amp; Avatar</span>
          <div className="pe-avatar-preview">
            <CharacterAvatar
              avatarId={avatarId || DEFAULT_AVATAR_ID}
              size={96}
              label={selectedMeta?.name || "Avatar Kura-kura"}
            />
          </div>
          <div className="pe-preview-name">{name.trim() || "Nama kamu"}</div>
          <div className="pe-preview-sub">
            {selectedMeta?.name || "Belum pilih avatar"}
          </div>
          <a className="pe-ganti" href="#/avatar">
            Ganti Avatar
          </a>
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

          <AvatarPicker
            value={avatarId || DEFAULT_AVATAR_ID}
            onChange={(id) => {
              setAvatarId(id);
              setSaved(false);
            }}
            disabled={saving}
            title="Pilih Karaktermu"
            subtitle="Pilih teman belajarmu untuk memulai petualangan!"
          />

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

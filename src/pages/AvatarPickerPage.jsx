import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import AvatarPicker from "../components/AvatarPicker";
import { DEFAULT_AVATAR_ID } from "../components/Avatar";
import "../avatar-picker-page.css";

export default function AvatarPickerPage({ user, onUpdated, onDone }) {
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState(null);
  const [avatarId, setAvatarId] = useState(user?.avatarId || DEFAULT_AVATAR_ID);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError(null);
    try {
      const r = await api("/profile/identity");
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

  async function start() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api("/profile/identity", {
        method: "PATCH",
        body: { avatarId },
      });
      onUpdated?.({
        name: r.name,
        avatarId: r.avatarId ?? avatarId,
      });
      onDone?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="avp">
      <header className="avp-head">
        <div className="avp-title-row">
          <Brand />
          <h1>Pilih Karaktermu</h1>
        </div>
        <p className="avp-subtitle">
          Pilih teman belajarmu untuk memulai petualangan!
        </p>
      </header>
      <main className="avp-panel">
        {status === "loading" ? (
          <div className="avp-state">
            <Spinner label="Memuat karakter…" />
          </div>
        ) : status === "error" ? (
          <div className="avp-state">
            <ErrorBox error={loadError} retry={load} />
          </div>
        ) : (
          <AvatarPicker
            showHeader={false}
            value={avatarId}
            onChange={(id) => {
              setAvatarId(id);
              setError("");
            }}
            disabled={busy}
          />
        )}
      </main>
      {status === "ready" && (
        <div className="avp-cta-wrap">
          {error && (
            <p className="avp-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="avp-cta"
            onClick={start}
            disabled={busy}
          >
            {busy ? "Menyimpan…" : "Mulai Belajar"}
            <Icon name="arrow" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

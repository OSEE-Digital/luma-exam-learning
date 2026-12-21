import React, { useId } from "react";
import { AVATAR_CATALOG, CharacterAvatar } from "./Avatar";
import "../avatar-picker.css";

export default function AvatarPicker({
  value,
  onChange,
  disabled = false,
  compact = false,
  showHeader = true,
  showNames = true,
  title = "Pilih Karaktermu",
  subtitle = "Pilih teman belajarmu untuk memulai petualangan!",
}) {
  const headingId = useId();
  return (
    <section
      className={
        (compact ? "avatar-picker compact" : "avatar-picker") +
        (showNames ? "" : " no-names")
      }
      aria-labelledby={showHeader ? headingId : undefined}
    >
      {showHeader && (
        <header className="avatar-picker-head">
          <span className="avatar-picker-spark" aria-hidden="true">
            ✦
          </span>
          <div>
            <h2 id={headingId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </header>
      )}
      <div
        className="avatar-picker-grid"
        role="group"
        aria-label="Pilih karakter avatar"
      >
        {AVATAR_CATALOG.map((avatar) => {
          const selected = value === avatar.id;
          return (
            <button
              key={avatar.id}
              type="button"
              className={
                selected ? "avatar-picker-card selected" : "avatar-picker-card"
              }
              aria-label={`Pilih avatar ${avatar.name}`}
              aria-pressed={selected}
              title={`${avatar.name} — ${avatar.tagline}`}
              disabled={disabled}
              onClick={() => onChange(avatar.id)}
            >
              <span className="avatar-picker-art">
                <CharacterAvatar
                  avatarId={avatar.id}
                  size={compact ? 54 : 76}
                />
              </span>
              {showNames && <strong>{avatar.name}</strong>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

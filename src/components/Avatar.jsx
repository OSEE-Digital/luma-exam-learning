import React from "react";

export const AVATAR_CATALOG = [
  {
    id: "kura-kura",
    name: "Kura-kura",
    tagline: "Santai tapi konsisten",
    accent: "#a8c060",
    bg: "#fbf0dd",
  },
  {
    id: "burung-hantu",
    name: "Burung Hantu",
    tagline: "Fokus analisis & grammar",
    accent: "#b98a52",
    bg: "#fdf2e2",
  },
  {
    id: "rubah",
    name: "Rubah",
    tagline: "Cepat tangkap pola soal",
    accent: "#e07a2f",
    bg: "#fff0de",
  },
  {
    id: "kucing",
    name: "Kucing",
    tagline: "Hobi baca passage panjang",
    accent: "#d98f54",
    bg: "#fdf1e0",
  },
  {
    id: "gajah",
    name: "Gajah",
    tagline: "Tenang dan kuat ingatannya",
    accent: "#a88a6e",
    bg: "#f7efe5",
  },
  {
    id: "rusa",
    name: "Rusa",
    tagline: "Lincah kejar target harian",
    accent: "#b77e4a",
    bg: "#fbf1e3",
  },
  {
    id: "beruang",
    name: "Beruang",
    tagline: "Pembimbing sabar & teliti",
    accent: "#a56d3d",
    bg: "#f7eadb",
  },
  {
    id: "elang-jawa",
    name: "Elang Jawa",
    tagline: "Cepat dan teliti saat ujian",
    accent: "#b07a43",
    bg: "#fbf2e5",
  },
  {
    id: "harimau",
    name: "Harimau",
    tagline: "Semangat latihan harian",
    accent: "#c97432",
    bg: "#fdf0df",
  },
  {
    id: "kelinci",
    name: "Kelinci",
    tagline: "Ringan langkah, cepat pulih",
    accent: "#c58a55",
    bg: "#fcf2e5",
  },
];

export const DEFAULT_AVATAR_ID = "kura-kura";

const AVATAR_ALIASES = {
  "luma-turtle": "kura-kura",
  "turtle-green": "kura-kura",
  "owl-scholar": "burung-hantu",
  "owl-blue": "burung-hantu",
  "fox-explorer": "rubah",
  "fox-orange": "rubah",
  "cat-reader": "kucing",
  "cat-pink": "kucing",
  "bear-mentor": "beruang",
  "bear-brown": "beruang",
  "panda-coder": "gajah",
  panda: "gajah",
  "rabbit-runner": "kelinci",
  "shiba-buddy": "harimau",
  "koala-calm": "rusa",
  "penguin-pro": "elang-jawa",
};

export function normalizeAvatarId(avatarId) {
  const id = AVATAR_ALIASES[avatarId] || avatarId;
  return AVATAR_CATALOG.some((avatar) => avatar.id === id)
    ? id
    : DEFAULT_AVATAR_ID;
}

export function getAvatarMeta(avatarId) {
  const id = normalizeAvatarId(avatarId);
  return AVATAR_CATALOG.find((avatar) => avatar.id === id) || AVATAR_CATALOG[0];
}

export function avatarSrc(avatarId) {
  return `/sinau/avatars/${getAvatarMeta(avatarId).id}.png?v=2`;
}

export function CharacterAvatar({
  avatarId = DEFAULT_AVATAR_ID,
  size = 56,
  className = "",
  label,
}) {
  const meta = getAvatarMeta(avatarId);
  return (
    <span
      className={`char-avatar ${className}`.trim()}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label || `Avatar ${meta.name}`}
    >
      <img
        src={avatarSrc(meta.id)}
        alt=""
        width={size}
        height={size}
        draggable="false"
      />
    </span>
  );
}

import React from "react";
import kuraKuraImg from "../assets/avatars/kura-kura.png";
import burungHantuImg from "../assets/avatars/burung-hantu.png";
import rubahImg from "../assets/avatars/rubah.png";
import kucingImg from "../assets/avatars/kucing.png";
import gajahImg from "../assets/avatars/gajah.png";
import rusaImg from "../assets/avatars/rusa.png";
import beruangImg from "../assets/avatars/beruang.png";
import elangJawaImg from "../assets/avatars/elang-jawa.png";
import harimauImg from "../assets/avatars/harimau.png";
import kelinciImg from "../assets/avatars/kelinci.png";

export const AVATAR_CATALOG = [
  {
    id: "luma-turtle",
    name: "Kura-kura",
    tagline: "Santai tapi konsisten",
    src: kuraKuraImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "owl-scholar",
    name: "Burung Hantu",
    tagline: "Fokus analisis & grammar",
    src: burungHantuImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "fox-explorer",
    name: "Rubah",
    tagline: "Cepat tangkap pola soal",
    src: rubahImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "cat-reader",
    name: "Kucing",
    tagline: "Hobi baca passage panjang",
    src: kucingImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "panda-coder",
    name: "Gajah",
    tagline: "Ingatan kuat & teliti",
    src: gajahImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "shiba-buddy",
    name: "Rusa",
    tagline: "Semangat latihan harian",
    src: rusaImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "bear-mentor",
    name: "Beruang",
    tagline: "Pembimbing sabar & tekun",
    src: beruangImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "koala-calm",
    name: "Elang Jawa",
    tagline: "Tajam tangkap detail",
    src: elangJawaImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "penguin-pro",
    name: "Harimau",
    tagline: "Tangguh kejar target skor",
    src: harimauImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
  {
    id: "rabbit-runner",
    name: "Kelinci",
    tagline: "Lincah kejar streak kuis",
    src: kelinciImg,
    bg: "#f4e1c3",
    accent: "#fc7519",
  },
];

export function getAvatarMeta(avatarId) {
  return AVATAR_CATALOG.find((a) => a.id === avatarId) || AVATAR_CATALOG[0];
}

export function CharacterAvatar({
  avatarId = "luma-turtle",
  size = 56,
  className = "",
  label,
}) {
  const meta = getAvatarMeta(avatarId);
  return (
    <span
      className={`char-avatar ${className}`.trim()}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "50%",
        overflow: "hidden",
        flexShrink: 0,
        width: size,
        height: size,
        backgroundColor: meta.bg,
        borderColor: meta.accent,
      }}
      role="img"
      aria-label={label || `Avatar ${meta.name}`}
    >
      <img
        src={meta.src}
        alt=""
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
    </span>
  );
}

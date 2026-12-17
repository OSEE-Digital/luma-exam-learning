import React from "react";

export const AVATAR_CATALOG = [
  {
    id: "luma-turtle",
    name: "Luma Kura",
    tagline: "Santai tapi konsisten",
    bg: "#dff7cf",
    accent: "#4aa729",
  },
  {
    id: "owl-scholar",
    name: "Oli Burung Hantu",
    tagline: "Fokus analisis & grammar",
    bg: "#e5e9ff",
    accent: "#4b5bd6",
  },
  {
    id: "fox-explorer",
    name: "Fiko Rubah",
    tagline: "Cepat tangkap pola soal",
    bg: "#ffebd8",
    accent: "#e16a1a",
  },
  {
    id: "cat-reader",
    name: "Milo Kucing",
    tagline: "Hobi baca passage panjang",
    bg: "#fce4f0",
    accent: "#d14986",
  },
  {
    id: "bear-mentor",
    name: "Bara Beruang",
    tagline: "Pembimbing sabar & teliti",
    bg: "#f5eadb",
    accent: "#8f5b2c",
  },
  {
    id: "panda-coder",
    name: "Pano Panda",
    tagline: "Tenang saat timer berjalan",
    bg: "#e7f3f0",
    accent: "#2d7c6d",
  },
  {
    id: "rabbit-runner",
    name: "Kiki Kelinci",
    tagline: "Lincah kejar streak kuis",
    bg: "#fff3cc",
    accent: "#d68c08",
  },
  {
    id: "shiba-buddy",
    name: "Sora Shiba",
    tagline: "Semangat latihan harian",
    bg: "#ffe8d6",
    accent: "#c96a21",
  },
  {
    id: "koala-calm",
    name: "Koko Koala",
    tagline: "Rileks hadapi listening",
    bg: "#e4eff7",
    accent: "#3a78a8",
  },
  {
    id: "penguin-pro",
    name: "Pipo Penguin",
    tagline: "Siap tembus target skor",
    bg: "#dff4fb",
    accent: "#1680b0",
  },
];

export function getAvatarMeta(avatarId) {
  return AVATAR_CATALOG.find((a) => a.id === avatarId) || AVATAR_CATALOG[0];
}

function CharacterArtwork({ id }) {
  switch (id) {
    case "owl-scholar":
      return (
        <>
          <path d="M24 30 34 18 42 28M76 30 66 18 58 28" fill="#5e6ee2" />
          <ellipse cx="50" cy="57" rx="31" ry="30" fill="#5e6ee2" />
          <ellipse cx="50" cy="67" rx="20" ry="16" fill="#cdd4ff" />
          <circle cx="38" cy="48" r="11" fill="#fff" />
          <circle cx="62" cy="48" r="11" fill="#fff" />
          <circle cx="39" cy="48" r="5" fill="#202854" />
          <circle cx="61" cy="48" r="5" fill="#202854" />
          <circle cx="41" cy="46" r="1.8" fill="#fff" />
          <circle cx="63" cy="46" r="1.8" fill="#fff" />
          <polygon points="50,53 45,60 55,60" fill="#f5a524" />
          <path
            d="M25 48h4m42 0h4"
            stroke="#202854"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      );
    case "fox-explorer":
      return (
        <>
          <polygon points="22,42 26,16 44,30" fill="#ea7524" />
          <polygon points="78,42 74,16 56,30" fill="#ea7524" />
          <polygon points="27,36 29,22 39,30" fill="#fff2e4" />
          <polygon points="73,36 71,22 61,30" fill="#fff2e4" />
          <ellipse cx="50" cy="57" rx="31" ry="26" fill="#f38630" />
          <path
            d="M22 60c6 15 17 22 28 22s22-7 28-22c-10 3-18 1-28-6-10 7-18 9-28 6z"
            fill="#fff6ec"
          />
          <circle cx="38" cy="51" r="4.5" fill="#2c241e" />
          <circle cx="62" cy="51" r="4.5" fill="#2c241e" />
          <circle cx="39.5" cy="49.5" r="1.5" fill="#fff" />
          <circle cx="63.5" cy="49.5" r="1.5" fill="#fff" />
          <ellipse cx="50" cy="61" rx="4.5" ry="3.2" fill="#2c241e" />
          <path
            d="M44 68q6 5 12 0"
            fill="none"
            stroke="#8a4417"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      );
    case "cat-reader":
      return (
        <>
          <polygon points="23,44 25,18 44,31" fill="#df6ca0" />
          <polygon points="77,44 75,18 56,31" fill="#df6ca0" />
          <polygon points="27,39 28,24 39,32" fill="#ffd9ea" />
          <polygon points="73,39 72,24 61,32" fill="#ffd9ea" />
          <ellipse cx="50" cy="57" rx="30" ry="27" fill="#eb82b2" />
          <ellipse cx="50" cy="64" rx="16" ry="12" fill="#fff2f8" />
          <circle cx="38" cy="51" r="4.5" fill="#2e1f27" />
          <circle cx="62" cy="51" r="4.5" fill="#2e1f27" />
          <circle cx="39.5" cy="49.5" r="1.5" fill="#fff" />
          <circle cx="63.5" cy="49.5" r="1.5" fill="#fff" />
          <polygon points="50,58 46.5,62 53.5,62" fill="#b7366f" />
          <path
            d="M44 66q6 4 12 0"
            fill="none"
            stroke="#7d2c52"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M24 58h11M25 64h10M65 58h11M65 64h10"
            stroke="#7d2c52"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case "bear-mentor":
      return (
        <>
          <circle cx="28" cy="30" r="11" fill="#9c6637" />
          <circle cx="72" cy="30" r="11" fill="#9c6637" />
          <circle cx="28" cy="30" r="5.5" fill="#e6c49f" />
          <circle cx="72" cy="30" r="5.5" fill="#e6c49f" />
          <ellipse cx="50" cy="56" rx="31" ry="29" fill="#a8703f" />
          <ellipse cx="50" cy="64" rx="15" ry="12" fill="#f3dfc7" />
          <circle cx="37" cy="49" r="4.5" fill="#2a1d14" />
          <circle cx="63" cy="49" r="4.5" fill="#2a1d14" />
          <circle cx="38.5" cy="47.5" r="1.5" fill="#fff" />
          <circle cx="64.5" cy="47.5" r="1.5" fill="#fff" />
          <ellipse cx="50" cy="59" rx="5.5" ry="3.8" fill="#3b2618" />
          <path
            d="M44 67q6 5 12 0"
            fill="none"
            stroke="#5b3a22"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      );
    case "panda-coder":
      return (
        <>
          <circle cx="28" cy="29" r="10.5" fill="#263133" />
          <circle cx="72" cy="29" r="10.5" fill="#263133" />
          <ellipse
            cx="50"
            cy="56"
            rx="31"
            ry="28"
            fill="#ffffff"
            stroke="#d5e2df"
            strokeWidth="2"
          />
          <ellipse
            cx="37"
            cy="51"
            rx="9"
            ry="7.5"
            transform="rotate(-14 37 51)"
            fill="#263133"
          />
          <ellipse
            cx="63"
            cy="51"
            rx="9"
            ry="7.5"
            transform="rotate(14 63 51)"
            fill="#263133"
          />
          <circle cx="38" cy="50" r="3" fill="#fff" />
          <circle cx="62" cy="50" r="3" fill="#fff" />
          <ellipse cx="50" cy="60" rx="4.5" ry="3.2" fill="#263133" />
          <path
            d="M44 67q6 4.5 12 0"
            fill="none"
            stroke="#263133"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <ellipse cx="30" cy="62" rx="4.5" ry="2.8" fill="#f8a7b8" />
          <ellipse cx="70" cy="62" rx="4.5" ry="2.8" fill="#f8a7b8" />
        </>
      );
    case "rabbit-runner":
      return (
        <>
          <ellipse
            cx="36"
            cy="24"
            rx="7.5"
            ry="18"
            transform="rotate(-8 36 24)"
            fill="#ffffff"
            stroke="#e5cf95"
            strokeWidth="2"
          />
          <ellipse
            cx="64"
            cy="24"
            rx="7.5"
            ry="18"
            transform="rotate(8 64 24)"
            fill="#ffffff"
            stroke="#e5cf95"
            strokeWidth="2"
          />
          <ellipse
            cx="36"
            cy="25"
            rx="3.5"
            ry="11"
            transform="rotate(-8 36 25)"
            fill="#ffc3d3"
          />
          <ellipse
            cx="64"
            cy="25"
            rx="3.5"
            ry="11"
            transform="rotate(8 64 25)"
            fill="#ffc3d3"
          />
          <ellipse
            cx="50"
            cy="60"
            rx="28"
            ry="25"
            fill="#ffffff"
            stroke="#e5cf95"
            strokeWidth="2"
          />
          <circle cx="39" cy="55" r="4.2" fill="#3a2f22" />
          <circle cx="61" cy="55" r="4.2" fill="#3a2f22" />
          <circle cx="40.5" cy="53.5" r="1.4" fill="#fff" />
          <circle cx="62.5" cy="53.5" r="1.4" fill="#fff" />
          <ellipse cx="50" cy="62" rx="3.8" ry="2.6" fill="#f083a2" />
          <path
            d="M45 68q5 4 10 0"
            fill="none"
            stroke="#7d5c3a"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );
    case "shiba-buddy":
      return (
        <>
          <polygon points="24,42 29,18 45,32" fill="#df8835" />
          <polygon points="76,42 71,18 55,32" fill="#df8835" />
          <ellipse cx="50" cy="57" rx="31" ry="27" fill="#e99a44" />
          <path
            d="M24 61c5 15 16 22 26 22s21-7 26-22c-9 3-16 0-26-5-10 5-17 8-26 5z"
            fill="#fff6e7"
          />
          <ellipse cx="39" cy="44" rx="4" ry="2.4" fill="#fff6e7" />
          <ellipse cx="61" cy="44" rx="4" ry="2.4" fill="#fff6e7" />
          <circle cx="38" cy="52" r="4.2" fill="#2c2015" />
          <circle cx="62" cy="52" r="4.2" fill="#2c2015" />
          <ellipse cx="50" cy="60" rx="4.5" ry="3.2" fill="#2c2015" />
          <path
            d="M44 67q6 5 12 0"
            fill="none"
            stroke="#5f3b18"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      );
    case "koala-calm":
      return (
        <>
          <circle cx="24" cy="44" r="14" fill="#899eb0" />
          <circle cx="76" cy="44" r="14" fill="#899eb0" />
          <circle cx="24" cy="44" r="8" fill="#dbe6ef" />
          <circle cx="76" cy="44" r="8" fill="#dbe6ef" />
          <ellipse cx="50" cy="56" rx="28" ry="28" fill="#9eb2c4" />
          <circle cx="38" cy="51" r="4.2" fill="#22303c" />
          <circle cx="62" cy="51" r="4.2" fill="#22303c" />
          <circle cx="39.5" cy="49.5" r="1.4" fill="#fff" />
          <circle cx="63.5" cy="49.5" r="1.4" fill="#fff" />
          <ellipse cx="50" cy="59" rx="6" ry="8" fill="#354656" />
          <path
            d="M44 71q6 4 12 0"
            fill="none"
            stroke="#354656"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );
    case "penguin-pro":
      return (
        <>
          <ellipse cx="50" cy="56" rx="31" ry="31" fill="#2b4c63" />
          <path
            d="M26 57c0-14 11-22 24-22s24 8 24 22c0 17-10 27-24 27S26 74 26 57z"
            fill="#ffffff"
          />
          <path d="M50 32c-5 0-9 4-10 10h20c-1-6-5-10-10-10z" fill="#2b4c63" />
          <circle cx="39" cy="51" r="4.3" fill="#172733" />
          <circle cx="61" cy="51" r="4.3" fill="#172733" />
          <circle cx="40.5" cy="49.5" r="1.5" fill="#fff" />
          <circle cx="62.5" cy="49.5" r="1.5" fill="#fff" />
          <polygon points="50,55 43,63 57,63" fill="#f59e0b" />
          <ellipse cx="32" cy="60" rx="4.5" ry="2.6" fill="#fda4af" />
          <ellipse cx="68" cy="60" rx="4.5" ry="2.6" fill="#fda4af" />
        </>
      );
    case "luma-turtle":
    default:
      return (
        <>
          <ellipse cx="50" cy="56" rx="31" ry="29" fill="#6ad13d" />
          <ellipse cx="38" cy="49" rx="7.5" ry="10.5" fill="#ffffff" />
          <ellipse cx="62" cy="49" rx="7.5" ry="10.5" fill="#ffffff" />
          <ellipse cx="40" cy="50" rx="3.4" ry="5" fill="#254333" />
          <ellipse cx="60" cy="50" rx="3.4" ry="5" fill="#254333" />
          <circle cx="41" cy="48" r="1.3" fill="#fff" />
          <circle cx="61" cy="48" r="1.3" fill="#fff" />
          <path
            d="M42 66q8 7 16 0"
            fill="none"
            stroke="#2c6c31"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <ellipse cx="30" cy="62" rx="5" ry="2.8" fill="#a2e362" />
          <ellipse cx="70" cy="62" rx="5" ry="2.8" fill="#a2e362" />
        </>
      );
  }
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
        width: size,
        height: size,
        backgroundColor: meta.bg,
        borderColor: meta.accent,
      }}
      role="img"
      aria-label={label || `Avatar ${meta.name}`}
    >
      <svg
        viewBox="0 0 100 100"
        width={size - 4}
        height={size - 4}
        aria-hidden="true"
      >
        <CharacterArtwork id={meta.id} />
      </svg>
    </span>
  );
}

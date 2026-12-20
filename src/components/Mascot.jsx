import React, { useEffect, useId, useState } from "react";
import "../mascot.css";

const CONTEXT_TIPS = {
  auth: [
    "Pelan-pelan juga sampai. Mulai 10 menit sehari sudah hebat!",
    "Setiap kata baru hari ini bikin bahasa Inggrismu makin lancar.",
    "Siap mulai? Pilih avatar favoritmu lalu buat akun!",
  ],
  sidebar: [
    "Tak perlu sempurna. Salah hari ini, lebih paham besok!",
    "Jaga streak harianmu dengan satu sesi singkat hari ini.",
    "Kehabisan hati? Latihan pemulih selalu aman tanpa kurangi hati.",
  ],
  learn: [
    "Aku temani, pelan-pelan ya! Buka Panduan unit kalau butuh catatan.",
    "Fokus satu pelajaran dulu. Konsisten kecil mengalahkan terburu-buru.",
    "Sudah selesai? Kamu boleh mengulang pelajaran lama kapan saja.",
  ],
  practice: [
    "Di sini salah tidak mengurangi hati! Cocok untuk pemanasan.",
    "Ulangi materi yang terasa sulit supaya makin nempel di ingatan.",
    "Tuntaskan satu sesi latihan pemulih untuk menambah +1 hati.",
  ],
  session: [
    "Baca perlahan, perhatikan petunjuk kalimat sebelum memilih.",
    "Tidak apa-apa kalau ragu—kesalahan membantu kita belajar lebih cepat!",
    "Cek lagi bentuk kata dan subjek-predikatnya ya!",
  ],
  completion: [
    "Keren! Satu langkah kecil lagi sudah berhasil kamu tuntaskan!",
    "Pertahankan ritme belajarmu besok biar streak makin panjang!",
    "Istirahat sebentar boleh, yang penting tetap konsisten.",
  ],
  roadmap: [
    "Roadmap 7 hari disusun bertahap agar belajarmu terarah.",
    "Sudah punya cycle? Ikuti materi dan quiz sesuai jadwal harinya!",
    "Sambil menunggu cycle aktif, yuk pemanasan di menu Belajar.",
  ],
  bank: [
    "Bank soal & materi membantumu berlatih pola TOEFL ITP lebih matang.",
    "Coba baca ringkasan materi dulu sebelum mengerjakan soal campuran!",
    "Sambil menunggu akses cycle, kamu tetap bisa latihan di jalur Belajar.",
  ],
  general: [
    "Pelan-pelan juga sampai. Ayo lanjutkan langkah kecilmu!",
    "Setiap latihan hari ini bikin kamu makin siap.",
    "Kalau butuh jeda, tarik napas dulu lalu coba lagi!",
  ],
};

export default function Mascot({
  size = 140,
  celebrate = false,
  mood,
  context = "general",
  interactive = true,
  className = "",
}) {
  const uid = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [encouraging, setEncouraging] = useState(false);
  const [tipVisible, setTipVisible] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [interactions, setInteractions] = useState(0);

  useEffect(() => {
    setEncouraging(false);
    setTipVisible(false);
  }, [celebrate, mood]);

  const propState =
    celebrate || mood === "celebrate"
      ? "celebrate"
      : mood === "sympathetic"
        ? "sympathetic"
        : null;

  const mascotState =
    interactive && encouraging
      ? "encourage"
      : propState
        ? propState
        : interactive && (hovered || focused)
          ? "wave"
          : "idle";

  const tips = CONTEXT_TIPS[context] || CONTEXT_TIPS.general;
  const activeTip = tips[tipIndex % tips.length];

  function handleActivate() {
    if (!interactive) return;
    setEncouraging(true);
    setInteractions((count) => count + 1);
    setTipIndex((idx) => (tipVisible ? (idx + 1) % tips.length : 0));
    setTipVisible(true);
  }

  const skinGradId = `sinau-skin-${uid}`;
  const shellGradId = `sinau-shell-${uid}`;
  const plastronGradId = `sinau-plastron-${uid}`;
  const batikGradId = `sinau-batik-${uid}`;

  const showSparkles =
    mascotState === "celebrate" || mascotState === "encourage";
  const isSympathetic = mascotState === "sympathetic";

  const svgElement = (
    <svg
      className={`mascot sinau-mascot-svg${mascotState === "celebrate" ? " celebrate" : ""}`}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role={interactive ? undefined : "img"}
      aria-label={interactive ? undefined : "Kura-kura SINAU, teman belajarmu"}
      aria-hidden={interactive ? "true" : undefined}
    >
      <defs>
        <linearGradient id={skinGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#b0c467" />
          <stop offset="100%" stopColor="#89a145" />
        </linearGradient>
        <linearGradient id={shellGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#945b32" />
          <stop offset="100%" stopColor="#6a3d1e" />
        </linearGradient>
        <linearGradient id={plastronGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fbe8a6" />
          <stop offset="100%" stopColor="#eccb6c" />
        </linearGradient>
        <linearGradient id={batikGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#98592d" />
          <stop offset="100%" stopColor="#6a3919" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <ellipse cx="100" cy="183" rx="52" ry="8" fill="#4d2d1e" opacity="0.12" />

      <g className="sinau-turtle-body">
        {/* Back patterned brown shell */}
        <g stroke="#4d2d1e" strokeWidth="3.5" strokeLinejoin="round">
          <path
            d="M54 110c-18 6-24 31-14 48 6 11 19 15 30 12l4-52z"
            fill={`url(#${shellGradId})`}
          />
          <path
            d="M146 110c18 6 24 31 14 48-6 11-19 15-30 12l-4-52z"
            fill={`url(#${shellGradId})`}
          />
        </g>
        {/* Shell scute lines & batik dots */}
        <g
          fill="none"
          stroke="#4d2d1e"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.7"
        >
          <path d="M40 128l15 3M38 147l18-2M160 128l-15 3M162 147l-18-2" />
          <path d="M48 117c-5 14-5 29 1 45M152 117c5 14 5 29-1 45" />
        </g>
        <g fill="#d59959" opacity="0.85">
          <circle cx="44" cy="136" r="2.1" />
          <circle cx="47" cy="155" r="2" />
          <circle cx="156" cy="136" r="2.1" />
          <circle cx="153" cy="155" r="2" />
        </g>

        {/* Left & right feet */}
        <g stroke="#4d2d1e" strokeWidth="3.4" strokeLinejoin="round">
          <path
            d="M66 154c-7 12-5 23 8 25 10 2 18-3 18-13l-2-13z"
            fill={`url(#${skinGradId})`}
          />
          <path
            d="M134 154c7 12 5 23-8 25-10 2-18-3-18-13l2-13z"
            fill={`url(#${skinGradId})`}
          />
        </g>
        {/* Cute toenails */}
        <g fill="#f6ebc4" stroke="#4d2d1e" strokeWidth="1.8">
          <ellipse cx="67" cy="176" rx="2.7" ry="2.2" />
          <ellipse cx="74" cy="178" rx="2.7" ry="2.2" />
          <ellipse cx="81" cy="177" rx="2.5" ry="2.1" />
          <ellipse cx="119" cy="177" rx="2.5" ry="2.1" />
          <ellipse cx="126" cy="178" rx="2.7" ry="2.2" />
          <ellipse cx="133" cy="176" rx="2.7" ry="2.2" />
        </g>

        {/* Resting left arm */}
        <path
          d="M63 116c-14 7-22 22-16 32 5 8 15 7 21-2 4-7 6-16 6-24z"
          fill={`url(#${skinGradId})`}
          stroke="#4d2d1e"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />

        {/* Waving right arm */}
        <g className="sinau-turtle-arm-wave">
          <path
            d="M131 124c14-4 24-13 30-26 3-6 7-8 10-5 3 3 1 8-2 11 4-3 9-3 11 1 2 4-1 8-6 10 4 0 7 4 5 8-2 4-8 6-14 7-10 5-20 8-32 7z"
            fill={`url(#${skinGradId})`}
            stroke="#4d2d1e"
            strokeWidth="3.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>

        {/* Cream segmented plastron */}
        <ellipse
          cx="100"
          cy="137"
          rx="36"
          ry="33"
          fill={`url(#${plastronGradId})`}
          stroke="#4d2d1e"
          strokeWidth="3.5"
        />
        <g
          fill="none"
          stroke="#c39546"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M100 106v62" />
          <path d="M68 129q32 7 64 0" />
          <path d="M71 149q29 6 58 0" />
        </g>

        {/* Javanese batik neckerchief */}
        <g stroke="#4d2d1e" strokeWidth="3.1" strokeLinejoin="round">
          <path
            d="M68 102c18 11 46 11 64 0l-6 14c-16 8-36 8-52 0z"
            fill={`url(#${batikGradId})`}
          />
          <path d="M97 115l-15 22 12 4 8-22z" fill={`url(#${batikGradId})`} />
          <path d="M103 115l15 22-12 4-8-22z" fill={`url(#${batikGradId})`} />
          <circle cx="100" cy="115" r="6.5" fill="#9f5e32" />
        </g>
        <g fill="#e4ac6d" opacity="0.9">
          <circle cx="80" cy="111" r="1.4" />
          <circle cx="89" cy="115" r="1.4" />
          <circle cx="111" cy="115" r="1.4" />
          <circle cx="120" cy="111" r="1.4" />
          <circle cx="100" cy="115" r="1.6" />
          <circle cx="91" cy="128" r="1.3" />
          <circle cx="109" cy="128" r="1.3" />
        </g>

        {/* Head + Javanese blangkon + face */}
        <g className="sinau-turtle-head">
          {/* Head base */}
          <path
            d="M55 72c0-26 20-43 45-43s45 17 45 43c0 24-18 39-45 39S55 96 55 72z"
            fill={`url(#${skinGradId})`}
            stroke="#4d2d1e"
            strokeWidth="3.5"
          />

          {/* Blangkon back tails (mondolan) */}
          <path
            d="M57 54c-11 2-17 9-13 15 3 5 10 3 14-2z"
            fill="#6f3d1c"
            stroke="#4d2d1e"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M55 61c-9 5-13 12-9 16 4 4 9 1 11-5z"
            fill="#854b24"
            stroke="#4d2d1e"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Blangkon dome & crossed wiron folds */}
          <g stroke="#4d2d1e" strokeWidth="3.4" strokeLinejoin="round">
            <path
              d="M55 58c4-24 21-37 45-37s41 13 45 37c-16 4-30 3-45-6-15 9-29 10-45 6z"
              fill={`url(#${batikGradId})`}
            />
            <path
              d="M55 58c13-16 29-23 45-16l-6 12c-13-4-25 1-35 10z"
              fill="#8a4f28"
            />
            <path
              d="M145 58c-13-16-29-23-45-16l6 12c13-4 25 1 35 10z"
              fill="#9d5e32"
            />
            <path d="M93 52l7 8 7-8-7-4z" fill="#5b3117" strokeWidth="2.4" />
          </g>
          {/* Batik motif on blangkon */}
          <g fill="#dfa364" opacity="0.82">
            <circle cx="88" cy="31" r="1.6" />
            <circle cx="100" cy="28" r="1.8" />
            <circle cx="112" cy="31" r="1.6" />
            <circle cx="72" cy="46" r="1.5" />
            <circle cx="81" cy="42" r="1.5" />
            <circle cx="128" cy="46" r="1.5" />
            <circle cx="119" cy="42" r="1.5" />
            <circle cx="63" cy="54" r="1.4" />
            <circle cx="137" cy="54" r="1.4" />
          </g>

          {/* Eyebrows */}
          <g
            fill="none"
            stroke="#596d27"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            {isSympathetic ? (
              <>
                <path d="M70 64q6-3 12-6" />
                <path d="M130 64q-6-3-12-6" />
              </>
            ) : (
              <>
                <path d="M71 61q6-3 12 0" />
                <path d="M117 61q6-3 12 0" />
              </>
            )}
          </g>

          {/* Expressive dark-brown eyes + white highlights */}
          <ellipse cx="77" cy="75" rx="7.2" ry="8.8" fill="#3b2114" />
          <circle cx="74.5" cy="71.5" r="2.7" fill="#ffffff" />
          <circle cx="79.5" cy="78" r="1.2" fill="#ffffff" opacity="0.9" />

          <ellipse cx="123" cy="75" rx="7.2" ry="8.8" fill="#3b2114" />
          <circle cx="120.5" cy="71.5" r="2.7" fill="#ffffff" />
          <circle cx="125.5" cy="78" r="1.2" fill="#ffffff" opacity="0.9" />

          {/* Rosy cheeks */}
          <ellipse cx="66" cy="87" rx="6.5" ry="3.8" fill="#e59777" opacity="0.7" />
          <ellipse cx="134" cy="87" rx="6.5" ry="3.8" fill="#e59777" opacity="0.7" />

          {/* Tiny nostrils */}
          <circle cx="96.5" cy="83" r="1.2" fill="#4d2d1e" />
          <circle cx="103.5" cy="83" r="1.2" fill="#4d2d1e" />

          {/* Smile (mood-aware) */}
          {isSympathetic ? (
            <path
              d="M91 93q9 5 18 0"
              fill="none"
              stroke="#4d2d1e"
              strokeWidth="3"
              strokeLinecap="round"
            />
          ) : showSparkles ? (
            <>
              <path
                d="M84 89q16 16 32 0z"
                fill="#6b2e24"
                stroke="#4d2d1e"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M92 96q8-4 16 0q-8 6-16 0z" fill="#e47b6d" />
            </>
          ) : (
            <path
              d="M86 91q14 11 28 0"
              fill="none"
              stroke="#4d2d1e"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}
        </g>
      </g>

      {/* Celebration / encouragement sparkles */}
      {showSparkles && (
        <g className="sinau-turtle-sparkles">
          <path
            d="M30 42l3-8 3 8 8 3-8 3-3 8-3-8-8-3z"
            fill="#fc7519"
          />
          <path
            d="M167 36l2.5-7 2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5z"
            fill="#f59e0b"
          />
          <circle cx="42" cy="24" r="3.2" fill="#1699cf" />
          <circle cx="158" cy="64" r="3" fill="#fc7519" />
        </g>
      )}
    </svg>
  );

  return (
    <div
      className={`sinau-mascot-wrap ${className}`.trim()}
      data-mascot-state={mascotState}
      data-mascot-context={context}
      data-mascot-interactions={interactions}
      data-mascot-tip-open={interactive && tipVisible ? "true" : "false"}
      onMouseEnter={() => interactive && setHovered(true)}
      onMouseLeave={() => {
        if (!interactive) return;
        setHovered(false);
        if (!focused) setEncouraging(false);
      }}
    >
      {interactive ? (
        <button
          type="button"
          className="sinau-mascot-btn"
          aria-label="Kura-kura SINAU, teman belajarmu"
          tabIndex={context === "session" ? -1 : undefined}
          onClick={handleActivate}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setEncouraging(false);
            setTipVisible(false);
          }}
        >
          {svgElement}
        </button>
      ) : (
        svgElement
      )}
      {interactive && tipVisible && (
        <div
          className="sinau-mascot-tip"
          role="status"
          data-testid="mascot-tip"
        >
          {activeTip}
        </div>
      )}
    </div>
  );
}

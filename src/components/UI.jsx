import React, { useEffect, useRef, useState } from "react";
const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  book: "M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v15h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3z M12 6v15",
  practice: "M14 3 4 14h7l-1 7 10-11h-7z",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a8 8 0 0 1 16 0v2",
  heart:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z",
  flame: "M12 2c2 5 7 7 7 13a7 7 0 0 1-14 0c0-4 2-7 5-9 0 3 1 4 2 4z",
  star: "m12 2 3 6.7 7.3.8-5.4 5 .9 7.3-5.8-3.9-5.8 3.9.9-7.3-5.4-5 7.3-.8z",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M6 18 18 6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  back: "M19 12H5m6-6-6 6 6 6",
  lock: "M6 10h12v11H6z M8 10V6a4 4 0 0 1 8 0v4",
  flag: "M5 22V3h14l-3 5 3 5H5",
  trophy:
    "M8 3h8v7a4 4 0 0 1-8 0z M8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12m13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  mail: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm0 2 8 6 8-6",
  leaf: "M20 3C9 2 2 7 4 14s14 8 16-11M6 18l9-9",
  exit: "M9 3H4v18h5m5-5 5-4-5-4m-5 4h10",
  refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  target: "M21 12a9 9 0 1 1-9-9m0 5a4 4 0 1 0 4 4m-4 0 9-9",
  guide: "M4 3h12l4 4v14H4z M14 3v5h6M8 12h8m-8 4h5",
};
export function Icon({ name, size = 24, filled = false, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name] || paths.star} />
    </svg>
  );
}
const MASCOT_TIPS = [
  "Pelan-pelan juga sampai.",
  "Satu langkah kecil hari ini tetap berarti.",
  "Salah itu bagian dari belajar.",
  "Aku temani, pelan-pelan ya!",
];
export function Mascot({
  size = 140,
  celebrate = false,
  speech,
  tips,
  className = "",
}) {
  const tipList = tips?.length ? tips : MASCOT_TIPS;
  const [step, setStep] = useState(-1);
  const [showTip, setShowTip] = useState(Boolean(speech));
  const [hopping, setHopping] = useState(false);
  const hopTimer = useRef(null);
  useEffect(() => () => clearTimeout(hopTimer.current), []);
  const bubbleText = showTip
    ? step < 0
      ? speech
      : tipList[step % tipList.length]
    : null;
  function interact() {
    setStep((current) => current + 1);
    setShowTip(true);
    setHopping(true);
    clearTimeout(hopTimer.current);
    hopTimer.current = setTimeout(() => setHopping(false), 560);
  }
  return (
    <span className={`mascot-wrap ${className}`.trim()}>
      {bubbleText && (
        <span className="mascot-speech" role="status" aria-live="polite">
          {bubbleText}
        </span>
      )}
      <button
        type="button"
        className="mascot-button"
        onClick={interact}
        aria-label="Kura-kura Sinau — klik untuk pesan semangat"
        title="Klik aku untuk pesan semangat!"
      >
        <svg
          className={
            (celebrate ? "mascot celebrate" : "mascot") +
            (hopping ? " hop" : "")
          }
          width={size}
          height={size}
          viewBox="0 0 180 180"
          aria-hidden="true"
        >
          <ellipse cx="91" cy="159" rx="58" ry="8" fill="#eadbcc" />
          <path
            d="M48 105C20 101 20 129 45 135M132 105c28-4 28 24 3 30"
            fill="#a4bc5e"
          />
          <path
            d="M57 142v13c0 12 25 12 25 0v-9m20-2v11c0 12 25 12 25 0v-15"
            fill="#acc965"
          />
          <ellipse cx="90" cy="119" rx="57" ry="38" fill="#809a38" />
          <ellipse cx="90" cy="116" rx="43" ry="32" fill="#f2d999" />
          <path d="m90 87-21 16v24l21 17 21-17v-24z" fill="#c6d485" />
          <path d="M44 65c0-34 91-34 91 0v23c0 49-91 49-91 0z" fill="#acc965" />
          <path
            d="M53 66c2-19 18-28 31-30-30 0-40 13-40 32v19c0 19 12 31 24 35-13-14-15-35-15-56"
            fill="#96b54e"
          />
          <ellipse cx="69" cy="77" rx="15" ry="21" fill="#fff" />
          <ellipse cx="112" cy="77" rx="15" ry="21" fill="#fff" />
          <ellipse cx="74" cy="79" rx="6" ry="9" fill="#3f2a1c" />
          <ellipse cx="107" cy="79" rx="6" ry="9" fill="#3f2a1c" />
          <circle cx="76" cy="75" r="2" fill="#fff" />
          <circle cx="109" cy="75" r="2" fill="#fff" />
          <path
            d="M79 103q12 12 24-1"
            fill="none"
            stroke="#4d5c2f"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <ellipse cx="55" cy="98" rx="9" ry="5" fill="#f0c882" />
          <ellipse cx="126" cy="98" rx="9" ry="5" fill="#f0c882" />
          {celebrate && (
            <>
              <path
                d="m24 43 4-12 6 9m111 1 8-9 2 12"
                fill="none"
                stroke="#ff7a1a"
                strokeWidth="5"
              />
              <circle cx="144" cy="67" r="4" fill="#e7b25a" />
            </>
          )}
        </svg>
      </button>
    </span>
  );
}
export function Brand() {
  return (
    <span className="brand" role="img" aria-label="sinau.">
      <svg
        className="brand-logo"
        viewBox="0 0 221 98"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="8" y="8" width="205" height="82" rx="41" fill="#fb7418" />
        <text
          className="brand-wordmark"
          x="101"
          y="67"
          textAnchor="middle"
          textLength="124"
          lengthAdjust="spacingAndGlyphs"
        >
          sinau
        </text>
        <circle cx="175.5" cy="63" r="4.6" fill="#ffffff" />
        <path
          d="M164 22.5c.5 3 1.6 4.1 4.6 4.6-3 .5-4.1 1.6-4.6 4.6-.5-3-1.6-4.1-4.6-4.6 3-.5 4.1-1.6 4.6-4.6Z"
          fill="#ffffff"
        />
        <path
          d="M175.5 26.5c.7 3.9 2.1 5.3 6 6-3.9.7-5.3 2.1-6 6-.7-3.9-2.1-5.3-6-6 3.9-.7 5.3-2.1 6-6Z"
          fill="#ffffff"
        />
        <circle cx="180" cy="43" r="1.7" fill="#ffffff" />
      </svg>
    </span>
  );
}
export function Spinner({ label = "Sebentar, ya…" }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {label}
    </div>
  );
}
export function ErrorBox({ error, retry }) {
  return (
    <div className="error-box" role="alert">
      <strong>Belum berhasil tersambung.</strong>
      <p>{error?.message || error}</p>
      {retry && (
        <button className="btn secondary" onClick={retry}>
          COBA LAGI
        </button>
      )}
    </div>
  );
}
export function Modal({ title, children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
    return () => dialog.current?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="modal-top">
        <h2>{title}</h2>
        <button
          className="icon-button"
          aria-label="Tutup dialog"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

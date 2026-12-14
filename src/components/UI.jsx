import React, { useEffect, useRef } from "react";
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
  leaf: "M20 3C9 2 2 7 4 14s14 8 16-11M6 18l9-9",
  exit: "M9 3H4v18h5m5-5 5-4-5-4m-5 4h10",
  target: "M21 12a9 9 0 1 1-9-9m0 5a4 4 0 1 0 4 4m-4 0 9-9",
  guide: "M4 3h12l4 4v14H4z M14 3v5h6M8 12h8m-8 4h5",
  chat: "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  volume: "M11 5 6 9H2v6h4l5 4z M15.5 8.5a5 5 0 0 1 0 7 M19 5a10 10 0 0 1 0 14",
  mute: "M11 5 6 9H2v6h4l5 4z M23 9l-6 6M17 9l6 6",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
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
export function Mascot({ size = 140, celebrate = false }) {
  return (
    <svg
      className={celebrate ? "mascot celebrate" : "mascot"}
      width={size}
      height={size}
      viewBox="0 0 180 180"
      role="img"
      aria-label="Luma, kura-kura teman belajarmu"
    >
      <ellipse cx="91" cy="159" rx="58" ry="8" fill="#ddecd6" />
      <path
        d="M48 105C20 101 20 129 45 135M132 105c28-4 28 24 3 30"
        fill="#61c837"
      />
      <path
        d="M57 142v13c0 12 25 12 25 0v-9m20-2v11c0 12 25 12 25 0v-15"
        fill="#65c93c"
      />
      <ellipse cx="90" cy="119" rx="57" ry="38" fill="#339642" />
      <ellipse cx="90" cy="116" rx="43" ry="32" fill="#c9eb80" />
      <path d="m90 87-21 16v24l21 17 21-17v-24z" fill="#80cc50" />
      <path d="M44 65c0-34 91-34 91 0v23c0 49-91 49-91 0z" fill="#75d541" />
      <path
        d="M53 66c2-19 18-28 31-30-30 0-40 13-40 32v19c0 19 12 31 24 35-13-14-15-35-15-56"
        fill="#66c537"
      />
      <ellipse cx="69" cy="77" rx="15" ry="21" fill="#fff" />
      <ellipse cx="112" cy="77" rx="15" ry="21" fill="#fff" />
      <ellipse cx="74" cy="79" rx="6" ry="9" fill="#254333" />
      <ellipse cx="107" cy="79" rx="6" ry="9" fill="#254333" />
      <circle cx="76" cy="75" r="2" fill="#fff" />
      <circle cx="109" cy="75" r="2" fill="#fff" />
      <path
        d="M79 103q12 12 24-1"
        fill="none"
        stroke="#34773b"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <ellipse cx="55" cy="98" rx="9" ry="5" fill="#a1e15d" />
      <ellipse cx="126" cy="98" rx="9" ry="5" fill="#a1e15d" />
      {celebrate && (
        <>
          <path
            d="m24 43 4-12 6 9m111 1 8-9 2 12"
            fill="none"
            stroke="#ffbd29"
            strokeWidth="5"
          />
          <circle cx="144" cy="67" r="4" fill="#56beed" />
        </>
      )}
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <Icon name="leaf" size={32} filled />
      luma<span className="brand-dot">.</span>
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

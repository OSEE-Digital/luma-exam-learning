import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import { formatDate } from "../format";
import EmptyState from "../components/EmptyState";
import { CharacterAvatar, DEFAULT_AVATAR_ID } from "../components/Avatar";
import "../program.css";
import "../vouchers.css";

const STATUS = {
  active: "Aktif",
  used: "Sudah Dipakai",
  expired: "Kadaluarsa",
};

const VOUCHER_META = {
  mockup: {
    icon: "target",
    kicker: "Voucher Mockup",
    title: "Mockup Test (Hari 1)",
  },
  official: {
    icon: "trophy",
    kicker: "Voucher Tes Resmi",
    title: "Official Test (Hari 7)",
  },
};

const ORDER_STATUS = {
  pending: "Menunggu pembayaran",
  paid: "Lunas",
  failed: "Gagal / kedaluwarsa",
  refunded: "Refund",
};

const NAV = [
  ["Beranda", "#/learn", "beranda"],
  ["Kurikulum", "#/roadmap", "kurikulum"],
  ["Voucher", "#/vouchers", "vouchers"],
  ["Pembayaran", "#/payment", "payment"],
  ["Profil", "#/profile", "profile"],
  ["Panel Guru/Admin", "#/teacher", "panel"],
];

const ROLE_LABEL = { murid: "Siswa", guru: "Guru", admin: "Admin" };

const formatRp = (value) =>
  typeof value === "number"
    ? `Rp ${new Intl.NumberFormat("id-ID").format(value)}`
    : "-";

function PageTabs({ active, role }) {
  return (
    <nav className="vch-tabs" aria-label="Navigasi Voucher & Akun">
      {NAV.map(([label, href, id]) => {
        const target = id === "panel" && role === "admin" ? "#/admin" : href;
        return (
          <a
            key={id}
            href={target}
            className={active === id ? "vch-tab active" : "vch-tab"}
            aria-current={active === id ? "page" : undefined}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

function PageTopbar({ active, role }) {
  return (
    <header className="vch-topbar">
      <div className="vch-topbar-top">
        <div>
          <span className="eyebrow">VOUCHER OSEE</span>
          <div className="vch-title-row">
            <h1>Voucher &amp; Akun</h1>
            <span className="vch-padepokan">Padepokan</span>
          </div>
        </div>
      </div>
      <PageTabs active={active} role={role} />
    </header>
  );
}

function VoucherItem({ voucher, kind }) {
  const [copied, setCopied] = useState(false);
  const meta = VOUCHER_META[voucher?.type || kind] || VOUCHER_META.mockup;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (!voucher) {
    return (
      <article className="vch-item empty">
        <div className="vch-item-head">
          <div className="vch-item-title">
            <span className="vch-kicker">{meta.kicker}</span>
            <h3>{meta.title}</h3>
          </div>
        </div>
        <EmptyState
          compact
          title="Belum diberikan"
          hint="Admin belum menetapkan voucher ini."
        />
      </article>
    );
  }

  return (
    <article className={`vch-item ${voucher.status}`}>
      <div className="vch-item-head">
        <div className="vch-item-title">
          <span className="vch-kicker">{meta.kicker}</span>
          <h3>{meta.title}</h3>
          {voucher.expiresAt && (
            <span className="vch-expiry">
              <Icon name="flag" size={13} /> Berlaku sampai{" "}
              {formatDate(voucher.expiresAt)}
            </span>
          )}
        </div>
        <span className={`vch-status ${voucher.status}`}>
          {STATUS[voucher.status]}
        </span>
      </div>
      <div className="vch-code-row">
        <code className="vch-code">{voucher.code}</code>
        <button
          type="button"
          className="vch-copy"
          onClick={copy}
          disabled={voucher.status !== "active"}
        >
          <Icon name="check" size={15} /> {copied ? "Tersalin" : "Salin kode"}
        </button>
      </div>
      <div className="vch-item-foot">
        <a
          className="vch-open"
          href={voucher.oseeUrl}
          target="_blank"
          rel="noreferrer"
        >
          Buka osee.co.id <Icon name="arrow" size={14} />
        </a>
      </div>
      {voucher.oseeGuide && (
        <p className="vch-guide">
          <Icon name="guide" size={15} />
          <span>{voucher.oseeGuide}</span>
        </p>
      )}
    </article>
  );
}

function VoucherListCard({ data }) {
  const available = [data.mockup, data.official].filter(Boolean);
  const activeCount = available.filter(
    (voucher) => voucher.status === "active",
  ).length;
  return (
    <section className="vch-card vch-vouchers" aria-label="Voucher Ujian OSEE">
      <header className="vch-card-head">
        <span className="vch-icon" aria-hidden="true">
          <Icon name="trophy" size={19} />
        </span>
        <div className="vch-card-title">
          <h2>Voucher Ujian OSEE</h2>
          <p className="vch-card-sub">
            Kamu punya dua voucher: <strong>Mockup</strong> untuk pre-test (Day
            1) dan <strong>Tes Resmi</strong> (Day 7). Voucher resmi berlaku
            maksimal 30 hari sejak Day 1.
          </p>
        </div>
        <div className="vch-card-badges">
          <span className="vch-badge-soft">
            <Icon name="star" size={12} /> {available.length} voucher
          </span>
          {activeCount > 0 && (
            <span className="vch-badge-soft ok">
              <Icon name="check" size={12} /> {activeCount} aktif
            </span>
          )}
        </div>
      </header>
      <div className="vch-items">
        <VoucherItem kind="mockup" voucher={data.mockup} />
        <VoucherItem kind="official" voucher={data.official} />
      </div>
    </section>
  );
}

function ProfileCard({ profile }) {
  if (!profile) return null;
  const name = profile.name || "Murid";
  const goal = profile.dailyGoal || 20;
  const goals = [10, 20, 30];
  return (
    <section className="vch-card vch-profile" aria-label="Profil & Avatar">
      <header className="vch-card-head">
        <span className="vch-icon" aria-hidden="true">
          <Icon name="user" size={19} />
        </span>
        <div className="vch-card-title">
          <h2>Profil &amp; Avatar</h2>
        </div>
      </header>
      <div className="vch-profile-main">
        <CharacterAvatar
          avatarId={profile.avatarId || DEFAULT_AVATAR_ID}
          size={58}
          label={`Avatar ${name}`}
        />
        <div className="vch-profile-info">
          <strong>{name}</strong>
          <span className="vch-role">
            {ROLE_LABEL[profile.role] ?? "Siswa"}
          </span>
          <a className="vch-avatar-btn" href="#/avatar">
            <Icon name="user" size={14} /> Ganti Avatar
          </a>
        </div>
      </div>
      <div className="vch-goal">
        <p className="vch-goal-title">
          Target Harian: <strong>{goal} XP</strong> <span>Konsisten</span>
        </p>
        <div className="vch-goal-options" aria-label="Pilihan target harian">
          {goals.map((n) => (
            <a
              key={n}
              href="#/profile"
              className={n === goal ? "vch-goal-chip active" : "vch-goal-chip"}
              aria-current={n === goal ? "true" : undefined}
            >
              {n} XP{n === goal ? " Konsisten" : ""}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function PaymentSummaryCard({ payment }) {
  const order = payment?.order ?? null;
  const checkout = payment?.checkout ?? null;
  const status = order?.status ?? "none";
  const tone = order ? status : "neutral";
  const label = order ? (ORDER_STATUS[status] ?? status) : "Belum ada tagihan";
  const amount = order?.amount ?? checkout?.price ?? null;
  const productName = checkout?.productName || "Pendaftaran Padepokan TOEFL";
  const method = checkout?.mode === "link" ? "Lynk.id" : "Tagihan pendaftaran";
  const paidDate = order?.paidAt ? formatDate(order.paidAt) : "";

  return (
    <section className="vch-card vch-pay" aria-label="Pembayaran & Paket">
      <header className="vch-card-head">
        <span className="vch-icon" aria-hidden="true">
          <Icon name="flag" size={19} />
        </span>
        <div className="vch-card-title">
          <h2>Pembayaran &amp; Paket</h2>
        </div>
      </header>
      <div className="vch-pay-status">
        <span className={`vch-dot ${tone}`} aria-hidden="true" />
        <span>
          <strong>{label}</strong> · {productName}
        </span>
      </div>
      {amount !== null && (
        <div className="vch-pay-total">
          <span className="vch-pay-label">Total Paket Padepokan</span>
          <strong>{formatRp(amount)}</strong>
        </div>
      )}
      <div className="vch-pay-history">
        <h3>Riwayat Transaksi</h3>
        {order ? (
          <ul className="vch-pay-list">
            <li>
              <span className="vch-pay-line">
                {paidDate || "Tagihan terbaru"}
                {" - "}
                {method}
                {amount !== null && (
                  <>
                    {" - "}
                    <strong>{formatRp(amount)}</strong>
                  </>
                )}
              </span>
              <span className={`vch-pay-state ${tone}`}>{label}</span>
            </li>
          </ul>
        ) : (
          <p className="vch-pay-empty">
            Belum ada transaksi. Buat tagihan di halaman Pembayaran.
          </p>
        )}
      </div>
      <a className="vch-pay-link" href="#/payment">
        Buka halaman Pembayaran <Icon name="arrow" size={14} />
      </a>
    </section>
  );
}

function StaffPanelCard({ profile }) {
  const href = profile?.role === "admin" ? "#/admin" : "#/teacher";
  return (
    <section className="vch-card vch-panel" aria-label="Panel Guru & Admin">
      <header className="vch-panel-head">
        <span className="vch-icon vch-panel-icon" aria-hidden="true">
          <Icon name="user" size={19} />
        </span>
        <div className="vch-panel-title">
          <h2>Panel Guru &amp; Admin</h2>
          <p>Pantauan Siklus &amp; Kelola Soal</p>
        </div>
        <span className="vch-panel-badge">Admin</span>
      </header>
      <div className="vch-panel-body">
        <div className="vch-panel-preview">
          <div className="vch-table-head" aria-hidden="true">
            <span>Nama</span>
            <span>Progres</span>
            <span>Kehadiran</span>
            <span>Kuis</span>
          </div>
          <div className="vch-panel-lock">
            <span className="vch-panel-lock-icon" aria-hidden="true">
              <Icon name="lock" size={17} />
            </span>
            <p className="vch-panel-empty">
              Data murid hanya tampil untuk akun Guru atau Admin.
            </p>
          </div>
        </div>
        <a className="vch-panel-cta" href={href}>
          Buka Panel Guru/Admin <Icon name="arrow" size={14} />
        </a>
      </div>
    </section>
  );
}

export default function Vouchers() {
  const [state, setState] = useState("loading");
  const [data, setData] = useState(null);
  const [profile, setProfile] = useState(null);
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setState("loading");
    const [vouchersRes, meRes, orderRes] = await Promise.allSettled([
      api("/vouchers"),
      api("/me"),
      api("/orders/checkout"),
    ]);
    if (meRes.status === "fulfilled") setProfile(meRes.value.user ?? null);
    if (orderRes.status === "fulfilled") setPayment(orderRes.value);
    if (vouchersRes.status === "rejected") {
      const e = vouchersRes.reason;
      if (e.status === 403 && e.code === "NOT_ENROLLED")
        setState("not-enrolled");
      else {
        setError(e);
        setState("error");
      }
      return;
    }
    setData(vouchersRes.value);
    setState("ready");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (state === "loading")
    return (
      <div className="vch">
        <Spinner label="Memuat voucher…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="vch">
        <ErrorBox error={error} retry={load} />
      </div>
    );
  if (state === "not-enrolled")
    return (
      <div className="vch">
        <PageTopbar active="vouchers" role={profile?.role} />
        <article className="vch-card empty vch-empty">
          <EmptyState
            title="Voucher belum tersedia"
            hint="Voucher tersedia setelah kamu terdaftar di cycle."
          />
        </article>
      </div>
    );

  return (
    <div className="vch">
      <PageTopbar active="vouchers" role={profile?.role} />
      <div className="vch-layout">
        <div className="vch-col">
          <VoucherListCard data={data} />
          <ProfileCard profile={profile} />
        </div>
        <div className="vch-col">
          <PaymentSummaryCard payment={payment} />
          <StaffPanelCard profile={profile} />
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import { formatDate } from "../format";
import { CharacterAvatar, DEFAULT_AVATAR_ID } from "../components/Avatar";
import "../program.css";
import "../vouchers.css";
import "../osee.css";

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

const ORDER_SHORT = {
  pending: "Menunggu",
  paid: "Lunas",
  failed: "Gagal",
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
    <nav className="vp-tabs" aria-label="Navigasi Voucher & Akun">
      {NAV.map(([label, href, id]) => {
        const target = id === "panel" && role === "admin" ? "#/admin" : href;
        return (
          <a
            key={id}
            href={target}
            className={active === id ? "vp-tab is-active" : "vp-tab"}
            aria-current={active === id ? "page" : undefined}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

function PageTopbar({ active, role, stats }) {
  return (
    <>
      <header className="vp-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="trophy" size={13} /> VOUCHER OSEE
          </span>
          <h2>Voucher &amp; Akun</h2>
          <p>
            Kelola voucher ujian OSEE, pantau pembayaran, dan atur profil
            belajarmu dalam satu tempat.
          </p>
        </div>
        <div className="vp-hero-stats" aria-label="Ringkasan voucher">
          <div className="vp-stat">
            <span>Voucher aktif</span>
            <strong>{stats?.activeCount ?? 0}</strong>
            <small>dari {stats?.totalVouchers ?? 0} voucher</small>
          </div>
          <div className="vp-stat is-payment">
            <span>Pembayaran</span>
            <strong>{stats?.paymentShort ?? "—"}</strong>
            <small>{stats?.paymentNote ?? "status tagihan"}</small>
          </div>
        </div>
      </header>
      <PageTabs active={active} role={role} />
    </>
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
      <article className="vp-voucher is-empty">
        <header className="vp-voucher-head">
          <div>
            <span className="vp-kicker">{meta.kicker}</span>
            <h3>{meta.title}</h3>
          </div>
          <span className="vp-status is-empty">Belum tersedia</span>
        </header>
        <div className="vp-voucher-empty">
          <span className="c4-empty-icon">
            <Icon name="trophy" size={20} />
          </span>
          <strong>Belum diberikan</strong>
          <p>Admin belum menetapkan voucher ini untukmu.</p>
        </div>
      </article>
    );
  }

  return (
    <article className={`vp-voucher is-${voucher.status}`}>
      <header className="vp-voucher-head">
        <div>
          <span className="vp-kicker">{meta.kicker}</span>
          <h3>{meta.title}</h3>
          {voucher.expiresAt && (
            <span className="vp-expiry">
              <Icon name="flag" size={12} /> Berlaku sampai{" "}
              {formatDate(voucher.expiresAt)}
            </span>
          )}
        </div>
        <span className={`vp-status is-${voucher.status}`}>
          {STATUS[voucher.status]}
        </span>
      </header>

      <div className="vp-code-row">
        <code className="vp-code">{voucher.code}</code>
        <button
          type="button"
          className={`vp-copy${copied ? " is-copied" : ""}`}
          onClick={copy}
          disabled={voucher.status !== "active"}
        >
          <Icon name={copied ? "check" : "book"} size={14} />{" "}
          {copied ? "Tersalin" : "Salin kode"}
        </button>
      </div>

      <div className="vp-voucher-foot">
        <a
          className="vp-open"
          href={voucher.oseeUrl}
          target="_blank"
          rel="noreferrer"
        >
          Buka osee.co.id <Icon name="arrow" size={13} />
        </a>
      </div>

      {voucher.oseeGuide && (
        <p className="vp-guide">
          <Icon name="guide" size={14} />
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
    <section className="vp-panel" aria-label="Voucher Ujian OSEE">
      <header className="vp-panel-head">
        <span className="vp-icon" aria-hidden="true">
          <Icon name="trophy" size={18} />
        </span>
        <div className="vp-panel-title">
          <h2>Voucher Ujian OSEE</h2>
          <p>
            Kamu punya dua voucher: <strong>Mockup</strong> untuk pre-test (Day
            1) dan <strong>Tes Resmi</strong> (Day 7). Voucher resmi berlaku
            maksimal 30 hari sejak Day 1.
          </p>
        </div>
        <div className="vp-badges">
          <span className="vp-badge">
            <Icon name="star" size={12} /> {available.length} voucher
          </span>
          {activeCount > 0 && (
            <span className="vp-badge is-ok">
              <Icon name="check" size={12} /> {activeCount} aktif
            </span>
          )}
        </div>
      </header>
      <div className="vp-voucher-grid">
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
    <section className="vp-panel" aria-label="Profil & Avatar">
      <header className="vp-panel-head">
        <span className="vp-icon" aria-hidden="true">
          <Icon name="user" size={18} />
        </span>
        <div className="vp-panel-title">
          <h2>Profil &amp; Avatar</h2>
          <p>Identitas belajarmu saat ini</p>
        </div>
      </header>
      <div className="vp-profile-main">
        <span className="vp-profile-avatar">
          <CharacterAvatar
            avatarId={profile.avatarId || DEFAULT_AVATAR_ID}
            size={54}
            label={`Avatar ${name}`}
          />
        </span>
        <div className="vp-profile-info">
          <strong>{name}</strong>
          <span className="vp-role">
            {ROLE_LABEL[profile.role] ?? "Siswa"}
          </span>
        </div>
        <a className="vp-avatar-btn" href="#/avatar">
          <Icon name="user" size={13} /> Ganti Avatar
        </a>
      </div>
      <div className="vp-goal">
        <span className="vp-goal-label">
          Target harian · <strong>{goal} XP</strong>
        </span>
        <div className="vp-goal-options">
          {goals.map((n) => (
            <a
              key={n}
              href="#/profile"
              className={
                n === goal ? "vp-goal-chip is-active" : "vp-goal-chip"
              }
              aria-current={n === goal ? "true" : undefined}
            >
              {n} XP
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
    <section className="vp-panel" aria-label="Pembayaran & Paket">
      <header className="vp-panel-head">
        <span className="vp-icon is-green" aria-hidden="true">
          <Icon name="flag" size={18} />
        </span>
        <div className="vp-panel-title">
          <h2>Pembayaran &amp; Paket</h2>
          <p>Status tagihan dan riwayat transaksi</p>
        </div>
      </header>

      <div className="vp-pay-status">
        <span className={`vp-dot is-${tone}`} aria-hidden="true" />
        <span>
          <strong>{label}</strong> · {productName}
        </span>
      </div>

      {amount !== null && (
        <div className="vp-pay-total">
          <span>Total Paket Padepokan</span>
          <strong>{formatRp(amount)}</strong>
        </div>
      )}

      <div className="vp-pay-history">
        <h3>Riwayat Transaksi</h3>
        {order ? (
          <div className="vp-pay-row">
            <span>
              {paidDate || "Tagihan terbaru"} · {method}
              {amount !== null && (
                <>
                  {" · "}
                  <strong>{formatRp(amount)}</strong>
                </>
              )}
            </span>
            <span className={`vp-pay-state is-${tone}`}>{label}</span>
          </div>
        ) : (
          <p className="vp-pay-empty">
            Belum ada transaksi. Buat tagihan di halaman Pembayaran.
          </p>
        )}
      </div>

      <a className="vp-paid-link" href="#/payment">
        Buka halaman Pembayaran <Icon name="arrow" size={13} />
      </a>
    </section>
  );
}

function StaffPanelCard({ profile }) {
  const href = profile?.role === "admin" ? "#/admin" : "#/teacher";
  return (
    <section className="vp-panel" aria-label="Panel Guru & Admin">
      <header className="vp-panel-head">
        <span className="vp-icon is-purple" aria-hidden="true">
          <Icon name="user" size={18} />
        </span>
        <div className="vp-panel-title">
          <h2>Panel Guru &amp; Admin</h2>
          <p>Pantauan siklus &amp; kelola soal</p>
        </div>
        <span className="vp-badge is-purple">Guru / Admin</span>
      </header>
      <div className="vp-lock-preview">
        <div className="vp-lock-table" aria-hidden="true">
          <span>Nama</span>
          <span>Progres</span>
          <span>Kehadiran</span>
          <span>Kuis</span>
        </div>
        <div className="vp-lock-body">
          <span className="vp-lock-icon">
            <Icon name="lock" size={17} />
          </span>
          <p>Data murid hanya tampil untuk akun Guru atau Admin.</p>
        </div>
      </div>
      <a className="vp-panel-cta" href={href}>
        Buka Panel Guru/Admin <Icon name="arrow" size={13} />
      </a>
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
      <div className="vp-shell">
        <Spinner label="Memuat voucher…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="vp-shell">
        <ErrorBox error={error} retry={load} />
      </div>
    );
  if (state === "not-enrolled")
    return (
      <div className="vp-shell">
        <PageTopbar active="vouchers" role={profile?.role} stats={null} />
        <article className="vp-panel vp-empty">
          <span className="c4-empty-icon">
            <Icon name="trophy" size={22} />
          </span>
          <strong>Voucher belum tersedia</strong>
          <p>Voucher tersedia setelah kamu terdaftar di cycle.</p>
        </article>
      </div>
    );

  const available = [data.mockup, data.official].filter(Boolean);
  const activeCount = available.filter((v) => v.status === "active").length;
  const order = payment?.order;
  const paymentShort = order
    ? (ORDER_SHORT[order.status] ?? order.status)
    : "—";
  const paymentNote = order
    ? order.status === "pending"
      ? "menunggu pembayaran"
      : order.status === "paid"
        ? "sudah lunas"
        : "perlu tindak lanjut"
    : "belum ada tagihan";

  return (
    <div className="vp-shell">
      <PageTopbar
        active="vouchers"
        role={profile?.role}
        stats={{
          activeCount,
          totalVouchers: available.length,
          paymentShort,
          paymentNote,
        }}
      />
      <div className="vp-layout">
        <div className="vp-col">
          <VoucherListCard data={data} />
          <ProfileCard profile={profile} />
        </div>
        <div className="vp-col">
          <PaymentSummaryCard payment={payment} />
          <StaffPanelCard profile={profile} />
        </div>
      </div>
    </div>
  );
}

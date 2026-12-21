import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import EmptyState from "../components/EmptyState";
import { formatDate } from "../format";
import "../program.css";
import "../payment.css";

const formatRp = (value) =>
  typeof value === "number"
    ? `Rp ${new Intl.NumberFormat("id-ID").format(value)}`
    : "-";

const STATUS_LABEL = {
  pending: "Menunggu pembayaran",
  paid: "Lunas",
  failed: "Gagal / kedaluwarsa",
  refunded: "Refund",
};

const STATUS_TONE = {
  pending: "pending",
  paid: "paid",
  failed: "failed",
  refunded: "refunded",
};

const NAV = [
  ["Beranda", "#/learn", "beranda"],
  ["Kurikulum", "#/roadmap", "kurikulum"],
  ["Voucher", "#/vouchers", "vouchers"],
  ["Pembayaran", "#/payment", "payment"],
  ["Profil", "#/profile", "profile"],
  ["Panel Guru/Admin", "#/teacher", "panel"],
];

function formatPaidAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  const time = date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${formatDate(value)} · ${time}`;
}

function heroCopy(order) {
  if (!order) {
    return "Buat tagihan pendaftaran untuk mulai bergabung dengan cycle belajar Padepokan TOEFL.";
  }
  if (order.status === "paid") {
    return order.paidAt
      ? "Pembayaranmu sudah tercatat. Kamu siap melanjutkan ke cycle belajar."
      : "Pembayaranmu sudah lunas. Kamu siap melanjutkan ke cycle belajar.";
  }
  if (order.status === "pending") {
    return "Tagihanmu sudah siap. Selesaikan pembayaran untuk mulai belajar di cycle Padepokan TOEFL.";
  }
  if (order.status === "failed") {
    return "Tagihan sebelumnya gagal atau kedaluwarsa.";
  }
  return "Tagihan ini sudah dikembalikan. Hubungi admin bila kamu ingin melanjutkan pendaftaran.";
}

function PageTabs() {
  return (
    <nav className="pay-tabs" aria-label="Navigasi Pembayaran">
      {NAV.map(([label, href, id]) => (
        <a
          key={id}
          href={href}
          className={id === "payment" ? "pay-tab active" : "pay-tab"}
          aria-current={id === "payment" ? "page" : undefined}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

function StatusPanel({ order, checkout, enrolled, busy, onRetryCheckout }) {
  if (order.status === "paid") {
    return (
      <div className="pay-state paid">
        <span className="pay-state-icon" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
        <div className="pay-state-body">
          <h3>Pembayaran lunas</h3>
          <p role="status">
            {enrolled
              ? "Kamu sudah terdaftar di cycle belajar."
              : "Pendaftaran cycle akan diproses admin."}
          </p>
          <div className="pay-state-actions">
            <a className="btn primary" href="#/roadmap">
              Buka Roadmap <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (order.status === "pending" && checkout?.checkoutUrl) {
    return (
      <div className="pay-state pending">
        <span className="pay-state-icon" aria-hidden="true">
          <Icon name="flag" size={20} />
        </span>
        <div className="pay-state-body">
          <h3>Menunggu pembayaran</h3>
          <p>
            Selesaikan pembayaran di halaman Lynk.id. Status akan otomatis
            berubah menjadi Lunas setelah pembayaran diterima.
          </p>
          <div className="pay-state-actions">
            <a
              className="btn primary"
              href={checkout.checkoutUrl}
              target="_blank"
              rel="noreferrer"
            >
              Lanjut ke halaman pembayaran Lynk.id
              <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (
    order.status === "failed" ||
    (order.status === "pending" && !checkout?.checkoutUrl)
  ) {
    const failed = order.status === "failed";
    return (
      <div className={`pay-state ${failed ? "failed" : "pending"}`}>
        <span className="pay-state-icon" aria-hidden="true">
          <Icon name={failed ? "close" : "flag"} size={20} />
        </span>
        <div className="pay-state-body">
          <h3>
            {failed ? "Pembayaran belum berhasil" : "Lanjutkan pembayaran"}
          </h3>
          <p>
            {failed
              ? "Tagihan sebelumnya gagal atau kedaluwarsa. Buat tagihan baru untuk melanjutkan pendaftaran."
              : "Buat tautan pembayaran Lynk.id untuk menyelesaikan pendaftaran."}
          </p>
          <div className="pay-state-actions">
            <button
              type="button"
              className="btn primary"
              onClick={onRetryCheckout}
              disabled={busy}
            >
              {busy ? "Memproses…" : "Coba lagi / buat tagihan"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (order.status === "refunded") {
    return (
      <div className="pay-state refunded">
        <span className="pay-state-icon" aria-hidden="true">
          <Icon name="back" size={20} />
        </span>
        <div className="pay-state-body">
          <h3>Pembayaran dikembalikan</h3>
          <p>
            Tagihan ini sudah direfund. Hubungi admin bila kamu ingin
            melanjutkan pendaftaran.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pay-state neutral">
      <span className="pay-state-icon" aria-hidden="true">
        <Icon name="flag" size={20} />
      </span>
      <div className="pay-state-body">
        <h3>Status pembayaran</h3>
        <p>
          Status tagihan saat ini: {STATUS_LABEL[order.status] ?? order.status}.
        </p>
      </div>
    </div>
  );
}

function StaffPanelCard() {
  return (
    <section className="pay-card pay-panel" aria-label="Panel Guru & Admin">
      <header className="pay-panel-head">
        <span className="pay-icon pay-panel-icon" aria-hidden="true">
          <Icon name="user" size={19} />
        </span>
        <div className="pay-panel-title">
          <h2>Panel Guru &amp; Admin</h2>
          <p>Pantauan Siklus &amp; Kelola Soal</p>
        </div>
        <span className="pay-panel-badge">Admin</span>
      </header>
      <div className="pay-panel-body">
        <div className="pay-panel-preview">
          <div className="pay-table-head" aria-hidden="true">
            <span>Nama</span>
            <span>Progres</span>
            <span>Kehadiran</span>
            <span>Kuis</span>
          </div>
          <div className="pay-panel-lock">
            <span className="pay-panel-lock-icon" aria-hidden="true">
              <Icon name="lock" size={17} />
            </span>
            <p className="pay-panel-empty">
              Data murid hanya tampil untuk akun Guru atau Admin.
            </p>
          </div>
        </div>
        <a className="pay-panel-cta" href="#/teacher">
          Buka Panel Guru/Admin <Icon name="arrow" size={14} />
        </a>
      </div>
    </section>
  );
}

export default function Payment() {
  const [state, setState] = useState("loading");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      setData(await api("/orders/checkout"));
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startCheckout = async () => {
    setBusy(true);
    setActionError("");
    try {
      const r = await api("/orders/checkout", { method: "POST", body: {} });
      setData((prev) => ({
        ...(prev || {}),
        order: {
          id: r.orderId,
          status: r.status,
          amount: r.amount,
          paidAt: null,
        },
        checkout: {
          productName: r.product?.name ?? "",
          price: r.product?.price ?? r.amount,
          mode: r.mode,
          checkoutUrl: r.checkoutUrl,
        },
      }));
    } catch (e) {
      setActionError(e.message || "Gagal memulai pembayaran.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading")
    return (
      <div className="pay">
        <Spinner label="Memuat status pembayaran…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="pay">
        <ErrorBox error={error} retry={load} />
      </div>
    );

  const order = data?.order ?? null;
  const checkout = data?.checkout ?? null;
  const status = order?.status ?? "none";
  const tone = STATUS_TONE[status] || "neutral";
  const label = order ? (STATUS_LABEL[status] ?? status) : "Belum ada tagihan";
  const amount = order?.amount ?? checkout?.price ?? null;
  const productName = checkout?.productName || "Pendaftaran Padepokan TOEFL";
  const paidAt = order?.paidAt ? formatPaidAt(order.paidAt) : "";
  const method = checkout?.mode === "link" ? "Lynk.id" : "Tagihan pendaftaran";

  return (
    <div className="pay">
      <header className="pay-topbar">
        <div className="pay-topbar-top">
          <div>
            <span className="eyebrow">PEMBAYARAN</span>
            <div className="pay-title-row">
              <h1>Pembayaran Pendaftaran</h1>
              <span className="pay-padepokan">Padepokan</span>
            </div>
          </div>
          <button type="button" className="pay-refresh" onClick={load}>
            <Icon name="refresh" size={15} />
            Perbarui status
          </button>
        </div>
        <PageTabs />
      </header>

      {actionError && (
        <div className="inline-error" role="alert">
          {actionError}
        </div>
      )}

      <div className="pay-layout">
        <div className="pay-col">
          {!order ? (
            <section className="pay-card pay-empty">
              <p className="pay-hero-sub">{heroCopy(order)}</p>
              <div className="pay-hero-meta">
                <span className={`pay-badge ${tone}`}>
                  <Icon name="flag" size={14} /> {label}
                </span>
                <span className="pay-badge">
                  <Icon name="lock" size={14} /> Diproses aman oleh Lynk.id
                </span>
              </div>
              <EmptyState
                title="Belum ada tagihan"
                hint="Klik tombol di bawah untuk membuat tagihan pendaftaran lewat Lynk.id."
              />
              <div className="pay-empty-action">
                <button
                  type="button"
                  className="btn primary"
                  onClick={startCheckout}
                  disabled={busy}
                >
                  {busy ? "Memproses…" : "Bayar sekarang"}
                  <Icon name="arrow" size={17} />
                </button>
              </div>
            </section>
          ) : (
            <section className={`pay-card ${tone}`}>
              <header className="pay-card-head">
                <div className="pay-card-title">
                  <span className="pay-icon" aria-hidden="true">
                    <Icon name="flag" size={20} />
                  </span>
                  <div>
                    <span className="pay-kicker">Tagihan pendaftaran</span>
                    <h2>Pembayaran &amp; Paket</h2>
                    <p className="pay-card-sub">
                      {label} · {productName}
                    </p>
                  </div>
                </div>
                <span className={`pay-status ${tone}`}>{label}</span>
              </header>

              <p className="pay-hero-sub">{heroCopy(order)}</p>
              <div className="pay-hero-meta">
                <span className={`pay-badge ${tone}`}>
                  <Icon name="flag" size={14} /> {label}
                </span>
                <span className="pay-badge">
                  <Icon name="lock" size={14} /> Diproses aman oleh Lynk.id
                </span>
              </div>

              {amount !== null && (
                <div className="pay-amount">
                  <div>
                    <span className="pay-amount-label">
                      Total Paket Padepokan
                    </span>
                    <strong>{formatRp(amount)}</strong>
                  </div>
                  {checkout?.mode === "link" && (
                    <span className="pay-amount-badge">
                      <Icon name="lock" size={14} /> Lynk.id
                    </span>
                  )}
                </div>
              )}

              <dl className="pay-details">
                {order.id && (
                  <div>
                    <dt>ID pesanan</dt>
                    <dd>
                      <code translate="no">{order.id}</code>
                    </dd>
                  </div>
                )}
                {checkout?.mode && (
                  <div>
                    <dt>Metode</dt>
                    <dd>
                      {checkout.mode === "link"
                        ? "Halaman pembayaran Lynk.id"
                        : checkout.mode}
                    </dd>
                  </div>
                )}
                {paidAt && (
                  <div>
                    <dt>Dibayar</dt>
                    <dd>{paidAt}</dd>
                  </div>
                )}
              </dl>

              <StatusPanel
                order={order}
                checkout={checkout}
                enrolled={Boolean(data?.enrolled)}
                busy={busy}
                onRetryCheckout={startCheckout}
              />

              <div className="pay-history">
                <h3>Riwayat Transaksi</h3>
                <ul className="pay-history-list">
                  <li>
                    <span className="pay-history-main">
                      {paidAt || "Tagihan terbaru"}
                      {" - "}
                      {method}
                      {amount !== null && (
                        <>
                          {" - "}
                          <strong>{formatRp(amount)}</strong>
                        </>
                      )}
                    </span>
                    <span className={`pay-history-status ${tone}`}>
                      {label}
                    </span>
                  </li>
                </ul>
              </div>
            </section>
          )}
        </div>

        <div className="pay-col">
          <section className="pay-info">
            <div className="pay-info-head">
              <span className="pay-info-icon" aria-hidden="true">
                <Icon name="guide" size={18} />
              </span>
              <div>
                <h2>Alur pembayaran</h2>
                <p className="pay-note">
                  Pembayaran diproses oleh Lynk.id. Setelah lunas, status akan
                  otomatis berubah menjadi Lunas (webhook) atau dapat diperbarui
                  di halaman ini.
                </p>
              </div>
            </div>
            <ol className="pay-steps" role="list">
              <li>
                <span className="pay-step-num" aria-hidden="true">
                  1
                </span>
                <div>
                  <strong>Selesaikan pembayaran</strong>
                  <p>
                    Klik tombol pembayaran, lalu selesaikan tagihan di halaman
                    Lynk.id.
                  </p>
                </div>
              </li>
              <li>
                <span className="pay-step-num" aria-hidden="true">
                  2
                </span>
                <div>
                  <strong>Status otomatis diperbarui</strong>
                  <p>
                    Webhook Lynk.id menandai tagihan lunas, atau tekan Perbarui
                    status.
                  </p>
                </div>
              </li>
              <li>
                <span className="pay-step-num" aria-hidden="true">
                  3
                </span>
                <div>
                  <strong>Mulai belajar</strong>
                  <p>
                    Akses Roadmap dan Padepokan terbuka setelah pembayaran
                    lunas.
                  </p>
                </div>
              </li>
            </ol>
          </section>
          <StaffPanelCard />
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import { formatDateTime } from "../format";
import "../program.css";
import "../payment.css";
import "../osee.css";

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

const STATUS_SHORT = {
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

function formatPaidAt(value) {
  return formatDateTime(value);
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
    <nav className="pyp-tabs" aria-label="Navigasi Pembayaran">
      {NAV.map(([label, href, id]) => (
        <a
          key={id}
          href={href}
          className={id === "payment" ? "pyp-tab is-active" : "pyp-tab"}
          aria-current={id === "payment" ? "page" : undefined}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

function StatusPanel({
  order,
  checkout,
  enrolled,
  busy,
  onRetryCheckout,
  tone,
}) {
  if (order.status === "paid") {
    return (
      <div className="pyp-state is-paid">
        <span className="pyp-state-icon" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
        <div className="pyp-state-body">
          <h3>Pembayaran lunas</h3>
          <p role="status">
            {enrolled
              ? "Kamu sudah terdaftar di cycle belajar."
              : "Pendaftaran cycle akan diproses admin."}
          </p>
          <div className="pyp-state-actions">
            <a className="btn primary small pyp-state-btn" href="#/roadmap">
              Buka Roadmap <Icon name="arrow" size={14} />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (order.status === "pending" && checkout?.checkoutUrl) {
    return (
      <div className="pyp-state is-pending">
        <span className="pyp-state-icon" aria-hidden="true">
          <Icon name="flag" size={20} />
        </span>
        <div className="pyp-state-body">
          <h3>Menunggu pembayaran</h3>
          <p>
            Selesaikan pembayaran di halaman Lynk.id. Status akan otomatis
            berubah menjadi Lunas setelah pembayaran diterima.
          </p>
          <div className="pyp-state-actions">
            <a
              className="btn primary small pyp-state-btn"
              href={checkout.checkoutUrl}
              target="_blank"
              rel="noreferrer"
            >
              Lanjut ke halaman pembayaran Lynk.id
              <Icon name="arrow" size={14} />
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
      <div className={`pyp-state ${failed ? "is-failed" : "is-pending"}`}>
        <span className="pyp-state-icon" aria-hidden="true">
          <Icon name={failed ? "close" : "flag"} size={20} />
        </span>
        <div className="pyp-state-body">
          <h3>
            {failed ? "Pembayaran belum berhasil" : "Lanjutkan pembayaran"}
          </h3>
          <p>
            {failed
              ? "Tagihan sebelumnya gagal atau kedaluwarsa. Buat tagihan baru untuk melanjutkan pendaftaran."
              : "Buat tautan pembayaran Lynk.id untuk menyelesaikan pendaftaran."}
          </p>
          <div className="pyp-state-actions">
            <button
              type="button"
              className="btn primary small pyp-state-btn"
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
      <div className="pyp-state is-refunded">
        <span className="pyp-state-icon" aria-hidden="true">
          <Icon name="back" size={20} />
        </span>
        <div className="pyp-state-body">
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
    <div className={`pyp-state is-${tone || "neutral"}`}>
      <span className="pyp-state-icon" aria-hidden="true">
        <Icon name="flag" size={20} />
      </span>
      <div className="pyp-state-body">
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
    <section className="pyp-panel" aria-label="Panel Guru & Admin">
      <header className="pyp-panel-head">
        <span className="pyp-icon is-purple" aria-hidden="true">
          <Icon name="user" size={18} />
        </span>
        <div className="pyp-panel-title">
          <h2>Panel Guru &amp; Admin</h2>
          <p>Pantauan siklus &amp; kelola soal</p>
        </div>
        <span className="pyp-badge is-purple">Guru / Admin</span>
      </header>
      <div className="pyp-lock-preview">
        <div className="pyp-lock-table" aria-hidden="true">
          <span>Nama</span>
          <span>Progres</span>
          <span>Kehadiran</span>
          <span>Kuis</span>
        </div>
        <div className="pyp-lock-body">
          <span className="pyp-lock-icon">
            <Icon name="lock" size={17} />
          </span>
          <p>Data murid hanya tampil untuk akun Guru atau Admin.</p>
        </div>
      </div>
      <a className="pyp-panel-cta" href="#/teacher">
        Buka Panel Guru/Admin <Icon name="arrow" size={13} />
      </a>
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
      <div className="pyp-shell">
        <Spinner label="Memuat status pembayaran…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="pyp-shell">
        <ErrorBox error={error} retry={load} />
      </div>
    );

  const order = data?.order ?? null;
  const checkout = data?.checkout ?? null;
  const status = order?.status ?? "none";
  const tone = STATUS_TONE[status] || "neutral";
  const label = order ? (STATUS_LABEL[status] ?? status) : "Belum ada tagihan";
  const shortLabel = order ? (STATUS_SHORT[status] ?? status) : "—";
  const amount = order?.amount ?? checkout?.price ?? null;
  const productName = checkout?.productName || "Pendaftaran Padepokan TOEFL";
  const paidAt = order?.paidAt ? formatPaidAt(order.paidAt) : "";
  const method = checkout?.mode === "link" ? "Lynk.id" : "Tagihan pendaftaran";

  return (
    <div className="pyp-shell">
      <header className="pyp-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="flag" size={13} /> PEMBAYARAN
          </span>
          <h2>Pembayaran Pendaftaran</h2>
          <p>{heroCopy(order)}</p>
        </div>
        <div className="pyp-hero-side">
          <div className="pyp-hero-stats" aria-label="Ringkasan pembayaran">
            <div className="pyp-stat">
              <span>Status tagihan</span>
              <strong className={`is-${tone}`}>{shortLabel}</strong>
              <small>{productName}</small>
            </div>
            <div className="pyp-stat">
              <span>Total paket</span>
              <strong>{amount !== null ? formatRp(amount) : "—"}</strong>
              <small>Diproses aman via Lynk.id</small>
            </div>
          </div>
          <button type="button" className="pyp-refresh" onClick={load}>
            <Icon name="refresh" size={14} /> Perbarui status
          </button>
        </div>
      </header>

      <PageTabs />

      {actionError && (
        <div className="c4-notice is-error" role="alert">
          <Icon name="close" size={15} /> {actionError}
        </div>
      )}

      <div className="pyp-layout">
        <div className="pyp-col">
          {!order ? (
            <section className="pyp-panel pyp-empty-panel">
              <div className="pyp-empty">
                <span className="c4-empty-icon">
                  <Icon name="flag" size={24} />
                </span>
                <h2>Belum ada tagihan</h2>
                <p>
                  Klik tombol di bawah untuk membuat tagihan pendaftaran lewat
                  Lynk.id. Akses belajar terbuka setelah pembayaran lunas.
                </p>
                <div className="pyp-empty-meta">
                  <span className={`pyp-badge is-${tone}`}>
                    <Icon name="flag" size={12} /> {label}
                  </span>
                  <span className="pyp-badge">
                    <Icon name="lock" size={12} /> Diproses aman oleh Lynk.id
                  </span>
                </div>
                <button
                  type="button"
                  className="btn primary small pyp-pay-btn"
                  onClick={startCheckout}
                  disabled={busy}
                >
                  {busy ? "Memproses…" : "Bayar sekarang"}
                  <Icon name="arrow" size={14} />
                </button>
              </div>
            </section>
          ) : (
            <section className="pyp-panel">
              <header className="pyp-panel-head">
                <span className={`pyp-icon is-${tone}`} aria-hidden="true">
                  <Icon name="flag" size={18} />
                </span>
                <div className="pyp-panel-title">
                  <span className="pyp-kicker">Tagihan pendaftaran</span>
                  <h2>Pembayaran &amp; Paket</h2>
                  <p>
                    {label} · {productName}
                  </p>
                </div>
                <span className={`pyp-status is-${tone}`}>{label}</span>
              </header>

              <p className="pyp-copy">{heroCopy(order)}</p>
              <div className="pyp-meta">
                <span className={`pyp-badge is-${tone}`}>
                  <Icon name="flag" size={12} /> {label}
                </span>
                <span className="pyp-badge">
                  <Icon name="lock" size={12} /> Diproses aman oleh Lynk.id
                </span>
              </div>

              {amount !== null && (
                <div className="pyp-amount">
                  <div>
                    <span>Total Paket Padepokan</span>
                    <strong>{formatRp(amount)}</strong>
                  </div>
                  {checkout?.mode === "link" && (
                    <span className="pyp-amount-badge">
                      <Icon name="lock" size={12} /> Lynk.id
                    </span>
                  )}
                </div>
              )}

              <dl className="pyp-details">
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
                tone={tone}
              />

              <div className="pyp-history">
                <h3>Riwayat Transaksi</h3>
                <div className="pyp-history-row">
                  <span>
                    {paidAt || "Tagihan terbaru"} · {method}
                    {amount !== null && (
                      <>
                        {" · "}
                        <strong>{formatRp(amount)}</strong>
                      </>
                    )}
                  </span>
                  <span className={`pyp-history-status is-${tone}`}>
                    {label}
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>

        <div className="pyp-col">
          <section className="pyp-panel">
            <header className="pyp-panel-head">
              <span className="pyp-icon is-green" aria-hidden="true">
                <Icon name="guide" size={18} />
              </span>
              <div className="pyp-panel-title">
                <h2>Alur pembayaran</h2>
                <p>
                  Pembayaran diproses oleh Lynk.id. Setelah lunas, status
                  otomatis berubah menjadi Lunas.
                </p>
              </div>
            </header>
            <ol className="pyp-steps" role="list">
              <li>
                <span className="pyp-step-num" aria-hidden="true">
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
                <span className="pyp-step-num" aria-hidden="true">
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
                <span className="pyp-step-num" aria-hidden="true">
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

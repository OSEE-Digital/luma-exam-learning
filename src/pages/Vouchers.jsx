import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Icon, Spinner, ErrorBox } from "../components/UI";
import { formatDate } from "../format";
import EmptyState from "../components/EmptyState";
import "../program.css";
import "../vouchers.css";

const STATUS = {
  active: "Aktif",
  used: "Sudah Dipakai",
  expired: "Kadaluarsa",
};

const VOUCHER_META = {
  mockup: { icon: "target", kicker: "Mockup · Hari 1" },
  official: { icon: "trophy", kicker: "Tes Resmi · Hari 7" },
};

function VoucherCard({ title, voucher, kind }) {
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
      <article className="vch-card empty">
        <header className="vch-card-head">
          <div className="vch-card-title">
            <span className="vch-icon">
              <Icon name={meta.icon} size={20} />
            </span>
            <div>
              <span className="vch-kicker">{meta.kicker}</span>
              <h2>{title}</h2>
            </div>
          </div>
        </header>
        <EmptyState
          compact
          title="Belum diberikan"
          hint="Admin belum menetapkan voucher ini."
        />
      </article>
    );
  }

  return (
    <article className={`vch-card ${voucher.status}`}>
      <header className="vch-card-head">
        <div className="vch-card-title">
          <span className="vch-icon">
            <Icon name={meta.icon} size={20} />
          </span>
          <div>
            <span className="vch-kicker">{meta.kicker}</span>
            <h2>{title}</h2>
          </div>
        </div>
        <span className={`vch-status ${voucher.status}`}>
          {STATUS[voucher.status]}
        </span>
      </header>
      <div className="vch-code-wrap">
        <span className="vch-code-label">Kode voucher</span>
        <code className="vch-code">{voucher.code}</code>
      </div>
      <div className="vch-meta">
        {voucher.expiresAt && (
          <span>
            <Icon name="flag" size={14} /> Berlaku sampai{" "}
            {formatDate(voucher.expiresAt)}
          </span>
        )}
      </div>
      <div className="vch-actions">
        <button
          className="btn primary small"
          onClick={copy}
          disabled={voucher.status !== "active"}
        >
          <Icon name="check" size={16} /> {copied ? "Tersalin" : "Salin kode"}
        </button>
        <a
          className="btn secondary small"
          href={voucher.oseeUrl}
          target="_blank"
          rel="noreferrer"
        >
          Buka osee.co.id <Icon name="arrow" size={14} />
        </a>
      </div>
      <p className="vch-guide">
        <Icon name="guide" size={16} />
        <span>{voucher.oseeGuide}</span>
      </p>
    </article>
  );
}

export default function Vouchers() {
  const [state, setState] = useState("loading"),
    [data, setData] = useState(null),
    [error, setError] = useState(null);
  const load = useCallback(async () => {
    setState("loading");
    try {
      setData(await api("/vouchers"));
      setState("ready");
    } catch (e) {
      if (e.status === 403 && e.code === "NOT_ENROLLED")
        setState("not-enrolled");
      else {
        setError(e);
        setState("error");
      }
    }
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
        <article className="vch-card empty vch-empty">
          <EmptyState
            title="Voucher belum tersedia"
            hint="Voucher tersedia setelah kamu terdaftar di cycle."
          />
        </article>
      </div>
    );

  const available = [data.mockup, data.official].filter(Boolean);
  const activeCount = available.filter(
    (voucher) => voucher.status === "active",
  ).length;

  return (
    <div className="vch">
      <header className="vch-hero">
        <span className="eyebrow">VOUCHER OSEE</span>
        <h1>Voucher ujianmu</h1>
        <p className="vch-hero-sub">
          Kamu punya dua voucher: <strong>Mockup</strong> untuk pre-test (Day 1)
          dan <strong>Tes Resmi</strong> (Day 7). Voucher resmi berlaku maksimal
          30 hari sejak Day 1.
        </p>
        <div className="vch-hero-meta">
          <span className="vch-badge">
            <Icon name="star" size={14} /> {available.length} voucher
          </span>
          {activeCount > 0 && (
            <span className="vch-badge ok">
              <Icon name="check" size={14} /> {activeCount} aktif
            </span>
          )}
        </div>
      </header>
      <div className="vch-grid">
        <VoucherCard
          title="Voucher Mockup"
          kind="mockup"
          voucher={data.mockup}
        />
        <VoucherCard
          title="Voucher Tes Resmi"
          kind="official"
          voucher={data.official}
        />
      </div>
    </div>
  );
}

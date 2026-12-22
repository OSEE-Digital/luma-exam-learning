import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import { formatCyclePeriod, formatCycleRange, formatDate, formatDateTime } from "../format";
import EmptyState from "../components/EmptyState";
import SupportInbox, { useSupportUnread } from "../components/SupportInbox";
import { CharacterAvatar, DEFAULT_AVATAR_ID } from "../components/Avatar";
import AvatarPicker from "../components/AvatarPicker";
import { buildPageItems } from "../components/BankBrowser";
import "../program.css";
import "../admin-bank.css";
import "../admin.css";
import "../osee.css";

const ROLES = ["murid", "guru", "admin"];
const ROLE_LABELS = { murid: "Murid", guru: "Guru", admin: "Admin" };
const SUBJECTS = ["listening", "structure", "written", "reading"];
const SUBJECT_LABELS = {
  listening: "Listening",
  structure: "Structure",
  written: "Written",
  reading: "Reading",
};

const formatRupiah = (value) =>
  typeof value === "number"
    ? `Rp ${new Intl.NumberFormat("id-ID").format(value)}`
    : "—";

const cycleNameFor = (cycle) => {
  if (!cycle) return "";
  const label = cycle.name || cycle.label || "";
  if (label && !/^Cycle \d{4}-\d{2}-\d{2}$/.test(label.trim())) return label;
  return `Cycle ${formatCyclePeriod(
    cycle.day1_date,
    cycle.endDate ?? cycle.end_date,
  )}`;
};

function Section({ title, children, onSubmit }) {
  return (
    <form className="studio-card" onSubmit={onSubmit}>
      <h2>{title}</h2>
      {children}
    </form>
  );
}

export default function Admin({ user, onLogout }) {
  const [tab, setTab] = useState("users"),
    [state, setState] = useState("loading"),
    [error, setError] = useState(null),
    [msg, setMsg] = useState(null),
    [users, setUsers] = useState([]),
    [cycles, setCycles] = useState([]),
    [enrollments, setEnrollments] = useState([]),
    [vouchers, setVouchers] = useState([]),
    [orders, setOrders] = useState([]),
    [bankRotation, setBankRotation] = useState(null),
    [bankQuestions, setBankQuestions] = useState([]);
  const [uForm, setUForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "guru",
    avatarId: DEFAULT_AVATAR_ID,
  });
  const [userQuery, setUserQuery] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [voucherQuery, setVoucherQuery] = useState("");
  const [voucherFilter, setVoucherFilter] = useState("all");
  const [orderQuery, setOrderQuery] = useState("");
  const [orderFilter, setOrderFilter] = useState("all");
  const [cForm, setCForm] = useState({ day1Date: "", name: "", endDate: "" });
  const [eForm, setEForm] = useState({
    userId: "",
    teacherId: "",
    cycleId: "",
  });
  const [vForm, setVForm] = useState({
    codes: "",
    type: "mockup",
    expiresAt: "",
  });
  const [bankForm, setBankForm] = useState({ json: "" });
  const [bankSubject, setBankSubject] = useState("all");
  const [bankQuery, setBankQuery] = useState("");
  const [bankPage, setBankPage] = useState(1);
  const [bankPageSize] = useState(8);
  const [bankTotal, setBankTotal] = useState(0);
  const [bankPages, setBankPages] = useState(1);
  const [bankLoading, setBankLoading] = useState(false);
  const [supportUnread, setSupportUnread] = useSupportUnread();

  const refresh = useCallback(async () => {
    try {
      const [u, cy, en, vo, or] = await Promise.all([
        api("/admin/users"),
        api("/admin/cycles"),
        api("/admin/enrollments"),
        api("/admin/vouchers"),
        api("/admin/orders"),
      ]);
      setUsers(u.users);
      setCycles(cy.cycles);
      setEnrollments(en.enrollments);
      setVouchers(vo.vouchers);
      setOrders(or.orders);
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
    try {
      const rot = await api("/admin/bank/rotation");
      setBankRotation(rot);
    } catch {
      setBankRotation(null);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const loadBankQuestions = useCallback(
    async (pageOverride) => {
      const page = pageOverride ?? bankPage;
      setBankLoading(true);
      try {
        const p = new URLSearchParams();
        if (bankSubject !== "all") p.set("subject", bankSubject);
        if (bankQuery.trim()) p.set("q", bankQuery.trim());
        p.set("page", String(page));
        p.set("pageSize", String(bankPageSize));
        const r = await api(`/admin/bank/questions?${p.toString()}`);
        setBankQuestions(r.questions ?? []);
        setBankTotal(r.total ?? 0);
        setBankPages(r.pages ?? 1);
        if (r.page && r.page !== page) setBankPage(r.page);
      } catch {
        setBankQuestions([]);
        setBankTotal(0);
        setBankPages(1);
      } finally {
        setBankLoading(false);
      }
    },
    [bankSubject, bankQuery, bankPage, bankPageSize],
  );

  useEffect(() => {
    if (tab !== "bank") return;
    const timer = setTimeout(() => loadBankQuestions(), bankQuery ? 300 : 0);
    return () => clearTimeout(timer);
  }, [tab, loadBankQuestions, bankQuery]);

  const removeQuestion = async (id) => {
    setMsg(null);
    setError(null);
    try {
      await api(`/admin/bank/questions/${id}`, { method: "DELETE", body: {} });
      setMsg("Soal dihapus.");
      try {
        setBankRotation(await api("/admin/bank/rotation"));
      } catch {
        setBankRotation(null);
      }
      await loadBankQuestions();
    } catch (e) {
      setError(e);
    }
  };

  const run = async (fn) => {
    setMsg(null);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e);
    }
  };

  if (state === "loading") return <Spinner label="Memuat konsol admin…" />;
  if (state === "error") return <ErrorBox error={error} retry={refresh} />;

  const murid = users.filter((u) => u.role === "murid");
  const guru = users.filter((u) => u.role === "guru");
  const adminCount = users.filter((u) => u.role === "admin").length;
  const userFiltered = users.filter(
    (u) =>
      (userFilter === "all" || u.role === userFilter) &&
      (!userQuery.trim() ||
        `${u.name} ${u.email}`
          .toLowerCase()
          .includes(userQuery.trim().toLowerCase())),
  );
  const voucherStatusCounts = {
    all: vouchers.length,
    available: vouchers.filter((v) => v.effective === "active").length,
    assigned: vouchers.filter((v) => v.assigned).length,
    used: vouchers.filter((v) => v.effective === "used").length,
    expired: vouchers.filter((v) => v.effective === "expired").length,
  };
  const voucherFiltered = vouchers.filter((v) => {
    const query = voucherQuery.trim().toLowerCase();
    const matchesQuery =
      !query || String(v.code || "").toLowerCase().includes(query);
    const matchesFilter =
      voucherFilter === "all"
        ? true
        : voucherFilter === "available"
          ? v.effective === "active"
          : voucherFilter === "assigned"
            ? Boolean(v.assigned)
            : voucherFilter === "used"
              ? v.effective === "used"
              : voucherFilter === "expired"
                ? v.effective === "expired"
                : true;
    return matchesQuery && matchesFilter;
  });
  const orderStatusCounts = {
    all: orders.length,
    pending: orders.filter((o) => o.status === "pending").length,
    paid: orders.filter((o) => o.status === "paid").length,
    failed: orders.filter((o) => o.status === "failed").length,
    refunded: orders.filter((o) => o.status === "refunded").length,
  };
  const orderFiltered = orders.filter((o) => {
    const query = orderQuery.trim().toLowerCase();
    const matchesQuery =
      !query ||
      `${o.name || ""} ${o.email || ""} ${o.id || ""} ${o.provider_ref || ""}`
        .toLowerCase()
        .includes(query);
    const matchesFilter = orderFilter === "all" || o.status === orderFilter;
    return matchesQuery && matchesFilter;
  });
  const avatarById = Object.fromEntries(
    users.map((u) => [u.id, u.avatarId || DEFAULT_AVATAR_ID]),
  );
  const avatarFor = (id) => avatarById[id] || DEFAULT_AVATAR_ID;

  return (
    <div className="staff-shell">
      <header className="staff-top">
        <div className="staff-brand">
          <Brand />
          <span className="staff-role">ADMIN</span>
        </div>
        <div className="staff-nav">
          <div className="staff-tabs">
            {["users", "cycles", "vouchers", "orders", "bank", "feedback", "support"].map(
              (t) => (
                <button
                  key={t}
                  className={tab === t ? "active" : ""}
                  onClick={() => setTab(t)}
                >
                  {t === "support" ? (
                    <>
                      Bantuan
                      {supportUnread > 0 && tab !== "support" && (
                        <span className="support-tab-badge">
                          {supportUnread > 9 ? "9+" : supportUnread}
                        </span>
                      )}
                    </>
                  ) : t === "users" ? (
                    "Pengguna"
                  ) : t === "cycles" ? (
                    "Cycle"
                  ) : t === "vouchers" ? (
                    "Voucher"
                  ) : t === "orders" ? (
                    "Pembayaran"
                  ) : t === "feedback" ? (
                    "Feedback"
                  ) : (
                    "Bank Soal"
                  )}
                </button>
              ),
            )}
          </div>
        </div>
        <div className="staff-actions">
          <a className="btn secondary small" href="#/profile-edit">
            <Icon name="user" size={16} /> Profil
          </a>
          <button className="btn logout small" onClick={onLogout}>
            <Icon name="exit" size={16} /> Keluar
          </button>
        </div>
      </header>
      <main className="staff-main">
        <div className="page-heading">
          <div>
            <span className="eyebrow">KONSOL ADMIN</span>
            <h1>Halo, {user.name}</h1>
          </div>
        </div>
        {msg && <div className="inline-ok">{msg}</div>}
        {error && <div className="inline-error">{error.message}</div>}

        {tab === "users" && (
          <section className="au-shell">
            <header className="au-hero">
              <div className="c4-hero-copy">
                <span className="c4-eyebrow">
                  <Icon name="user" size={13} /> MANAJEMEN PENGGUNA
                </span>
                <h2>Kelola akun murid, guru & admin</h2>
                <p>
                  Buat akun baru, atur peran akses, dan cari pengguna dengan
                  cepat. Perubahan peran langsung berlaku setelah disimpan.
                </p>
              </div>
              <div className="au-stats" aria-label="Ringkasan pengguna">
                <div className="au-stat">
                  <span>Total</span>
                  <strong>{users.length}</strong>
                  <small>pengguna</small>
                </div>
                <div className="au-stat is-murid">
                  <span>Murid</span>
                  <strong>{murid.length}</strong>
                  <small>akun</small>
                </div>
                <div className="au-stat is-guru">
                  <span>Guru</span>
                  <strong>{guru.length}</strong>
                  <small>akun</small>
                </div>
                <div className="au-stat is-admin">
                  <span>Admin</span>
                  <strong>{adminCount}</strong>
                  <small>akun</small>
                </div>
              </div>
            </header>

            <div className="au-layout">
              <form
                className="c4-panel au-create"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    uForm.role === "admin" &&
                    !window.confirm(
                      "Buat akun dengan hak akses Admin? Akun admin dapat mengelola seluruh data dan peran pengguna.",
                    )
                  )
                    return;
                  run(async () => {
                    await api("/admin/users", { method: "POST", body: uForm });
                    setUForm({
                      name: "",
                      email: "",
                      password: "",
                      role: "guru",
                      avatarId: DEFAULT_AVATAR_ID,
                    });
                    setShowUserPassword(false);
                    setMsg("Pengguna dibuat.");
                  });
                }}
              >
                <header className="c4-panel-head">
                  <div>
                    <span className="c4-panel-title">
                      Buat pengguna baru
                    </span>
                    <span className="c4-panel-sub">
                      Tambahkan akun guru, murid, atau admin
                    </span>
                  </div>
                  <span className="au-form-icon" aria-hidden="true">
                    <Icon name="plus" size={16} />
                  </span>
                </header>

                <div className="au-form">
                  <label className="au-field">
                    <span>Nama lengkap</span>
                    <div className="au-input">
                      <Icon name="user" size={15} />
                      <input
                        placeholder="Nama lengkap"
                        autoComplete="name"
                        value={uForm.name}
                        onChange={(e) =>
                          setUForm({ ...uForm, name: e.target.value })
                        }
                        required
                      />
                    </div>
                  </label>
                  <label className="au-field">
                    <span>Email</span>
                    <div className="au-input">
                      <Icon name="mail" size={15} />
                      <input
                        type="email"
                        placeholder="nama@email.com"
                        autoComplete="email"
                        value={uForm.email}
                        onChange={(e) =>
                          setUForm({ ...uForm, email: e.target.value })
                        }
                        required
                      />
                    </div>
                  </label>
                  <label className="au-field">
                    <span>Kata sandi</span>
                    <div className="au-input">
                      <Icon name="lock" size={15} />
                      <input
                        type={showUserPassword ? "text" : "password"}
                        placeholder="Masukkan kata sandi"
                        autoComplete="new-password"
                        value={uForm.password}
                        onChange={(e) =>
                          setUForm({ ...uForm, password: e.target.value })
                        }
                        required
                      />
                      <button
                        type="button"
                        className="au-eye"
                        aria-label={
                          showUserPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        onClick={() =>
                          setShowUserPassword((value) => !value)
                        }
                      >
                        <Icon
                          name={showUserPassword ? "close" : "eye"}
                          size={14}
                        />
                      </button>
                    </div>
                  </label>
                  <label className="au-field">
                    <span>Peran</span>
                    <div className="au-input">
                      <Icon name="flag" size={15} />
                      <select
                        value={uForm.role}
                        onChange={(e) =>
                          setUForm({ ...uForm, role: e.target.value })
                        }
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                </div>

                <div className="au-avatar-block">
                  <span className="au-block-label">Avatar akun</span>
                  <AvatarPicker
                    compact
                    value={uForm.avatarId}
                    onChange={(avatarId) =>
                      setUForm({ ...uForm, avatarId })
                    }
                    title="Pilih Karaktermu"
                    subtitle="Karakter yang tampil untuk guru atau murid."
                  />
                </div>

                <div className="au-create-actions">
                  <button className="btn primary small au-submit">
                    <Icon name="plus" size={14} /> Buat pengguna
                  </button>
                  <span className="au-hint">
                    Akun admin memiliki akses penuh ke seluruh data.
                  </span>
                </div>
              </form>

              <section className="c4-panel au-list-panel">
                <header className="au-list-head">
                  <div>
                    <span className="c4-panel-title">
                      Daftar pengguna
                    </span>
                    <span className="c4-panel-sub">
                      {userFiltered.length} dari {users.length} pengguna
                    </span>
                  </div>
                  <div className="au-search">
                    <Icon name="search" size={16} />
                    <input
                      type="search"
                      placeholder="Cari nama atau email…"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      aria-label="Cari pengguna"
                    />
                    {userQuery && (
                      <button
                        type="button"
                        aria-label="Hapus pencarian"
                        onClick={() => setUserQuery("")}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                </header>

                <div
                  className="au-filters"
                  role="tablist"
                  aria-label="Filter peran"
                >
                  {[
                    ["all", "Semua", users.length],
                    ["murid", "Murid", murid.length],
                    ["guru", "Guru", guru.length],
                    ["admin", "Admin", adminCount],
                  ].map(([id, label, count]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={userFilter === id}
                      className={userFilter === id ? "active" : ""}
                      onClick={() => setUserFilter(id)}
                    >
                      {label}
                      <span>{count}</span>
                    </button>
                  ))}
                </div>

                <div className="au-users">
                  {userFiltered.length === 0 ? (
                    <div className="au-empty">
                      <span className="c4-empty-icon">
                        <Icon name="user" size={22} />
                      </span>
                      <strong>Tidak ada pengguna</strong>
                      <p>
                        Coba ubah filter peran atau kata kunci pencarian.
                      </p>
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={() => {
                          setUserFilter("all");
                          setUserQuery("");
                        }}
                      >
                        Reset filter
                      </button>
                    </div>
                  ) : (
                    userFiltered.map((u) => (
                      <article className="au-user" key={u.id}>
                        <span className="au-avatar">
                          <CharacterAvatar
                            avatarId={u.avatarId || DEFAULT_AVATAR_ID}
                            size={40}
                            label={
                              u.name ? `Avatar ${u.name}` : undefined
                            }
                          />
                        </span>
                        <div className="au-user-main">
                          <div className="au-user-name">
                            {u.name}
                            {u.id === user.id && (
                              <span className="au-you">Anda</span>
                            )}
                          </div>
                          <span className="au-user-email">{u.email}</span>
                        </div>
                        <div className="au-role-control">
                          <span className="au-role-label">Peran</span>
                          <select
                            className={`au-role-select role-${u.role}`}
                            value={u.role}
                            aria-label={`Peran ${u.name}`}
                            disabled={u.id === user.id}
                            title={
                              u.id === user.id
                                ? "Peran akun sendiri tidak dapat diubah"
                                : undefined
                            }
                            onChange={(e) => {
                              const next = e.target.value;
                              if (next === u.role) return;
                              if (
                                !window.confirm(
                                  `Ubah peran ${u.name} menjadi ${ROLE_LABELS[next]}?`,
                                )
                              ) {
                                e.target.value = u.role;
                                return;
                              }
                              run(() =>
                                api(`/admin/users/${u.id}`, {
                                  method: "PATCH",
                                  body: { role: next },
                                }),
                              );
                            }}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </section>
            </div>
          </section>
        )}

        {tab === "cycles" && (
          <section className="ac-shell">
            <header className="ac-hero">
              <div className="c4-hero-copy">
                <span className="c4-eyebrow">
                  <Icon name="refresh" size={13} /> MANAJEMEN CYCLE
                </span>
                <h2>Atur cycle belajar &amp; enrollment</h2>
                <p>
                  Buat cycle baru dengan nama dan periode, daftarkan murid
                  beserta guru pembimbingnya, lalu pantau seluruh cycle dari
                  satu tempat.
                </p>
              </div>
              <div className="ac-stats" aria-label="Ringkasan cycle">
                <div className="ac-stat">
                  <span>Total cycle</span>
                  <strong>{cycles.length}</strong>
                  <small>tersimpan</small>
                </div>
                <div className="ac-stat is-active">
                  <span>Aktif</span>
                  <strong>
                    {
                      cycles.filter((c) => {
                        const status = c.effectiveStatus || c.status;
                        return status === "active" || status === "upcoming";
                      }).length
                    }
                  </strong>
                  <small>berjalan / akan datang</small>
                </div>
                <div className="ac-stat is-done">
                  <span>Selesai</span>
                  <strong>
                    {
                      cycles.filter((c) =>
                        ["expired", "closed"].includes(
                          c.effectiveStatus || c.status,
                        ),
                      ).length
                    }
                  </strong>
                  <small>berakhir / ditutup</small>
                </div>
                <div className="ac-stat is-enroll">
                  <span>Enrollment</span>
                  <strong>{enrollments.length}</strong>
                  <small>aktif</small>
                </div>
              </div>
            </header>

            <div className="ac-layout">
              <div className="ac-forms">
                <form
                  className="c4-panel ac-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      await api("/admin/cycles", {
                        method: "POST",
                        body: {
                          day1Date: cForm.day1Date || undefined,
                          name: cForm.name || undefined,
                          endDate: cForm.endDate || undefined,
                        },
                      });
                      setCForm({ day1Date: "", name: "", endDate: "" });
                      setMsg("Cycle dibuat/dipastikan.");
                    });
                  }}
                >
                  <header className="c4-panel-head">
                    <div>
                      <span className="c4-panel-title">
                        Buat cycle baru
                      </span>
                      <span className="c4-panel-sub">
                        Nama, periode, dan hari mulai
                      </span>
                    </div>
                    <span className="ac-form-icon" aria-hidden="true">
                      <Icon name="plus" size={16} />
                    </span>
                  </header>
                  <div className="ac-form-body">
                    <label className="ac-field">
                      <span>Nama cycle</span>
                      <input
                        value={cForm.name}
                        onChange={(e) =>
                          setCForm({ ...cForm, name: e.target.value })
                        }
                        placeholder="Misal: Cycle Desember Batch 1"
                      />
                    </label>
                    <div className="ac-row">
                      <label className="ac-field">
                        <span>Day 1 (harus Senin)</span>
                        <input
                          type="date"
                          value={cForm.day1Date}
                          onChange={(e) =>
                            setCForm({
                              ...cForm,
                              day1Date: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="ac-field">
                        <span>Tanggal selesai (opsional)</span>
                        <input
                          type="date"
                          value={cForm.endDate}
                          onChange={(e) =>
                            setCForm({
                              ...cForm,
                              endDate: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                    <span className="ac-hint">
                      Kosongkan Day 1 untuk otomatis Senin depan. Cycle
                      berjalan 7 hari dari Day 1.
                    </span>
                  </div>
                  <div className="ac-actions">
                    <button className="btn primary small ac-submit">
                      <Icon name="plus" size={14} /> Buat cycle
                    </button>
                  </div>
                </form>

                <form
                  className="c4-panel ac-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      await api("/admin/enrollments", {
                        method: "POST",
                        body: eForm,
                      });
                      setMsg("Murid terdaftar.");
                    });
                  }}
                >
                  <header className="c4-panel-head">
                    <div>
                      <span className="c4-panel-title">
                        Daftarkan murid ke cycle
                      </span>
                      <span className="c4-panel-sub">
                        Pilih murid, guru, dan cycle tujuan
                      </span>
                    </div>
                    <span className="ac-form-icon" aria-hidden="true">
                      <Icon name="user" size={16} />
                    </span>
                  </header>
                  <div className="ac-form-body">
                    <label className="ac-field">
                      <span>Murid</span>
                      <select
                        value={eForm.userId}
                        onChange={(e) =>
                          setEForm({ ...eForm, userId: e.target.value })
                        }
                        required
                      >
                        <option value="">Pilih murid…</option>
                        {murid.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="ac-row">
                      <label className="ac-field">
                        <span>Guru</span>
                        <select
                          value={eForm.teacherId}
                          onChange={(e) =>
                            setEForm({
                              ...eForm,
                              teacherId: e.target.value,
                            })
                          }
                        >
                          <option value="">(tanpa guru)</option>
                          {guru.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="ac-field">
                        <span>Cycle</span>
                        <select
                          value={eForm.cycleId}
                          onChange={(e) =>
                            setEForm({ ...eForm, cycleId: e.target.value })
                          }
                        >
                          <option value="">Senin depan</option>
                          {cycles.map((c) => (
                            <option key={c.id} value={c.id}>
                              {cycleNameFor(c)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <span className="ac-hint">
                      Kosongkan cycle untuk memakai cycle Senin depan.
                    </span>
                  </div>
                  <div className="ac-actions">
                    <button className="btn primary small ac-submit">
                      <Icon name="check" size={14} /> Daftarkan
                    </button>
                  </div>
                </form>
              </div>

              <section className="c4-panel ac-list-panel">
                <header className="c4-panel-head">
                  <div>
                    <span className="c4-panel-title">Daftar cycle</span>
                    <span className="c4-panel-sub">
                      {cycles.length} cycle tersedia
                    </span>
                  </div>
                </header>
                {cycles.length === 0 ? (
                  <div className="ac-empty">
                    <span className="c4-empty-icon">
                      <Icon name="flag" size={22} />
                    </span>
                    <strong>Belum ada cycle</strong>
                    <p>Buat cycle pertama lewat form di samping.</p>
                  </div>
                ) : (
                  <div className="ac-cycle-list">
                    {cycles.map((c) => {
                      const status =
                        c.effectiveStatus || c.status || "active";
                      const statusLabel =
                        status === "closed"
                          ? "Ditutup"
                          : status === "expired"
                            ? "Selesai"
                            : status === "upcoming"
                              ? "Akan datang"
                              : "Aktif";
                      return (
                        <article
                          key={c.id}
                          className={`ac-cycle is-${status}`}
                        >
                          <span className="ac-cycle-icon" aria-hidden="true">
                            <Icon name="flag" size={17} />
                          </span>
                          <div className="ac-cycle-main">
                            <div className="ac-cycle-top">
                              <strong>{cycleNameFor(c)}</strong>
                              <span className={`ac-status ${status}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <span className="ac-cycle-period">
                              {formatCyclePeriod(
                                c.day1_date,
                                c.endDate ?? c.end_date,
                              )}
                            </span>
                            <span className="ac-cycle-meta">
                              <Icon name="user" size={12} />{" "}
                              {c.students ?? 0} murid
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            <section className="c4-panel ac-enroll-panel">
              <header className="c4-panel-head">
                <div>
                  <span className="c4-panel-title">Enrollment aktif</span>
                  <span className="c4-panel-sub">
                    {enrollments.length} murid terdaftar saat ini
                  </span>
                </div>
                <span className="c4-count-chip">
                  {enrollments.length} aktif
                </span>
              </header>
              {enrollments.length === 0 ? (
                <div className="ac-empty">
                  <span className="c4-empty-icon">
                    <Icon name="user" size={22} />
                  </span>
                  <strong>Belum ada enrollment</strong>
                  <p>Daftarkan murid ke cycle lewat form di atas.</p>
                </div>
              ) : (
                <div className="ac-enroll-grid">
                  {enrollments.map((e) => {
                    const teacherName = users.find(
                      (u) => u.id === e.teacherId,
                    )?.name;
                    return (
                      <article key={e.id} className="ac-enroll-card">
                        <span className="ac-enroll-avatar">
                          <CharacterAvatar
                            avatarId={avatarFor(e.userId)}
                            size={38}
                            label={
                              e.name ? `Avatar ${e.name}` : undefined
                            }
                          />
                        </span>
                        <div className="ac-enroll-main">
                          <strong>{e.name}</strong>
                          <span className="ac-enroll-email">{e.email}</span>
                          <div className="ac-enroll-chips">
                            <span className="ac-chip">
                              <Icon name="book" size={11} />{" "}
                              {formatCyclePeriod(e.day1Date)}
                            </span>
                            {teacherName && (
                              <span className="ac-chip is-muted">
                                <Icon name="user" size={11} /> {teacherName}
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </section>
        )}

        {tab === "vouchers" && (
          <section className="vch-shell">
            <header className="vch-hero">
              <div className="c4-hero-copy">
                <span className="c4-eyebrow">
                  <Icon name="trophy" size={13} /> MANAJEMEN VOUCHER
                </span>
                <h2>Kelola voucher ujian OSEE</h2>
                <p>
                  Unggah kode voucher dari osee.co.id, assign ke enrollment
                  murid, dan pantau status pemakaiannya dengan cepat.
                </p>
              </div>
              <div className="vch-stats" aria-label="Ringkasan voucher">
                <div className="vch-stat">
                  <span>Total</span>
                  <strong>{vouchers.length}</strong>
                  <small>voucher</small>
                </div>
                <div className="vch-stat is-available">
                  <span>Tersedia</span>
                  <strong>
                    {vouchers.filter((v) => v.status === "unused").length}
                  </strong>
                  <small>belum dipakai</small>
                </div>
                <div className="vch-stat is-assigned">
                  <span>Ter-assign</span>
                  <strong>{vouchers.filter((v) => v.assigned).length}</strong>
                  <small>ke murid</small>
                </div>
                <div className="vch-stat is-used">
                  <span>Terpakai</span>
                  <strong>
                    {vouchers.filter((v) => v.status === "used").length}
                  </strong>
                  <small>selesai</small>
                </div>
              </div>
            </header>

            <div className="vch-layout">
              <form
                className="c4-panel vch-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    const codes = vForm.codes
                      .split(/\n+/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const r = await api("/admin/vouchers", {
                      method: "POST",
                      body: {
                        codes,
                        type: vForm.type,
                        expiresAt: vForm.expiresAt || undefined,
                      },
                    });
                    setVForm({ ...vForm, codes: "" });
                    setMsg(`${r.created} voucher dibuat.`);
                  });
                }}
              >
                <header className="c4-panel-head">
                  <div>
                    <span className="c4-panel-title">Unggah voucher</span>
                    <span className="c4-panel-sub">
                      Tambahkan kode voucher baru
                    </span>
                  </div>
                  <span className="vch-form-icon" aria-hidden="true">
                    <Icon name="plus" size={16} />
                  </span>
                </header>
                <div className="vch-form-body">
                  <label className="vch-field">
                    <span>Tipe voucher</span>
                    <select
                      value={vForm.type}
                      onChange={(e) =>
                        setVForm({ ...vForm, type: e.target.value })
                      }
                    >
                      <option value="mockup">Mockup</option>
                      <option value="official">Official</option>
                    </select>
                  </label>
                  <label className="vch-field">
                    <span>Kode voucher (satu per baris)</span>
                    <textarea
                      rows={6}
                      value={vForm.codes}
                      onChange={(e) =>
                        setVForm({ ...vForm, codes: e.target.value })
                      }
                      placeholder={"OSEE-MOCKUP-001\nOSEE-MOCKUP-002"}
                      spellCheck={false}
                      required
                    />
                  </label>
                  <span className="vch-hint">
                    {vForm.codes.trim()
                      ? `${vForm.codes.trim().split(/\n+/).filter(Boolean).length} kode siap diunggah`
                      : "Masukkan minimal satu kode voucher."}
                  </span>
                  <label className="vch-field">
                    <span>Kadaluarsa (opsional)</span>
                    <input
                      type="date"
                      value={vForm.expiresAt}
                      onChange={(e) =>
                        setVForm({ ...vForm, expiresAt: e.target.value })
                      }
                    />
                  </label>
                  <span className="vch-hint">
                    Kosongkan jika voucher tidak memiliki batas waktu.
                  </span>
                </div>
                <div className="vch-actions-row">
                  <button className="btn primary small vch-submit">
                    <Icon name="plus" size={14} /> Unggah voucher
                  </button>
                </div>
              </form>

              <section className="c4-panel vch-list-panel">
                <header className="vch-list-head">
                  <div>
                    <span className="c4-panel-title">Daftar voucher</span>
                    <span className="c4-panel-sub">
                      {voucherFiltered.length} dari {vouchers.length} voucher
                    </span>
                  </div>
                  <div className="vch-search">
                    <Icon name="search" size={16} />
                    <input
                      type="search"
                      placeholder="Cari kode voucher…"
                      value={voucherQuery}
                      onChange={(e) => setVoucherQuery(e.target.value)}
                      aria-label="Cari voucher"
                    />
                    {voucherQuery && (
                      <button
                        type="button"
                        aria-label="Hapus pencarian"
                        onClick={() => setVoucherQuery("")}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                </header>

                <div
                  className="vch-filters"
                  role="tablist"
                  aria-label="Filter status voucher"
                >
                  {[
                    ["all", "Semua", voucherStatusCounts.all],
                    ["available", "Tersedia", voucherStatusCounts.available],
                    ["assigned", "Ter-assign", voucherStatusCounts.assigned],
                    ["used", "Terpakai", voucherStatusCounts.used],
                    ["expired", "Kadaluarsa", voucherStatusCounts.expired],
                  ].map(([id, label, count]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={voucherFilter === id}
                      className={voucherFilter === id ? "active" : ""}
                      onClick={() => setVoucherFilter(id)}
                    >
                      {label}
                      <span>{count}</span>
                    </button>
                  ))}
                </div>

                {vouchers.length === 0 ? (
                  <div className="vch-empty">
                    <span className="c4-empty-icon">
                      <Icon name="trophy" size={22} />
                    </span>
                    <strong>Belum ada voucher</strong>
                    <p>Unggah kode voucher dari osee.co.id lewat form.</p>
                  </div>
                ) : voucherFiltered.length === 0 ? (
                  <div className="vch-empty">
                    <span className="c4-empty-icon">
                      <Icon name="search" size={22} />
                    </span>
                    <strong>Tidak ada voucher ditemukan</strong>
                    <p>
                      Coba ubah filter status atau kata kunci pencarian.
                    </p>
                    <button
                      type="button"
                      className="btn secondary small"
                      onClick={() => {
                        setVoucherFilter("all");
                        setVoucherQuery("");
                      }}
                    >
                      Reset filter
                    </button>
                  </div>
                ) : (
                  <div className="vch-list">
                    {voucherFiltered.map((v) => {
                      const effectiveLabel =
                        v.effective === "used"
                          ? "Terpakai"
                          : v.effective === "expired"
                            ? "Kadaluarsa"
                            : "Aktif";
                      return (
                        <article
                          key={v.id}
                          className={`vch-card is-${v.effective || "active"}`}
                        >
                          <div className="vch-card-main">
                            <div className="vch-code-row">
                              <code className="vch-code">{v.code}</code>
                              <span className={`vch-type ${v.type}`}>
                                {v.type === "official"
                                  ? "Official"
                                  : "Mockup"}
                              </span>
                            </div>
                            <div className="vch-meta">
                              <span
                                className={`vch-status ${v.effective || "active"}`}
                              >
                                {effectiveLabel}
                              </span>
                              {v.assigned && (
                                <span className="vch-chip">
                                  <Icon name="user" size={11} /> Ter-assign
                                </span>
                              )}
                              {v.expiresAt && (
                                <span className="vch-chip is-muted">
                                  <Icon name="guide" size={11} /> s.d.{" "}
                                  {formatDate(v.expiresAt)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="vch-card-actions">
                            {!v.assigned && v.status !== "used" && (
                              <select
                                className="vch-assign"
                                onChange={(e) =>
                                  e.target.value &&
                                  run(() =>
                                    api(`/admin/vouchers/${v.id}/assign`, {
                                      method: "POST",
                                      body: {
                                        enrollmentId: e.target.value,
                                      },
                                    }),
                                  )
                                }
                                aria-label="Assign voucher"
                              >
                                <option value="">Assign ke…</option>
                                {enrollments.map((en) => (
                                  <option key={en.id} value={en.id}>
                                    {en.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            {v.status !== "used" && (
                              <button
                                type="button"
                                className="btn secondary small vch-use-btn"
                                onClick={() =>
                                  run(() =>
                                    api(`/admin/vouchers/${v.id}`, {
                                      method: "PATCH",
                                      body: { status: "used" },
                                    }),
                                  )
                                }
                              >
                                Tandai dipakai
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </section>
        )}

        {tab === "orders" && (
          <section className="pmt-shell">
            <header className="pmt-hero">
              <div className="c4-hero-copy">
                <span className="c4-eyebrow">
                  <Icon name="trophy" size={13} /> PEMBAYARAN
                </span>
                <h2>Kelola pesanan &amp; pembayaran</h2>
                <p>
                  Pantau pesanan pendaftaran murid, konfirmasi pembayaran
                  manual, dan lihat riwayat transaksi dalam satu tampilan.
                </p>
              </div>
              <div className="pmt-stats" aria-label="Ringkasan pembayaran">
                <div className="pmt-stat">
                  <span>Total pesanan</span>
                  <strong>{orders.length}</strong>
                  <small>transaksi</small>
                </div>
                <div className="pmt-stat is-pending">
                  <span>Pending</span>
                  <strong>{orderStatusCounts.pending}</strong>
                  <small>menunggu konfirmasi</small>
                </div>
                <div className="pmt-stat is-paid">
                  <span>Lunas</span>
                  <strong>{orderStatusCounts.paid}</strong>
                  <small>terbayar</small>
                </div>
                <div className="pmt-stat is-failed">
                  <span>Gagal/Refund</span>
                  <strong>
                    {orderStatusCounts.failed + orderStatusCounts.refunded}
                  </strong>
                  <small>perlu perhatian</small>
                </div>
              </div>
            </header>

            <section className="c4-panel pmt-panel">
              <header className="pmt-list-head">
                <div>
                  <span className="c4-panel-title">Daftar pesanan</span>
                  <span className="c4-panel-sub">
                    {orderFiltered.length} dari {orders.length} pesanan
                  </span>
                </div>
                <div className="pmt-search">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    placeholder="Cari nama, email, atau ID pesanan…"
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    aria-label="Cari pesanan"
                  />
                  {orderQuery && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian"
                      onClick={() => setOrderQuery("")}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>
              </header>

              <div
                className="pmt-filters"
                role="tablist"
                aria-label="Filter status pembayaran"
              >
                {[
                  ["all", "Semua", orderStatusCounts.all],
                  ["pending", "Pending", orderStatusCounts.pending],
                  ["paid", "Lunas", orderStatusCounts.paid],
                  ["failed", "Gagal", orderStatusCounts.failed],
                  ["refunded", "Refund", orderStatusCounts.refunded],
                ].map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={orderFilter === id}
                    className={orderFilter === id ? "active" : ""}
                    onClick={() => setOrderFilter(id)}
                  >
                    {label}
                    <span>{count}</span>
                  </button>
                ))}
              </div>

              {orders.length === 0 ? (
                <div className="pmt-empty">
                  <span className="c4-empty-icon">
                    <Icon name="trophy" size={22} />
                  </span>
                  <strong>Belum ada pesanan</strong>
                  <p>Order muncul setelah murid mendaftar.</p>
                </div>
              ) : orderFiltered.length === 0 ? (
                <div className="pmt-empty">
                  <span className="c4-empty-icon">
                    <Icon name="search" size={22} />
                  </span>
                  <strong>Tidak ada pesanan ditemukan</strong>
                  <p>Coba ubah filter status atau kata kunci pencarian.</p>
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => {
                      setOrderFilter("all");
                      setOrderQuery("");
                    }}
                  >
                    Reset filter
                  </button>
                </div>
              ) : (
                <div className="pmt-list">
                  {orderFiltered.map((o) => (
                    <article
                      key={o.id}
                      className={`pmt-card is-${o.status}`}
                    >
                      <span className="pmt-avatar">
                        <CharacterAvatar
                          avatarId={avatarFor(o.user_id)}
                          size={40}
                          label={
                            o.name ? `Avatar ${o.name}` : undefined
                          }
                        />
                      </span>
                      <div className="pmt-main">
                        <div className="pmt-top">
                          <strong>{o.name}</strong>
                          <span className={`pmt-status ${o.status}`}>
                            {{
                              pending: "Menunggu",
                              paid: "Lunas",
                              failed: "Gagal",
                              refunded: "Refund",
                            }[o.status] ?? o.status}
                          </span>
                        </div>
                        <span className="pmt-email">{o.email}</span>
                        <div className="pmt-meta">
                          <span className="pmt-chip">
                            <Icon name="guide" size={11} />{" "}
                            {formatDateTime(o.created_at)}
                          </span>
                          <span className="pmt-chip is-amount">
                            {formatRupiah(o.amount)}
                          </span>
                          {o.paid_at && (
                            <span className="pmt-chip is-paid">
                              <Icon name="check" size={11} /> Lunas{" "}
                              {formatDateTime(o.paid_at)}
                            </span>
                          )}
                          {o.provider_ref && (
                            <span className="pmt-chip is-muted">
                              Ref {o.provider_ref}
                            </span>
                          )}
                          <span className="pmt-chip is-muted">
                            #{String(o.id).slice(0, 8)}
                          </span>
                        </div>
                      </div>
                      {o.status === "pending" && (
                        <div className="pmt-actions">
                          <button
                            type="button"
                            className="btn primary small pmt-confirm"
                            onClick={() =>
                              run(() =>
                                api(`/admin/orders/${o.id}/confirm`, {
                                  method: "POST",
                                  body: {},
                                }),
                              )
                            }
                          >
                            <Icon name="check" size={13} /> Konfirmasi lunas
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <div className="pmt-note">
                <Icon name="guide" size={14} />
                <span>
                  Konfirmasi manual dipakai sampai webhook lynk.id
                  dikonfigurasi (env <code>PAYMENT_WEBHOOK_SECRET</code>).
                </span>
              </div>
            </section>
          </section>
        )}

        {tab === "bank" && (
          <section className="ab-shell">
            <header className="ab-hero">
              <div className="c4-hero-copy">
                <span className="c4-eyebrow">
                  <Icon name="book" size={13} /> BANK SOAL
                </span>
                <h2>Kelola bank soal terpusat</h2>
                <p>
                  Impor soal baru dalam format JSON, pantau rotasi mingguan
                  tiap mapel, dan kelola seluruh soal dari satu tempat.
                </p>
              </div>
              <div className="ab-stats" aria-label="Ringkasan bank soal">
                {SUBJECTS.map((subject) => (
                  <div
                    key={subject}
                    className={`ab-stat is-${subject}`}
                  >
                    <span>{SUBJECT_LABELS[subject]}</span>
                    <strong>
                      {bankRotation?.counts?.[subject] ?? 0}
                    </strong>
                    <small>soal</small>
                  </div>
                ))}
              </div>
            </header>

            <div className="ab-top">
              <form
                className="c4-panel ab-import"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    let parsed;
                    try {
                      parsed = JSON.parse(bankForm.json);
                    } catch {
                      throw new Error(
                        "JSON tidak valid. Pastikan formatnya array item soal.",
                      );
                    }
                    if (!Array.isArray(parsed))
                      throw new Error(
                        "Format harus berupa array item soal (contoh: [{...}]).",
                      );
                    const items = parsed.map((it) => ({
                      subject: it.subject,
                      payload: {
                        kind: "choice",
                        prompt: it.prompt,
                        options: it.options,
                        accepted: it.accepted,
                        explanation: it.explanation,
                      },
                    }));
                    const r = await api("/admin/bank/import", {
                      method: "POST",
                      body: { items },
                    });
                    setBankForm({ json: "" });
                    setMsg(`${r.created} soal berhasil diimpor.`);
                    setBankPage(1);
                    await loadBankQuestions(1);
                  });
                }}
              >
                <header className="c4-panel-head">
                  <div>
                    <span className="c4-panel-title">Impor soal bank</span>
                    <span className="c4-panel-sub">
                      Tempel array JSON item soal
                    </span>
                  </div>
                  <span className="ab-form-icon" aria-hidden="true">
                    <Icon name="plus" size={16} />
                  </span>
                </header>
                <label className="ab-field">
                  <span>Item soal (JSON array)</span>
                  <textarea
                    rows={8}
                    value={bankForm.json}
                    onChange={(e) =>
                      setBankForm({ json: e.target.value })
                    }
                    placeholder={`[\n  {\n    "subject": "reading",\n    "prompt": "...",\n    "options": ["A", "B", "C", "D"],\n    "accepted": ["A"],\n    "explanation": "..."\n  }\n]`}
                    spellCheck={false}
                    required
                  />
                </label>
                <span className="ab-hint">
                  Format: array berisi objek dengan <code>subject</code>,{" "}
                  <code>prompt</code>, <code>options</code>,{" "}
                  <code>accepted</code>, dan <code>explanation</code>.
                </span>
                <div className="ab-form-actions">
                  <button className="btn primary small ab-submit">
                    <Icon name="check" size={14} /> Impor soal
                  </button>
                </div>
              </form>

              <section className="c4-panel ab-rotation">
                <header className="c4-panel-head">
                  <div>
                    <span className="c4-panel-title">Rotasi bank</span>
                    <span className="c4-panel-sub">
                      {bankRotation
                        ? `Minggu rotasi ${bankRotation.rotationWeek}`
                        : "Belum tersedia"}
                    </span>
                  </div>
                  {bankRotation && (
                    <span className="ab-count-chip">
                      {SUBJECTS.reduce(
                        (sum, s) =>
                          sum + (bankRotation.counts?.[s] ?? 0),
                        0,
                      )}{" "}
                      soal
                    </span>
                  )}
                </header>
                {bankRotation ? (
                  <div className="ab-rot-grid">
                    {SUBJECTS.map((subject) => (
                      <div
                        key={subject}
                        className={`ab-rot-item is-${subject}`}
                      >
                        <span className="ab-rot-label">
                          {SUBJECT_LABELS[subject]}
                        </span>
                        <strong>
                          {bankRotation.counts?.[subject] ?? 0}
                        </strong>
                        <small>
                          {bankRotation.windows?.[subject]?.length ?? 0} id
                          jendela
                        </small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ab-empty">
                    <span className="c4-empty-icon">
                      <Icon name="refresh" size={22} />
                    </span>
                    <strong>Rotasi belum tersedia</strong>
                    <p>Impor soal untuk memulai rotasi bank.</p>
                  </div>
                )}
              </section>
            </div>

            <section className="c4-panel ab-list-panel">
              <header className="ab-list-head">
                <div>
                  <span className="c4-panel-title">Daftar soal</span>
                  <span className="c4-panel-sub">
                    {bankTotal} soal
                    {bankPages > 1
                      ? ` · halaman ${bankPage}/${bankPages}`
                      : ""}
                  </span>
                </div>
                <div className="ab-search">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    value={bankQuery}
                    onChange={(e) => {
                      setBankQuery(e.target.value);
                      setBankPage(1);
                    }}
                    placeholder="Cari pertanyaan atau topik…"
                    aria-label="Cari soal"
                  />
                  {bankQuery && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian"
                      onClick={() => {
                        setBankQuery("");
                        setBankPage(1);
                      }}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>
              </header>

              <div
                className="ab-filters"
                role="tablist"
                aria-label="Filter mapel"
              >
                {["all", ...SUBJECTS].map((s) => (
                  <button
                    key={s}
                    role="tab"
                    aria-selected={bankSubject === s}
                    className={bankSubject === s ? "active" : ""}
                    onClick={() => {
                      setBankSubject(s);
                      setBankPage(1);
                    }}
                  >
                    {s === "all" ? "Semua" : SUBJECT_LABELS[s]}
                    <span>
                      {s === "all"
                        ? SUBJECTS.reduce(
                            (a, x) =>
                              a + (bankRotation?.counts?.[x] ?? 0),
                            0,
                          )
                        : (bankRotation?.counts?.[s] ?? 0)}
                    </span>
                  </button>
                ))}
              </div>

              {bankLoading ? (
                <div className="ab-grid" aria-hidden="true">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="ab-card ab-skeleton">
                      <span className="ab-skel-chip" />
                      <span className="ab-skel-line" />
                      <span className="ab-skel-line is-short" />
                      <span className="ab-skel-line is-medium" />
                    </div>
                  ))}
                </div>
              ) : bankQuestions.length === 0 ? (
                <div className="ab-empty">
                  <span className="c4-empty-icon">
                    <Icon name="search" size={22} />
                  </span>
                  <strong>Tidak ada soal</strong>
                  <p>
                    {bankQuery
                      ? `Tidak ada hasil untuk “${bankQuery}”.`
                      : "Impor soal dulu lewat form di atas."}
                  </p>
                </div>
              ) : (
                <div className="ab-grid">
                  {bankQuestions.map((q, index) => {
                    const options = Array.isArray(q.payload?.options)
                      ? q.payload.options
                      : [];
                    const accepted = Array.isArray(q.payload?.accepted)
                      ? q.payload.accepted
                      : q.payload?.accepted
                        ? [q.payload.accepted]
                        : [];
                    const explanation =
                      typeof q.payload?.explanation === "string"
                        ? q.payload.explanation
                        : "";
                    const number =
                      (bankPage - 1) * bankPageSize + index + 1;
                    return (
                      <article className="ab-card" key={q.id}>
                        <header className="ab-card-head">
                          <span className="ab-num">
                            Q{String(number).padStart(2, "0")}
                          </span>
                          <span className={`ab-subject ${q.subject}`}>
                            {SUBJECT_LABELS[q.subject] || q.subject}
                          </span>
                          <button
                            type="button"
                            className="ab-del"
                            aria-label="Hapus soal"
                            title="Hapus soal"
                            onClick={() => removeQuestion(q.id)}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </header>
                        <p className="ab-prompt">
                          {q.payload?.prompt || "(tanpa pertanyaan)"}
                        </p>
                        {options.length > 0 && (
                          <ol className="ab-options">
                            {options.map((option, optionIndex) => {
                              const correct = accepted.includes(option);
                              return (
                                <li
                                  key={optionIndex}
                                  className={
                                    correct ? "is-correct" : ""
                                  }
                                >
                                  <span className="ab-letter">
                                    {"ABCDEFGH"[optionIndex] ??
                                      optionIndex + 1}
                                  </span>
                                  <span>{option}</span>
                                </li>
                              );
                            })}
                          </ol>
                        )}
                        {explanation && (
                          <details className="ab-explain">
                            <summary>Lihat pembahasan</summary>
                            <p>{explanation}</p>
                          </details>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {bankPages > 1 && (
                <nav className="bs-pager" aria-label="Paginasi soal">
                  <div className="bs-pager-info">
                    <span>
                      Halaman <strong>{bankPage}</strong> dari{" "}
                      <strong>{bankPages}</strong>
                    </span>
                    <span className="bs-pager-range">
                      Total {bankTotal} soal
                    </span>
                  </div>
                  <div className="bs-pager-controls">
                    <button
                      type="button"
                      className="bs-page-btn"
                      disabled={bankPage <= 1}
                      aria-label="Halaman sebelumnya"
                      onClick={() =>
                        setBankPage((p) => Math.max(1, p - 1))
                      }
                    >
                      <Icon name="back" size={14} />
                      <span>Sebelumnya</span>
                    </button>
                    <div className="bs-page-numbers">
                      {buildPageItems(bankPage, bankPages).map((item) =>
                        typeof item === "number" ? (
                          <button
                            key={item}
                            type="button"
                            className={`bs-page-number${
                              item === bankPage ? " is-active" : ""
                            }`}
                            aria-label={`Halaman ${item}`}
                            aria-current={
                              item === bankPage ? "page" : undefined
                            }
                            onClick={() => setBankPage(item)}
                          >
                            {item}
                          </button>
                        ) : (
                          <span
                            key={item}
                            className="bs-page-ellipsis"
                            aria-hidden="true"
                          >
                            …
                          </span>
                        ),
                      )}
                    </div>
                    <button
                      type="button"
                      className="bs-page-btn"
                      disabled={bankPage >= bankPages}
                      aria-label="Halaman berikutnya"
                      onClick={() =>
                        setBankPage((p) => Math.min(bankPages, p + 1))
                      }
                    >
                      <span>Berikutnya</span>
                      <Icon name="arrow" size={14} />
                    </button>
                  </div>
                </nav>
              )}
            </section>
          </section>
        )}
        {tab === "feedback" && <AdminFeedbackPanel users={murid} />}
        {tab === "support" && (
          <SupportInbox role="admin" onRead={setSupportUnread} />
        )}
      </main>
    </div>
  );
}

function AdminFeedbackPanel({ users }) {
  const [userId, setUserId] = useState("");
  const [form, setForm] = useState({
    motivation: "",
    appreciation: "",
    note: "",
    evaluation: "",
    recommendation: "",
  });
  const [allFeedback, setAllFeedback] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAllFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    try {
      const r = await api("/feedback");
      setAllFeedback(r.feedback ?? []);
    } catch {
      setAllFeedback([]);
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllFeedback();
  }, [loadAllFeedback]);

  const loadFeedback = useCallback(async (targetId) => {
    if (!targetId) return;
    setError(null);
    setMsg(null);
    try {
      const r = await api(`/feedback?userId=${encodeURIComponent(targetId)}`);
      const fb = r.feedback?.[0];
      setForm({
        motivation: fb?.motivation ?? "",
        appreciation: fb?.appreciation ?? "",
        note: fb?.note ?? "",
        evaluation: fb?.evaluation ?? "",
        recommendation: fb?.recommendation ?? "",
      });
    } catch (e) {
      setError(e);
    }
  }, []);

  const save = async () => {
    if (!userId) return;
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      await api(`/feedback/${userId}`, { method: "PUT", body: form });
      setMsg("Feedback tersimpan dan siap tampil di dashboard murid.");
      await loadAllFeedback();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const selectedUser = users.find((u) => u.id === userId);
  const feedbackByUser = Object.fromEntries(
    allFeedback.map((item) => [item.userId, item]),
  );
  const filledCount = users.filter((u) => feedbackByUser[u.id]).length;
  const selectedFeedback = userId ? feedbackByUser[userId] : null;
  const fields = [
    ["motivation", "Motivasi belajar", "Tulis motivasi untuk murid…"],
    ["appreciation", "Apresiasi", "Apresiasi usaha dan progres murid…"],
    ["note", "Catatan guru", "Catatan penting untuk murid…"],
    ["evaluation", "Evaluasi kekurangan", "Area yang masih perlu diperkuat…"],
    [
      "recommendation",
      "Rekomendasi peningkatan",
      "Langkah konkret yang bisa dilakukan murid…",
    ],
  ];

  const pickUser = (id) => {
    setUserId(id);
    loadFeedback(id);
  };

  return (
    <section className="afb-shell">
      <header className="afb-hero">
        <div className="c4-hero-copy">
          <span className="c4-eyebrow">
            <Icon name="heart" size={13} /> TURTLE MOTIVATION &amp; FEEDBACK
          </span>
          <h2>Feedback &amp; motivasi murid</h2>
          <p>
            Berikan motivasi, apresiasi, catatan, evaluasi, dan rekomendasi
            belajar untuk setiap murid. Pesan langsung tampil di dashboard
            mereka.
          </p>
        </div>
        <div className="afb-stats" aria-label="Ringkasan feedback">
          <div className="afb-stat">
            <span>Total murid</span>
            <strong>{users.length}</strong>
            <small>akun murid</small>
          </div>
          <div className="afb-stat is-filled">
            <span>Sudah diisi</span>
            <strong>{filledCount}</strong>
            <small>feedback aktif</small>
          </div>
          <div className="afb-stat is-empty">
            <span>Belum diisi</span>
            <strong>{Math.max(0, users.length - filledCount)}</strong>
            <small>menunggu</small>
          </div>
        </div>
      </header>

      <div className="afb-layout">
        <section className="c4-panel afb-form-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Tulis feedback</span>
              <span className="c4-panel-sub">
                {selectedUser
                  ? `Untuk ${selectedUser.name}`
                  : "Pilih murid terlebih dahulu"}
              </span>
            </div>
            {selectedFeedback?.updatedAt && (
              <span className="afb-updated-pill">
                <Icon name="check" size={12} /> Diperbarui{" "}
                {formatDateTime(selectedFeedback.updatedAt)}
              </span>
            )}
          </header>

          {msg && (
            <div className="c4-notice is-ok" role="status">
              <Icon name="check" size={15} /> {msg}
            </div>
          )}
          {error && (
            <div className="c4-notice is-error" role="alert">
              <Icon name="close" size={15} /> {error.message}
            </div>
          )}

          <div className="afb-picker">
            <label htmlFor="afb-user-select">Murid</label>
            <select
              id="afb-user-select"
              value={userId}
              onChange={(e) => pickUser(e.target.value)}
            >
              <option value="">Pilih murid…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.email}
                </option>
              ))}
            </select>
          </div>

          {selectedUser ? (
            <div className="afb-student-card">
              <span className="afb-student-avatar">
                <CharacterAvatar
                  avatarId={selectedUser.avatarId || DEFAULT_AVATAR_ID}
                  size={40}
                  label={`Avatar ${selectedUser.name}`}
                />
              </span>
              <div className="afb-student-main">
                <strong>{selectedUser.name}</strong>
                <span>{selectedUser.email}</span>
              </div>
              {selectedFeedback ? (
                <span className="afb-status is-filled">
                  <Icon name="check" size={11} /> Sudah diisi
                </span>
              ) : (
                <span className="afb-status">
                  <Icon name="heart" size={11} /> Belum diisi
                </span>
              )}
            </div>
          ) : (
            <div className="afb-helper">
              <span className="c4-empty-icon">
                <Icon name="user" size={20} />
              </span>
              <p>
                Pilih murid dari dropdown atau klik daftar murid di samping
                untuk mulai menulis feedback.
              </p>
            </div>
          )}

          <div className="afb-fields">
            {fields.map(([key, label, placeholder]) => (
              <label key={key} className="afb-field">
                <span>{label}</span>
                <textarea
                  rows={2}
                  value={form[key]}
                  placeholder={placeholder}
                  onChange={(e) =>
                    setForm({ ...form, [key]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>

          <div className="afb-actions">
            <button
              type="button"
              className="btn primary small afb-save"
              disabled={!userId || busy}
              onClick={save}
            >
              {busy ? (
                <>
                  <Spinner size={14} /> Menyimpan…
                </>
              ) : (
                <>
                  <Icon name="check" size={14} /> Simpan feedback
                </>
              )}
            </button>
            <span className="afb-hint">
              {userId
                ? "Feedback langsung tersimpan untuk murid ini."
                : "Pilih murid untuk mengaktifkan tombol simpan."}
            </span>
          </div>
        </section>

        <section className="c4-panel afb-list-panel">
          <header className="c4-panel-head">
            <div>
              <span className="c4-panel-title">Status feedback murid</span>
              <span className="c4-panel-sub">
                {filledCount} dari {users.length} murid sudah mendapat feedback
              </span>
            </div>
          </header>

          {users.length === 0 ? (
            <div className="afb-empty">
              <span className="c4-empty-icon">
                <Icon name="user" size={22} />
              </span>
              <strong>Belum ada murid</strong>
              <p>Buat akun murid terlebih dahulu di tab Pengguna.</p>
            </div>
          ) : (
            <div className="afb-list">
              {users.map((u) => {
                const fb = feedbackByUser[u.id];
                const active = userId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    className={`afb-user${active ? " is-active" : ""}`}
                    onClick={() => pickUser(u.id)}
                  >
                    <span className="afb-user-avatar">
                      <CharacterAvatar
                        avatarId={u.avatarId || DEFAULT_AVATAR_ID}
                        size={38}
                        label={`Avatar ${u.name}`}
                      />
                    </span>
                    <span className="afb-user-main">
                      <strong>{u.name}</strong>
                      <span>{u.email}</span>
                      {fb?.updatedAt && (
                        <small>
                          Diperbarui {formatDateTime(fb.updatedAt)}
                        </small>
                      )}
                    </span>
                    <span
                      className={`afb-user-status${fb ? " is-filled" : ""}`}
                    >
                      {fb ? "Terisi" : "Kosong"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}


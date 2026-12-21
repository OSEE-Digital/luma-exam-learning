import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import { formatCycleRange, formatDate } from "../format";
import EmptyState from "../components/EmptyState";
import SupportInbox, { useSupportUnread } from "../components/SupportInbox";
import { CharacterAvatar, DEFAULT_AVATAR_ID } from "../components/Avatar";
import AvatarPicker from "../components/AvatarPicker";
import "../program.css";
import "../admin-bank.css";
import "../admin.css";

const ROLES = ["murid", "guru", "admin"];
const SUBJECTS = ["listening", "structure", "written", "reading"];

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
  const [cForm, setCForm] = useState({ day1Date: "" });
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
            {["users", "cycles", "vouchers", "orders", "bank", "support"].map(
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
          <>
            <div className="adm-stats">
              <div className="adm-stat total">
                <b>{users.length}</b>
                <span>Total pengguna</span>
              </div>
              <div className="adm-stat murid">
                <b>{murid.length}</b>
                <span>Murid</span>
              </div>
              <div className="adm-stat guru">
                <b>{guru.length}</b>
                <span>Guru</span>
              </div>
              <div className="adm-stat admin">
                <b>{adminCount}</b>
                <span>Admin</span>
              </div>
            </div>

            <div className="studio-grid">
              <form
                className="studio-card adm-create"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api("/admin/users", { method: "POST", body: uForm });
                    setUForm({
                      name: "",
                      email: "",
                      password: "",
                      role: "guru",
                      avatarId: DEFAULT_AVATAR_ID,
                    });
                    setMsg("Pengguna dibuat.");
                  });
                }}
              >
                <header className="adm-form-head">
                  <span className="adm-form-icon" aria-hidden="true">
                    <Icon name="user" size={18} />
                  </span>
                  <div>
                    <h2>Buat pengguna</h2>
                    <p>Tambahkan akun guru, murid, atau admin baru.</p>
                  </div>
                </header>
                <div className="adm-form-row">
                  <label>
                    Nama
                    <input
                      value={uForm.name}
                      onChange={(e) =>
                        setUForm({ ...uForm, name: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Email
                    <input
                      type="email"
                      value={uForm.email}
                      onChange={(e) =>
                        setUForm({ ...uForm, email: e.target.value })
                      }
                      required
                    />
                  </label>
                </div>
                <div className="adm-form-row">
                  <label>
                    Kata sandi
                    <input
                      type="password"
                      value={uForm.password}
                      onChange={(e) =>
                        setUForm({ ...uForm, password: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Peran
                    <select
                      value={uForm.role}
                      onChange={(e) =>
                        setUForm({ ...uForm, role: e.target.value })
                      }
                    >
                      {ROLES.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <AvatarPicker
                  compact
                  value={uForm.avatarId}
                  onChange={(avatarId) => setUForm({ ...uForm, avatarId })}
                  title="Pilih Karaktermu"
                  subtitle="Karakter yang tampil untuk guru atau murid."
                />
                <button className="btn primary small">Buat pengguna</button>
              </form>

              <div className="studio-card">
                <div className="adm-list-head">
                  <h2>Daftar pengguna</h2>
                  <div className="adm-search-wrap">
                    <svg
                      className="adm-search-icon"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      aria-hidden="true"
                    >
                      <circle
                        cx="11"
                        cy="11"
                        r="7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <line
                        x1="16.5"
                        y1="16.5"
                        x2="21"
                        y2="21"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <input
                      className="adm-search"
                      type="search"
                      placeholder="Cari nama atau email…"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      aria-label="Cari pengguna"
                    />
                  </div>
                </div>
                <div
                  className="adm-filters"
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
                <div className="adm-users">
                  {userFiltered.length === 0 ? (
                    <EmptyState
                      compact
                      title="Tidak ada pengguna"
                      hint="Coba ubah filter peran atau kata kunci pencarian."
                    />
                  ) : (
                    userFiltered.map((u) => (
                      <div className="adm-user" key={u.id}>
                        <CharacterAvatar
                          avatarId={u.avatarId || DEFAULT_AVATAR_ID}
                          size={40}
                          label={u.name ? `Avatar ${u.name}` : undefined}
                        />
                        <div className="adm-user-main">
                          <div className="adm-user-name">{u.name}</div>
                          <div className="adm-user-email">{u.email}</div>
                        </div>
                        <select
                          className="adm-role-select"
                          value={u.role}
                          aria-label={`Peran ${u.name}`}
                          onChange={(e) =>
                            run(() =>
                              api(`/admin/users/${u.id}`, {
                                method: "PATCH",
                                body: { role: e.target.value },
                              }),
                            )
                          }
                        >
                          {ROLES.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "cycles" && (
          <>
            <div className="adm-stats">
              <div className="adm-stat total">
                <b>{cycles.length}</b>
                <span>Total cycle</span>
              </div>
              <div className="adm-stat guru">
                <b>{enrollments.length}</b>
                <span>Enrollment aktif</span>
              </div>
              <div className="adm-stat murid">
                <b>{murid.length}</b>
                <span>Murid</span>
              </div>
              <div className="adm-stat admin">
                <b>{guru.length}</b>
                <span>Guru</span>
              </div>
            </div>

            <div className="studio-grid">
              <Section
                title="Buat cycle"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api("/admin/cycles", {
                      method: "POST",
                      body: { day1Date: cForm.day1Date || undefined },
                    });
                    setMsg("Cycle dibuat/dipastikan.");
                  });
                }}
              >
                <label>
                  Day 1 (harus Senin)
                  <input
                    type="date"
                    value={cForm.day1Date}
                    onChange={(e) => setCForm({ day1Date: e.target.value })}
                  />
                </label>
                <p className="muted-note">
                  Kosongkan untuk otomatis Senin depan. Cycle berjalan 7 hari
                  dari Day 1.
                </p>
                <button className="btn primary small">Buat cycle</button>
              </Section>

              <Section
                title="Daftarkan murid ke cycle"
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
                <label>
                  Murid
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
                <div className="adm-form-row">
                  <label>
                    Guru
                    <select
                      value={eForm.teacherId}
                      onChange={(e) =>
                        setEForm({ ...eForm, teacherId: e.target.value })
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
                  <label>
                    Cycle
                    <select
                      value={eForm.cycleId}
                      onChange={(e) =>
                        setEForm({ ...eForm, cycleId: e.target.value })
                      }
                    >
                      <option value="">Senin depan</option>
                      {cycles.map((c) => (
                        <option key={c.id} value={c.id}>
                          Cycle {formatCycleRange(c.day1_date)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button className="btn primary small">Daftarkan</button>
              </Section>

              <div className="studio-card">
                <h2>Daftar cycle</h2>
                {cycles.length === 0 ? (
                  <EmptyState
                    compact
                    title="Belum ada cycle"
                    hint="Buat cycle pertama lewat form."
                  />
                ) : (
                  <div className="cyc-list">
                    {cycles.map((c) => (
                      <div key={c.id} className="cyc-item">
                        <div className="cyc-range">
                          <span className="cyc-range-date">
                            {formatCycleRange(c.day1_date)}
                          </span>
                          <span className="cyc-range-sub">
                            Day 1 · {c.status ?? "active"}
                          </span>
                        </div>
                        <span className="chip">{c.students ?? 0} murid</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="studio-card" style={{ marginTop: 16 }}>
              <h2>Enrollment aktif</h2>
              {enrollments.length === 0 ? (
                <EmptyState
                  compact
                  title="Belum ada enrollment"
                  hint="Daftarkan murid ke cycle lewat form di atas."
                />
              ) : (
                <div className="cyc-list">
                  {enrollments.map((e) => (
                    <div key={e.id} className="cyc-item">
                      <CharacterAvatar
                        avatarId={avatarFor(e.userId)}
                        size={40}
                        label={e.name ? `Avatar ${e.name}` : undefined}
                      />
                      <div className="cyc-main">
                        <span className="cyc-name">{e.name}</span>
                        <span className="cyc-sub">
                          Cycle {formatCycleRange(e.day1Date)}
                        </span>
                      </div>
                      <span className="chip muted">{e.id.slice(0, 8)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === "vouchers" && (
          <>
            <div className="adm-stats">
              <div className="adm-stat total">
                <b>{vouchers.length}</b>
                <span>Total voucher</span>
              </div>
              <div className="adm-stat murid">
                <b>{vouchers.filter((v) => v.status === "unused").length}</b>
                <span>Tersedia</span>
              </div>
              <div className="adm-stat guru">
                <b>{vouchers.filter((v) => v.assigned).length}</b>
                <span>Ter-assign</span>
              </div>
              <div className="adm-stat admin">
                <b>{vouchers.filter((v) => v.status === "used").length}</b>
                <span>Terpakai</span>
              </div>
            </div>
            <div className="studio-grid">
              <Section
                title="Unggah voucher"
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
                <label>
                  Tipe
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
                <label>
                  Kode (satu per baris)
                  <textarea
                    rows={5}
                    value={vForm.codes}
                    onChange={(e) =>
                      setVForm({ ...vForm, codes: e.target.value })
                    }
                    required
                  />
                </label>
                <label>
                  Kadaluarsa (opsional)
                  <input
                    type="date"
                    value={vForm.expiresAt}
                    onChange={(e) =>
                      setVForm({ ...vForm, expiresAt: e.target.value })
                    }
                  />
                </label>
                <button className="btn primary small">Unggah</button>
              </Section>
              <div className="studio-card">
                <h2>Daftar voucher</h2>
                {vouchers.length === 0 ? (
                  <EmptyState
                    compact
                    title="Belum ada voucher"
                    hint="Unggah kode voucher dari osee.co.id."
                  />
                ) : (
                  <div className="vc-list">
                    {vouchers.map((v) => (
                      <div key={v.id} className="vc-item">
                        <div className="vc-main">
                          <code className="vc-code">{v.code}</code>
                          <div className="vc-tags">
                            <span className={`vc-type ${v.type}`}>
                              {v.type}
                            </span>
                            <span className={`chip ${v.effective}`}>
                              {v.effective}
                            </span>
                          </div>
                        </div>
                        <div className="vc-actions">
                          {!v.assigned && (
                            <select
                              onChange={(e) =>
                                e.target.value &&
                                run(() =>
                                  api(`/admin/vouchers/${v.id}/assign`, {
                                    method: "POST",
                                    body: { enrollmentId: e.target.value },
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
                              className="btn secondary small"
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
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "orders" && (
          <div className="studio-card">
            <h2>Pesanan / pembayaran</h2>
            <div className="adm-stats" style={{ marginTop: 4 }}>
              <div className="adm-stat total">
                <b>{orders.length}</b>
                <span>Total pesanan</span>
              </div>
              <div className="adm-stat admin">
                <b>{orders.filter((o) => o.status === "pending").length}</b>
                <span>Pending</span>
              </div>
              <div className="adm-stat murid">
                <b>{orders.filter((o) => o.status === "paid").length}</b>
                <span>Lunas</span>
              </div>
              <div className="adm-stat guru">
                <b>
                  {
                    orders.filter(
                      (o) => o.status === "failed" || o.status === "refunded",
                    ).length
                  }
                </b>
                <span>Gagal/Refund</span>
              </div>
            </div>
            {orders.length === 0 ? (
              <EmptyState
                compact
                title="Belum ada pesanan"
                hint="Order muncul setelah murid mendaftar."
              />
            ) : (
              <div className="ord-list">
                {orders.map((o) => (
                  <div key={o.id} className="ord-item">
                    <CharacterAvatar
                      avatarId={avatarFor(o.user_id)}
                      size={40}
                      label={o.name ? `Avatar ${o.name}` : undefined}
                    />
                    <div className="ord-main">
                      <span className="ord-name">{o.name}</span>
                      <span className="ord-email">{o.email}</span>
                    </div>
                    <span className={`chip ${o.status}`}>
                      {{
                        pending: "Pending",
                        paid: "Lunas",
                        failed: "Gagal",
                        refunded: "Refund",
                      }[o.status] ?? o.status}
                    </span>
                    {o.status === "pending" && (
                      <button
                        className="btn primary small"
                        onClick={() =>
                          run(() =>
                            api(`/admin/orders/${o.id}/confirm`, {
                              method: "POST",
                              body: {},
                            }),
                          )
                        }
                      >
                        Konfirmasi lunas
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <p className="muted-note">
              Konfirmasi manual dipakai sampai webhook lynk.id dikonfigurasi
              (env `PAYMENT_WEBHOOK_SECRET`).
            </p>
          </div>
        )}

        {tab === "bank" && (
          <>
            <div className="studio-grid">
              <Section
                title="Impor soal bank"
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
                <label>
                  Item soal (JSON array)
                  <textarea
                    rows={8}
                    value={bankForm.json}
                    onChange={(e) => setBankForm({ json: e.target.value })}
                    placeholder={`[\n  {\n    "subject": "reading",\n    "prompt": "...",\n    "options": ["A", "B", "C", "D"],\n    "accepted": ["A"],\n    "explanation": "..."\n  }\n]`}
                    required
                  />
                </label>
                <button className="btn primary small bank-import-btn">
                  Impor
                </button>
              </Section>
              <div className="studio-card">
                <h2>Rotasi bank</h2>
                {bankRotation ? (
                  <>
                    <p className="muted-note">
                      Minggu rotasi: {bankRotation.rotationWeek}
                    </p>
                    <ul className="admin-list">
                      {SUBJECTS.map((s) => (
                        <li key={s}>
                          <span>{s}</span>
                          <span className="chip muted">
                            {bankRotation.counts?.[s] ?? 0} soal ·{" "}
                            {bankRotation.windows?.[s]?.length ?? 0} id jendela
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <EmptyState
                    compact
                    title="Rotasi belum tersedia"
                    hint="Impor soal untuk memulai rotasi bank."
                  />
                )}
              </div>
            </div>
            <section className="bank-admin">
              <header className="bank-admin-head">
                <div>
                  <span className="eyebrow">BANK SOAL</span>
                  <h2>Daftar soal</h2>
                </div>
                <span className="bank-admin-total">{bankTotal} soal</span>
              </header>

              <div className="bank-toolbar">
                <div
                  className="bank-tabs"
                  role="tablist"
                  aria-label="Filter mapel"
                >
                  {["all", ...SUBJECTS].map((s) => (
                    <button
                      key={s}
                      role="tab"
                      aria-selected={bankSubject === s}
                      className={`bank-tab${
                        bankSubject === s ? " active" : ""
                      }`}
                      onClick={() => {
                        setBankSubject(s);
                        setBankPage(1);
                      }}
                    >
                      {s === "all" ? "Semua" : s}
                      <span className="bank-tab-count">
                        {s === "all"
                          ? SUBJECTS.reduce(
                              (a, x) => a + (bankRotation?.counts?.[x] ?? 0),
                              0,
                            )
                          : (bankRotation?.counts?.[s] ?? 0)}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="bank-search-wrap">
                  <svg
                    className="bank-search-icon"
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    aria-hidden="true"
                  >
                    <circle
                      cx="11"
                      cy="11"
                      r="7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <line
                      x1="16.5"
                      y1="16.5"
                      x2="21"
                      y2="21"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    className="bank-search"
                    type="search"
                    value={bankQuery}
                    onChange={(e) => {
                      setBankQuery(e.target.value);
                      setBankPage(1);
                    }}
                    placeholder="Cari soal…"
                    aria-label="Cari soal"
                  />
                </div>
              </div>

              {bankLoading ? (
                <p className="muted-note">Memuat soal…</p>
              ) : bankQuestions.length === 0 ? (
                <EmptyState
                  compact
                  title="Tidak ada soal"
                  hint={
                    bankQuery
                      ? `Tidak ada hasil untuk “${bankQuery}”.`
                      : "Impor soal dulu lewat form di atas."
                  }
                />
              ) : (
                <div className="bank-cards">
                  {bankQuestions.map((q) => (
                    <article className="bank-q" key={q.id}>
                      <div className="bank-q-top">
                        <span className={`bank-q-subject ${q.subject}`}>
                          {q.subject}
                        </span>
                        <button
                          className="bank-q-del"
                          aria-label="Hapus soal"
                          onClick={() => removeQuestion(q.id)}
                        >
                          Hapus
                        </button>
                      </div>
                      <p className="bank-q-prompt">{q.payload?.prompt}</p>
                      <ul className="bank-q-options">
                        {(q.payload?.options ?? []).map((o, i) => (
                          <li
                            key={i}
                            className={
                              o === q.payload?.accepted?.[0] ? "correct" : ""
                            }
                          >
                            <span className="bank-opt-letter">
                              {"ABCDEF"[i]}
                            </span>
                            <span>{o}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}

              {bankPages > 1 && (
                <nav className="bank-pager" aria-label="Paginasi soal">
                  <button
                    className="btn secondary small"
                    disabled={bankPage <= 1}
                    onClick={() => setBankPage((p) => Math.max(1, p - 1))}
                  >
                    ‹ Sebelumnya
                  </button>
                  <span>
                    Halaman {bankPage} / {bankPages}
                  </span>
                  <button
                    className="btn secondary small"
                    disabled={bankPage >= bankPages}
                    onClick={() =>
                      setBankPage((p) => Math.min(bankPages, p + 1))
                    }
                  >
                    Berikutnya ›
                  </button>
                </nav>
              )}
            </section>
          </>
        )}
        {tab === "support" && (
          <SupportInbox role="admin" onRead={setSupportUnread} />
        )}
      </main>
    </div>
  );
}

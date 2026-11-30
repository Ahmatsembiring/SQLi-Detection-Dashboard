import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fmtDate } from "../../api";
import { useAuth } from "../../auth";
import { Alert, Badge, Button, Card, Empty, Input, Spinner } from "../../components/ui";
import { adminPath } from "../../config";

const RISK = {
  High: ["red", "▲ Tinggi"],
  Medium: ["orange", "◆ Sedang"],
  Low: ["yellow", "▼ Rendah"],
  None: ["slate", "– Tidak ada"],
};

export default function Users() {
  const { user: me } = useAuth();
  const [tab, setTab] = useState("users");
  const [rows, setRows] = useState(null);
  const [anon, setAnon] = useState([]);
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState(null);

  const load = () => {
    api("/api/monitor/risk")
      .then(setRows)
      .catch((e) => setNotice({ tone: "red", text: e.message }));
    api("/api/monitor/stats", { params: { hours: 720 } })
      .then((s) => setAnon(s.anonymous_offenders || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const setStatus = async (r, status) => {
    const verb = status === "suspended" ? "Blokir" : "Aktifkan kembali";
    if (!confirm(`${verb} akun ${r.name} (${r.email})?`)) return;
    setNotice(null);
    try {
      await api(`/api/admin/users/${r.user_id}/status`, { method: "PATCH", body: { status } });
      setNotice({ tone: "green", text: `Status ${r.email} diperbarui menjadi ${status} dan dicatat di Audit Trail.` });
      load();
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    }
  };

  const setRole = async (r, role) => {
    if (role === r.role) return;
    if (!confirm(`Ubah role ${r.name} (${r.email}) dari "${r.role}" menjadi "${role}"? Sesi aktif akun ini akan dicabut.`)) return;
    setNotice(null);
    try {
      await api(`/api/admin/users/${r.user_id}/role`, { method: "PATCH", body: { role } });
      setNotice({ tone: "green", text: `Role ${r.email} diubah menjadi ${role} dan dicatat di Audit Trail.` });
      load();
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    }
  };

  if (!rows) return <Spinner />;
  const needle = q.toLowerCase();
  const shown = rows.filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.email.toLowerCase().includes(needle));
  const shownAnon = anon.filter(
    (a) =>
      !needle ||
      (a.ip || "").toLowerCase().includes(needle) ||
      (a.attempted_username || "").toLowerCase().includes(needle)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">Pengguna &amp; Profil Risiko</h1>
          <p className="text-sm text-stone-500">
            Kelola role, status akun, serta pantau profil risiko dari deteksi SQLi yang bukan false positive.
          </p>
        </div>
        <div className="w-64">
          <Input placeholder={tab === "users" ? "Cari nama / email" : "Cari IP / username coba"} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "users" ? "bg-[#22140c] text-amber-50" : "border border-amber-950/15 bg-white text-stone-700 hover:bg-amber-50"
          }`}
        >
          Pengguna Terdaftar ({rows.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("anon")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "anon" ? "bg-[#22140c] text-amber-50" : "border border-amber-950/15 bg-white text-stone-700 hover:bg-amber-50"
          }`}
        >
          Pelaku Anonim / IP ({anon.length})
        </button>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {tab === "users" ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-amber-950/[0.04] text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2.5 font-medium">Pengguna</th>
                <th className="px-3 py-2.5 font-medium">Role</th>
                <th className="px-3 py-2.5 text-right font-medium">Input dipantau</th>
                <th className="px-3 py-2.5 text-right font-medium">Percobaan SQLi</th>
                <th className="px-3 py-2.5 text-right font-medium">Skor rata-rata</th>
                <th className="px-3 py-2.5 font-medium">Terakhir</th>
                <th className="px-3 py-2.5 font-medium">Risiko</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.user_id} className="border-t border-amber-950/10">
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-stone-900">{r.name}</div>
                    <div className="text-xs text-stone-500">{r.email}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    {r.user_id === me.id ? (
                      <Badge tone="yellow">Admin (Anda)</Badge>
                    ) : (
                      <select
                        aria-label={`Role untuk ${r.email}`}
                        value={r.role || "user"}
                        onChange={(e) => setRole(r, e.target.value)}
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-700"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular">{r.monitored_inputs}</td>
                  <td className="px-3 py-2.5 text-right tabular">
                    {r.attempts > 0 ? (
                      <Link className="font-semibold text-amber-800 hover:underline" to={adminPath(`logs?user=${encodeURIComponent(r.email)}`)}>
                        {r.attempts}
                      </Link>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular">{r.attempts ? r.avg_score.toFixed(2) : "–"}</td>
                  <td className="px-3 py-2.5 text-xs text-stone-600">{r.last_attempt ? fmtDate(r.last_attempt) : "–"}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={RISK[r.risk][0]}>{RISK[r.risk][1]}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={r.status === "active" ? "green" : "red"}>
                      {r.status === "active" ? "● Aktif" : "⛔ Diblokir"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.user_id !== me.id &&
                      (r.status === "active" ? (
                        <Button size="sm" variant="danger" onClick={() => setStatus(r, "suspended")}>
                          Blokir
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setStatus(r, "active")}>
                          Aktifkan
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          {shownAnon.length === 0 ? (
            <Empty>Belum ada percobaan serangan anonim dalam 30 hari terakhir.</Empty>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-amber-950/[0.04] text-xs text-stone-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Alamat IP</th>
                  <th className="px-3.5 py-2.5 font-medium">Username Dicoba (Login)</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Percobaan SQLi</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Rata-rata Prob.</th>
                  <th className="px-3.5 py-2.5 font-medium">Terakhir Terlihat</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Log</th>
                </tr>
              </thead>
              <tbody>
                {shownAnon.map((a, idx) => (
                  <tr key={`${a.ip}-${a.attempted_username || idx}`} className="border-t border-amber-950/10">
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-stone-900">{a.ip}</td>
                    <td className="max-w-xs truncate px-3.5 py-2.5 font-mono text-xs text-stone-700">
                      {a.attempted_username || <span className="text-stone-400">(pencarian / endpoint publik)</span>}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular text-red-700">{a.attempts}</td>
                    <td className="px-3.5 py-2.5 text-right tabular">{Number(a.avg_score || 0).toFixed(2)}</td>
                    <td className="px-3.5 py-2.5 text-xs text-stone-600">{a.last_seen ? fmtDate(a.last_seen) : "–"}</td>
                    <td className="px-3.5 py-2.5 text-right">
                      <Link
                        to={adminPath(`logs?ip=${encodeURIComponent(a.ip)}`)}
                        className="text-xs font-semibold text-amber-800 hover:underline"
                      >
                        Lihat log →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { api, fmtDate } from "../../api";
import { Alert, Badge, Card, Empty, Pagination, Select, Spinner } from "../../components/ui";

const ACTION_META = {
  "user.status": ["red", "Status Pengguna"],
  "user.role": ["orange", "Ubah Role"],
  "order.status": ["blue", "Status Pesanan"],
  "log.false_positive": ["yellow", "Review False Positive"],
  "lab.reset_rate_limit": ["slate", "Reset Rate Limit Lab"],
  "review.delete": ["red", "Moderasi Ulasan"],
};

export default function AuditLogs() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    api("/api/monitor/audit-logs", { params: { action: action || undefined, page, size: 25 } })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [action, page]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">Audit Trail Admin</h1>
          <p className="text-sm text-stone-500">
            Catatan permanen (OWASP A09) untuk seluruh perubahan keamanan, status pengguna, pesanan, dan tinjauan false positive.
          </p>
        </div>
        <div className="w-56">
          <Select
            label="Filter aksi"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua aksi</option>
            {Object.entries(ACTION_META).map(([k, [, label]]) => (
              <option key={k} value={k}>
                {label} ({k})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <Card className="overflow-x-auto">
        {!data ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty>Belum ada catatan audit admin.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-amber-950/[0.04] text-xs text-stone-500">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Waktu</th>
                <th className="px-3.5 py-2.5 font-medium">Admin</th>
                <th className="px-3.5 py-2.5 font-medium">Aksi</th>
                <th className="px-3.5 py-2.5 font-medium">Target</th>
                <th className="px-3.5 py-2.5 font-medium">Detail</th>
                <th className="px-3.5 py-2.5 font-medium">IP</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => {
                const [tone, label] = ACTION_META[a.action] || ["slate", a.action];
                return (
                  <tr key={a.id} className="border-t border-amber-950/10 align-top">
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-xs tabular text-stone-600">{fmtDate(a.created_at)}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-stone-900">{a.admin_name || "Sistem"}</div>
                      {a.admin_email && <div className="text-xs text-stone-500">{a.admin_email}</div>}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-stone-700">
                      {a.target_type}
                      {a.target_id ? ` #${a.target_id}` : ""}
                    </td>
                    <td className="max-w-md px-3.5 py-2.5 text-xs text-stone-700">{a.detail || "–"}</td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-stone-500">{a.ip || "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {data && <Pagination page={page} size={data.size} total={data.total} onPage={setPage} itemLabel="entri audit" />}
    </div>
  );
}

import { useEffect, useState } from "react";
import { api, fmtDate, rupiah } from "../../api";
import { Alert, Badge, Card, Empty, Select, Spinner } from "../../components/ui";
import { STATUS } from "../Orders";

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");

  const load = () => api("/api/admin/orders", { params: { status: filter } }).then(setOrders).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [filter]);

  const setStatus = async (id, status) => {
    try {
      const updated = await api(`/api/admin/orders/${id}`, { method: "PATCH", body: { status } });
      setOrders((os) => os.map((o) => (o.id === id ? updated : o)));
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">Pesanan Toko</h1>
          <p className="text-sm text-stone-500">Pembatalan pesanan otomatis mengembalikan stok produk &amp; dicatat di Audit Trail.</p>
        </div>
        <div className="w-48">
          <Select label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Semua</option>
            {Object.entries(STATUS).map(([k, [, label]]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      {!orders ? <Spinner /> : orders.length === 0 ? <Empty>Tidak ada pesanan.</Empty> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-amber-950/[0.04] text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2.5 font-medium">#</th>
                <th className="px-3 py-2.5 font-medium">Pembeli</th>
                <th className="px-3 py-2.5 font-medium">Item</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
                <th className="px-3 py-2.5 font-medium">Tanggal</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-amber-950/10 align-top">
                  <td className="px-3 py-2.5 font-semibold tabular">#{o.id}</td>
                  <td className="px-3 py-2.5"><div className="font-medium text-stone-900">{o.user_name}</div><div className="text-xs text-stone-500">{o.user_email}</div></td>
                  <td className="px-3 py-2.5 text-xs text-stone-700">{o.items.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular">{rupiah(o.total)}</td>
                  <td className="px-3 py-2.5 text-xs text-stone-600">{fmtDate(o.created_at)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <Badge tone={STATUS[o.status][0]}>{STATUS[o.status][1]}</Badge>
                      {o.status !== "cancelled" && (
                        <select aria-label="Ubah status" className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs" value={o.status}
                          onChange={(e) => setStatus(o.id, e.target.value)}>
                          {Object.keys(STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

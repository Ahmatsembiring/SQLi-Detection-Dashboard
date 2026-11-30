import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, fmtDate, rupiah } from "../api";
import FeaturedPromo from "../components/FeaturedPromo";
import { Alert, Badge, Button, Card, Spinner } from "../components/ui";

export const STATUS = {
  pending: ["yellow", "Menunggu pembayaran"],
  paid: ["blue", "Dibayar"],
  shipped: ["blue", "Dikirim"],
  completed: ["green", "Selesai"],
  cancelled: ["slate", "Dibatalkan"],
};

const STEPS = [
  { key: "pending", label: "Dipesan" },
  { key: "paid", label: "Dibayar" },
  { key: "shipped", label: "Dikirim" },
  { key: "completed", label: "Selesai" },
];

function OrderStepper({ status }) {
  if (status === "cancelled") {
    return (
      <div className="mt-3 rounded-lg border border-stone-200 bg-stone-100/80 px-3 py-2 text-xs text-stone-600">
        Pesanan ini telah dibatalkan dan stok produk telah dikembalikan.
      </div>
    );
  }
  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <ol className="mt-3 grid grid-cols-4 gap-2">
      {STEPS.map((step, i) => {
        const done = i <= activeIdx;
        return (
          <li key={step.key} className="flex flex-col gap-1">
            <div className={`h-1.5 rounded-full ${done ? "bg-amber-700" : "bg-amber-950/10"}`} />
            <span className={`text-[11px] font-medium ${done ? "text-amber-900" : "text-stone-400"}`}>
              {i + 1}. {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Orders() {
  const [orders, setOrders] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const location = useLocation();

  const load = () =>
    api("/api/orders")
      .then(setOrders)
      .catch((e) => setNotice({ tone: "red", text: e.message }));

  useEffect(() => {
    load();
  }, []);

  const pay = async (id) => {
    setBusyId(id);
    setNotice(null);
    try {
      await api(`/api/orders/${id}/pay`, { method: "POST" });
      setNotice({ tone: "green", text: `Pembayaran Pesanan #${id} dikonfirmasi! Roastery segera memproses pesanan Anda.` });
      load();
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (id) => {
    if (!confirm(`Batalkan Pesanan #${id}?`)) return;
    setBusyId(id);
    setNotice(null);
    try {
      await api(`/api/orders/${id}/cancel`, { method: "POST" });
      setNotice({ tone: "blue", text: `Pesanan #${id} berhasil dibatalkan.` });
      load();
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    } finally {
      setBusyId(null);
    }
  };

  if (!orders) return notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : <Spinner />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">Riwayat Pesanan</h1>
        <p className="text-sm text-stone-500">Pantau status roasting, pembayaran, dan pengiriman pesanan kopi Anda.</p>
      </div>
      {location.state?.justOrdered && <Alert tone="green">Pesanan berhasil dibuat. Silakan konfirmasi pembayaran di bawah ini!</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {orders.length === 0 && (
        <div className="space-y-6">
          <Card className="p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-xl font-bold text-amber-900">
              ☕
            </div>
            <h2 className="mt-3 text-lg font-bold text-stone-900">Belum Ada Riwayat Pesanan</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-stone-600">
              Kamu belum pernah melakukan pemesanan. Coba nikmati racikan kopi spesialti unggulan KopiAman di bawah ini!
            </p>
            <div className="mt-4">
              <Link
                to="/"
                className="inline-flex items-center justify-center rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-amber-50 transition hover:bg-amber-900"
              >
                Mulai Pesan Kopi
              </Link>
            </div>
          </Card>
          <FeaturedPromo
            title="Mulai Pesanan Pertamamu dengan Produk Unggulan"
            subtitle="Biji kopi pilihan Nusantara & menu favorit pelanggan KopiAman."
          />
        </div>
      )}
      {orders.map((o) => (
        <Card key={o.id} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-stone-900">Pesanan #{o.id}</div>
              <div className="text-xs text-stone-500">{fmtDate(o.created_at)}</div>
            </div>
            <Badge tone={STATUS[o.status][0]}>{STATUS[o.status][1]}</Badge>
          </div>

          <OrderStepper status={o.status} />

          <ul className="mt-3 divide-y divide-amber-950/10 text-sm">
            {o.items.map((it) => (
              <li key={it.id} className="flex justify-between py-1.5">
                <span className="text-stone-800">
                  {it.product_name} × {it.quantity}
                </span>
                <span className="font-medium tabular text-stone-900">{rupiah(it.price * it.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-amber-950/10 pt-2.5 text-sm">
            <span className="text-xs text-stone-600">Kirim ke: {o.shipping_address}</span>
            <span className="font-bold text-amber-900 tabular">Total {rupiah(o.total)}</span>
          </div>

          {o.status === "pending" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled={busyId === o.id} onClick={() => pay(o.id)}>
                {busyId === o.id ? "Memproses…" : "✓ Konfirmasi Pembayaran"}
              </Button>
              <Button size="sm" variant="secondary" disabled={busyId === o.id} onClick={() => cancel(o.id)}>
                Batalkan
              </Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

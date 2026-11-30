import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { SeverityBadge } from "../../components/ui";
import { ADMIN_BASE, adminPath } from "../../config";
import { useMonitorSocket } from "../../useMonitorSocket";

const SOC_LINKS = [
  [ADMIN_BASE, "Dashboard SOC", "◉", true],
  [adminPath("owasp-lab"), "Lab OWASP", "⛨", false],
  [adminPath("logs"), "Log Deteksi", "⚡", false],
  [adminPath("audit"), "Audit Trail", "☰", false],
  [adminPath("users"), "Pengguna & Risiko", "⚑", false],
];

const STORE_LINKS = [
  [adminPath("orders"), "Pesanan", "▣", false],
  [adminPath("products"), "Produk Kopi", "☕", false],
  [adminPath("categories"), "Kategori", "▤", false],
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadSqli, setUnreadSqli] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [alertsEnabled, setAlertsEnabled] = useState(true);

  const wsStatus = useMonitorSocket((evt) => {
    if (evt.label !== "SQLi") return;
    if (!location.pathname.startsWith(adminPath("logs"))) {
      setUnreadSqli((n) => n + 1);
    }
    if (!alertsEnabled) return;
    setToasts((prev) => [evt, ...prev.filter((x) => x.id !== evt.id)].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== evt.id));
    }, 6000);
  });

  const navCls = ({ isActive }) =>
    `flex items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition ${
      isActive
        ? "bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/30"
        : "text-amber-100/70 hover:bg-white/10 hover:text-amber-50"
    }`;

  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-col border-b border-amber-200/15 bg-[#1e120b] text-amber-50 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-amber-50">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/30 bg-gradient-to-br from-amber-600 to-amber-900 text-sm font-bold text-amber-50 shadow-inner">
              K
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-display tracking-wide">KopiAman</span>
              <span className="text-[10px] font-medium tracking-[0.16em] text-amber-300/85 uppercase">Security &amp; Admin</span>
            </span>
          </Link>
          <span
            title={`WebSocket: ${wsStatus}`}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              wsStatus === "live"
                ? "bg-emerald-500/20 text-emerald-200"
                : wsStatus === "connecting"
                  ? "bg-amber-500/20 text-amber-200"
                  : "bg-red-500/20 text-red-200"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${wsStatus === "live" ? "animate-pulse bg-emerald-400" : wsStatus === "connecting" ? "bg-amber-400" : "bg-red-400"}`} />
            {wsStatus === "live" ? "LIVE" : wsStatus === "connecting" ? "SYNC" : "OFF"}
          </span>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-y-auto md:pb-4">
          <div className="hidden px-2 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-amber-300/60 uppercase md:block">
            Keamanan &amp; SOC
          </div>
          {SOC_LINKS.map(([to, label, icon, end]) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => to === adminPath("logs") && setUnreadSqli(0)}
              className={navCls}
            >
              <span className="flex items-center gap-2">
                <span className="text-xs opacity-80">{icon}</span>
                <span>{label}</span>
              </span>
              {to === adminPath("logs") && unreadSqli > 0 && (
                <span className="tabular rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadSqli > 99 ? "99+" : unreadSqli}
                </span>
              )}
            </NavLink>
          ))}

          <div className="hidden px-2 pt-4 pb-1 text-[10px] font-semibold tracking-wider text-amber-300/60 uppercase md:block">
            Manajemen Toko
          </div>
          {STORE_LINKS.map(([to, label, icon, end]) => (
            <NavLink key={to} to={to} end={end} className={navCls}>
              <span className="flex items-center gap-2">
                <span className="text-xs opacity-80">{icon}</span>
                <span>{label}</span>
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="hidden border-t border-amber-200/15 p-4 text-xs md:block">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold text-amber-50">{user.name}</div>
              <div className="truncate text-[11px] text-amber-200/65">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => setAlertsEnabled((v) => !v)}
              title={alertsEnabled ? "Matikan notifikasi toast live" : "Aktifkan notifikasi toast live"}
              className={`rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
                alertsEnabled
                  ? "border-amber-400/30 bg-amber-500/15 text-amber-100"
                  : "border-white/10 bg-white/5 text-amber-100/50"
              }`}
            >
              {alertsEnabled ? "Alert ON" : "Alert OFF"}
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-amber-200/10 pt-2.5">
            <Link to="/" className="text-amber-200/80 hover:text-amber-100 hover:underline">
              ← Lihat Toko
            </Link>
            <button
              type="button"
              className="text-red-300 hover:text-red-200 hover:underline"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
            >
              Keluar
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-[1400px]">
          <Outlet />
        </div>
      </main>

      {/* Live SQLi Alert Toasts */}
      {toasts.length > 0 && (
        <div className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          {toasts.map((evt) => (
            <div
              key={evt.id}
              className="animate-fade-up rounded-xl border border-red-300 bg-[#2a1210]/95 p-3 text-xs text-red-50 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-red-200">⚠ SQLi Terdeteksi Real-Time</span>
                <SeverityBadge severity={evt.severity} />
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-amber-100">{evt.raw_payload}</div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-red-200/80">
                <span className="truncate">
                  {evt.username || `anonim (${evt.ip || "?"})`} · p={Number(evt.probability || 0).toFixed(2)}
                </span>
                <Link
                  to={adminPath(`logs?id=${evt.id}`)}
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== evt.id))}
                  className="shrink-0 font-semibold text-amber-300 hover:underline"
                >
                  Inspeksi →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, fmtDate, rupiah } from "../../api";
import { Badge, Card, Empty, LabelBadge, Select, SeverityBadge } from "../../components/ui";
import { adminPath } from "../../config";
import { useMonitorSocket } from "../../useMonitorSocket";

const FEED_SIZE = 50;
const fmtTime = (s) => new Date(s).toLocaleTimeString("id-ID");
const fmtNum = (n) => (n ?? 0).toLocaleString("id-ID");
const fmtMs = (n) => (n == null ? "–" : `${n.toFixed(1)} ms`);

function Kpi({ label, value, sub, accent = "stone" }) {
  const borderMap = {
    stone: "border-amber-950/10",
    red: "border-red-200/90 bg-red-50/40",
    amber: "border-amber-300/60 bg-amber-50/40",
    emerald: "border-emerald-200/80 bg-emerald-50/30",
  };
  return (
    <Card className={`p-4 ${borderMap[accent] || ""}`}>
      <div className="text-xs font-medium text-stone-500">{label}</div>
      <div className="mt-1 tabular text-2xl font-bold text-stone-900">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-stone-500">{sub}</div>}
    </Card>
  );
}

function ChartTooltip({ active, payload, label, formatLabel }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-amber-950/15 bg-[#fffdf9] px-3 py-2 text-xs shadow-md">
      <div className="mb-1 text-stone-500">{formatLabel ? formatLabel(label) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-stone-800">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold tabular">{fmtNum(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** A single ratio against the whole -> a meter + severity distribution. */
function RatioMeter({ normal, sqli, severity }) {
  const total = normal + sqli;
  const pct = total ? (sqli / total) * 100 : 0;
  const sev = severity || { High: 0, Medium: 0, Low: 0 };
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="tabular text-3xl font-bold text-stone-900">{pct.toFixed(1)}%</span>
        <span className="text-xs text-stone-500">input terklasifikasi SQLi</span>
      </div>
      <div
        className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[color:var(--grid)]"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct.toFixed(1)}
        aria-label="Porsi SQLi"
      >
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: "var(--critical)" }} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-red-50/70 px-2.5 py-1.5">
          <dt className="text-xs text-red-700">⚠ SQLi</dt>
          <dd className="font-bold text-red-900 tabular">{fmtNum(sqli)}</dd>
        </div>
        <div className="rounded-lg bg-emerald-50/70 px-2.5 py-1.5">
          <dt className="text-xs text-emerald-700">● Normal</dt>
          <dd className="font-bold text-emerald-900 tabular">{fmtNum(normal)}</dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-amber-950/10 pt-3">
        <div className="text-xs font-semibold text-stone-600">Distribusi Severity SQLi</div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-red-200/80 bg-red-50/60 py-1.5">
            <div className="font-bold text-red-700 tabular">{fmtNum(sev.High)}</div>
            <div className="text-[11px] text-red-600">▲ High</div>
          </div>
          <div className="rounded-lg border border-orange-200/80 bg-orange-50/60 py-1.5">
            <div className="font-bold text-orange-700 tabular">{fmtNum(sev.Medium)}</div>
            <div className="text-[11px] text-orange-600">◆ Medium</div>
          </div>
          <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 py-1.5">
            <div className="font-bold text-amber-800 tabular">{fmtNum(sev.Low)}</div>
            <div className="text-[11px] text-amber-700">▼ Low</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function actor(e) {
  if (e.username) return { name: e.username, sub: e.ip };
  if (e.attempted_username) return { name: `anonim (“${e.attempted_username.slice(0, 24)}”)`, sub: e.ip };
  return { name: "anonim", sub: e.ip };
}

export default function Dashboard() {
  const [hours, setHours] = useState(24);
  const [stats, setStats] = useState(null);
  const [summary, setSummary] = useState(null);
  const [posture, setPosture] = useState(null);
  const [feed, setFeed] = useState([]);
  const [onlySqli, setOnlySqli] = useState(true);
  const [flash, setFlash] = useState(new Set());
  const refreshTimer = useRef(null);

  const loadStats = useCallback(() => api("/api/monitor/stats", { params: { hours } }).then(setStats).catch(() => {}), [hours]);

  useEffect(() => {
    api("/api/monitor/security-posture").then(setPosture).catch(() => {});
    api("/api/admin/summary").then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    loadStats();
    const t = setInterval(loadStats, 30000);
    return () => clearInterval(t);
  }, [loadStats]);

  useEffect(() => {
    api("/api/monitor/logs", { params: { size: FEED_SIZE, label: onlySqli ? "SQLi" : undefined } })
      .then((r) => setFeed(r.items))
      .catch(() => {});
  }, [onlySqli]);

  const status = useMonitorSocket((d) => {
    if (onlySqli && d.label !== "SQLi") return;
    setFeed((f) => [d, ...f.filter((x) => x.id !== d.id)].slice(0, FEED_SIZE));
    if (d.label === "SQLi") {
      setFlash((s) => new Set(s).add(d.id));
      setTimeout(() => setFlash((s) => { const n = new Set(s); n.delete(d.id); return n; }), 4000);
    }
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(loadStats, 1500);
  });

  const bucketFmt = (t) =>
    stats?.bucket_seconds >= 86400
      ? new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
      : new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

  const offenders = (stats?.top_offenders || []).map((o) => ({
    ...o,
    who: o.user_id ? o.name : `anonim · ${o.ip || "?"}`,
  }));
  const endpoints = stats?.top_endpoints || [];
  const health = stats?.pipeline_health;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">SOC &amp; Monitoring SQL Injection</h1>
          <p className="text-sm text-stone-500">
            Streaming log PostgreSQL → Char n-gram TF-IDF → Random Forest, terintegrasi real-time dengan toko KopiAman.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-amber-950/10 bg-[#fffdf9] px-3 py-2 text-xs">
            <Badge tone={status === "live" ? "green" : status === "connecting" ? "yellow" : "red"}>
              {status === "live" ? "● Live WS" : status === "connecting" ? "◌ Menghubungkan" : "✕ Offline"}
            </Badge>
            <span className="text-stone-400">|</span>
            <span className="text-stone-600">
              Collector:{" "}
              <strong className={health?.status === "active" ? "text-emerald-700" : "text-stone-700"}>
                {health?.status === "active" ? "Aktif" : "Siaga"}
              </strong>
              {health?.last_event_at ? ` · terakhir ${fmtTime(health.last_event_at)}` : ""}
            </span>
          </div>
          <div className="w-40">
            <Select label="Rentang waktu" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              <option value={1}>1 jam terakhir</option>
              <option value={24}>24 jam terakhir</option>
              <option value={168}>7 hari terakhir</option>
              <option value={720}>30 hari terakhir</option>
            </Select>
          </div>
        </div>
      </div>

      {/* Store Operations Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link to={adminPath("orders")} className="block transition hover:-translate-y-0.5">
            <Card className="p-3.5 hover:border-amber-700/30">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Pendapatan Toko</span>
                <span className="text-amber-800">Pesanan →</span>
              </div>
              <div className="mt-1 tabular text-lg font-bold text-amber-900">{rupiah(summary.revenue)}</div>
              <div className="text-[11px] text-stone-500">
                {fmtNum(summary.orders)} total pesanan · {fmtNum(summary.pending_orders)} menunggu bayar
              </div>
            </Card>
          </Link>
          <Link to={adminPath("products")} className="block transition hover:-translate-y-0.5">
            <Card className="p-3.5 hover:border-amber-700/30">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Katalog Produk</span>
                <span className="text-amber-800">Kelola →</span>
              </div>
              <div className="mt-1 tabular text-lg font-bold text-stone-900">{fmtNum(summary.products)} produk</div>
              <div className={`text-[11px] ${summary.low_stock_products > 0 ? "font-medium text-amber-700" : "text-stone-500"}`}>
                {fmtNum(summary.low_stock_products)} produk stok menipis (≤ 5)
              </div>
            </Card>
          </Link>
          <Link to={adminPath("users")} className="block transition hover:-translate-y-0.5">
            <Card className="p-3.5 hover:border-amber-700/30">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Pengguna Terdaftar</span>
                <span className="text-amber-800">Risiko →</span>
              </div>
              <div className="mt-1 tabular text-lg font-bold text-stone-900">{fmtNum(summary.users)} akun</div>
              <div className={`text-[11px] ${summary.suspended_users > 0 ? "font-medium text-red-700" : "text-stone-500"}`}>
                {fmtNum(summary.suspended_users)} akun diblokir
              </div>
            </Card>
          </Link>
          <Link to={adminPath("owasp-lab")} className="block transition hover:-translate-y-0.5">
            <Card className="border-amber-400/40 bg-gradient-to-br from-[#2b180e] to-[#4a2815] p-3.5 text-amber-50">
              <div className="flex items-center justify-between text-xs text-amber-200/80">
                <span>Lab Keamanan OWASP</span>
                <span>Buka →</span>
              </div>
              <div className="mt-1 text-lg font-bold text-amber-50">Uji Deteksi Live</div>
              <div className="text-[11px] text-amber-200/80">
                Simulasikan A01, A03, A05, A07 langsung ke pipeline ML
              </div>
            </Card>
          </Link>
        </div>
      )}

      {/* Security KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Input dianalisis" value={fmtNum(stats?.total)} sub={`${fmtNum(health?.events_last_hour)} dlm 1 jam`} />
        <Kpi
          label="SQLi terdeteksi"
          value={fmtNum(stats?.ratio.SQLi)}
          sub="tidak termasuk false positive"
          accent={(stats?.ratio.SQLi || 0) > 0 ? "red" : "stone"}
        />
        <Kpi
          label="Pelaku unik"
          value={fmtNum(offenders.length)}
          sub={`${fmtNum(stats?.anonymous_offenders?.length || 0)} anonim/IP`}
          accent="amber"
        />
        <Kpi label="Latensi model" value={fmtMs(stats?.latency_ms.mean)} sub={`p95 ${fmtMs(stats?.latency_ms.p95)}`} />
        <Kpi
          label="Delay log → deteksi"
          value={fmtMs(stats?.pipeline_delay_ms.mean)}
          sub={`p95 ${fmtMs(stats?.pipeline_delay_ms.p95)}`}
          accent="emerald"
        />
      </div>

      {/* Main Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">Percobaan SQLi per Waktu</h2>
            <span className="text-xs text-stone-500">Target real-time &lt; 1.000 ms</span>
          </div>
          <div className="mt-2 h-60">
            {stats && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--grid)" vertical={false} />
                  <XAxis dataKey="t" tickFormatter={bucketFmt} tick={{ fill: "var(--text-muted)", fontSize: 11 }} stroke="var(--axis)" minTickGap={32} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} stroke="var(--axis)" />
                  <Tooltip content={<ChartTooltip formatLabel={(t) => new Date(t).toLocaleString("id-ID")} />} cursor={{ stroke: "var(--axis)" }} />
                  <Area type="monotone" dataKey="SQLi" name="SQLi" stroke="var(--critical)" strokeWidth={2} fill="var(--critical)" fillOpacity={0.14} activeDot={{ r: 4 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-stone-900">Rasio Normal vs SQLi</h2>
          {stats && <RatioMeter normal={stats.ratio.Normal} sqli={stats.ratio.SQLi} severity={stats.severity_counts} />}
        </Card>
      </div>

      {/* Top Endpoints + Top Offenders + Live Feed */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-stone-900">Top Pelaku SQLi</h2>
            {offenders.length === 0 ? (
              <Empty>Belum ada serangan pada rentang ini.</Empty>
            ) : (
              <div className="mt-2" style={{ height: Math.max(120, offenders.length * 32) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={offenders} layout="vertical" margin={{ top: 0, right: 24, left: 0, bottom: 0 }} barCategoryGap={6}>
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis type="category" dataKey="who" width={120} tick={{ fill: "var(--text-secondary)", fontSize: 11 }} stroke="var(--axis)" />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--grid)", opacity: 0.5 }} />
                    <Bar dataKey="attempts" name="Percobaan" fill="var(--series-1)" radius={[0, 4, 4, 0]} label={{ position: "right", fill: "var(--text-secondary)", fontSize: 11 }} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-semibold text-stone-900">Endpoint Paling Sering Diserang</h2>
            {endpoints.length === 0 ? (
              <Empty>Belum ada target endpoint.</Empty>
            ) : (
              <ul className="mt-3 space-y-2">
                {endpoints.map((ep) => {
                  const max = endpoints[0]?.attempts || 1;
                  const width = Math.max(8, Math.round((ep.attempts / max) * 100));
                  return (
                    <li key={ep.endpoint} className="text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={adminPath(`logs?endpoint=${encodeURIComponent(ep.endpoint)}`)}
                          className="truncate font-mono text-stone-700 hover:text-amber-800 hover:underline"
                        >
                          {ep.endpoint}
                        </Link>
                        <span className="shrink-0 font-semibold tabular text-stone-900">{fmtNum(ep.attempts)}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-amber-950/10">
                        <div className="h-full rounded-full bg-amber-700" style={{ width: `${width}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="overflow-hidden lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-950/10 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">Live Detection Feed</h2>
              <p className="text-[11px] text-stone-500">Klik payload untuk membuka detail normalisasi &amp; aksi cepat.</p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <input type="checkbox" checked={onlySqli} onChange={(e) => setOnlySqli(e.target.checked)} />
                Hanya SQLi
              </label>
              <Link to={adminPath("logs")} className="text-xs font-medium text-amber-800 hover:underline">
                Lihat semua →
              </Link>
            </div>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-amber-950/[0.04] text-stone-500 backdrop-blur-sm">
                <tr>
                  <th className="px-3 py-2 font-medium">Waktu</th>
                  <th className="px-3 py-2 font-medium">Pelaku</th>
                  <th className="px-3 py-2 font-medium">Endpoint</th>
                  <th className="px-3 py-2 font-medium">Payload</th>
                  <th className="px-3 py-2 font-medium">Label</th>
                  <th className="px-3 py-2 text-right font-medium">Prob.</th>
                </tr>
              </thead>
              <tbody>
                {feed.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <Empty>Menunggu aktivitas database…</Empty>
                    </td>
                  </tr>
                )}
                {feed.map((e) => {
                  const a = actor(e);
                  return (
                    <tr
                      key={e.id}
                      className={`border-t border-amber-950/10 align-top transition-colors ${flash.has(e.id) ? "bg-red-50" : "hover:bg-amber-50/40"}`}
                    >
                      <td className="whitespace-nowrap px-3 py-2 tabular text-stone-600">{fmtTime(e.timestamp)}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-stone-800">{a.name}</div>
                        <div className="font-mono text-[11px] text-stone-500">{a.sub}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-stone-600">{e.endpoint}</td>
                      <td className="max-w-[260px] px-3 py-2">
                        <Link to={adminPath(`logs?id=${e.id}`)} className="line-clamp-2 break-all font-mono text-stone-800 hover:text-amber-800 hover:underline">
                          {e.raw_payload}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col gap-1">
                          <LabelBadge label={e.label} fp={e.is_false_positive} />
                          {e.label === "SQLi" && <SeverityBadge severity={e.severity} />}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular">{e.probability.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* OWASP Security Posture */}
      {posture && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">Postur Keamanan ({posture.standard})</h2>
              <p className="text-xs text-stone-500">Kontrol keamanan aktif pada KopiAman untuk mitigasi serangan, proteksi sesi, &amp; pemantauan log.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="green">✓ {posture.controls.length} Kontrol Aktif</Badge>
              <Link to={adminPath("audit")} className="text-xs font-medium text-amber-800 hover:underline">
                Audit Trail →
              </Link>
            </div>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {posture.controls.map((c) => (
              <div key={c.id} className="rounded-xl border border-amber-950/10 bg-stone-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-900">
                    {c.id} · {c.name}
                  </span>
                  <Badge tone="green">Aktif</Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">{c.detail}</p>
              </div>
            ))}
          </div>
          {health?.last_event_at && (
            <div className="mt-3 text-[11px] text-stone-400">
              Event deteksi terakhir dicatat pada {fmtDate(health.last_event_at)} · {health.live_clients} dashboard admin terhubung.
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

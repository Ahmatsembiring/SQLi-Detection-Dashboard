import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, download, fmtDate } from "../../api";
import { useAuth } from "../../auth";
import {
  Alert,
  Button,
  Card,
  CopyButton,
  Empty,
  Input,
  LabelBadge,
  Modal,
  Pagination,
  Select,
  SeverityBadge,
  Spinner,
} from "../../components/ui";

const EMPTY = { date_from: "", date_to: "", user: "", label: "SQLi", severity: "", endpoint: "", ip: "", include_fp: "true" };

function toParams(f) {
  return {
    ...f,
    date_from: f.date_from ? new Date(f.date_from).toISOString() : undefined,
    date_to: f.date_to ? new Date(f.date_to).toISOString() : undefined,
  };
}

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-stone-800">{children ?? "–"}</dd>
    </div>
  );
}

export function LogDetail({ log, onChange }) {
  const { user: me } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const toggleFp = async () => {
    setBusy(true);
    setNotice(null);
    try {
      onChange(await api(`/api/monitor/logs/${log.id}/false-positive`, { method: "PATCH", body: { is_false_positive: !log.is_false_positive } }));
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const suspendActor = async () => {
    if (!log.user_id || !confirm(`Blokir akun ${log.username || `#${log.user_id}`} dan cabut semua sesinya?`)) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/api/admin/users/${log.user_id}/status`, { method: "PATCH", body: { status: "suspended" } });
      setNotice({ tone: "green", text: `Akun ${log.username || `#${log.user_id}`} berhasil diblokir dan sesinya dicabut.` });
    } catch (e) {
      setNotice({ tone: "red", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-amber-950/10 bg-stone-50/70 p-3.5 md:grid-cols-3">
        <Field label="Waktu query">{fmtDate(log.timestamp)}</Field>
        <Field label="Pengguna">{log.username || (log.attempted_username ? `anonim (${log.attempted_username})` : "anonim")}</Field>
        <Field label="User ID / sesi">
          {log.user_id ?? "–"} / <span className="font-mono text-xs">{log.session_id || "–"}</span>
        </Field>
        <Field label="IP"><span className="font-mono">{log.ip || "–"}</span></Field>
        <Field label="Endpoint"><span className="font-mono text-xs">{log.endpoint}</span></Field>
        <Field label="Label"><LabelBadge label={log.label} fp={log.is_false_positive} /></Field>
        <Field label="Probabilitas SQLi"><span className="font-semibold tabular">{log.probability.toFixed(4)}</span></Field>
        <Field label="Severity"><SeverityBadge severity={log.severity} /></Field>
        <Field label="Latensi model / pipeline">
          <span className="tabular">{log.latency_ms.toFixed(2)} ms / {log.pipeline_delay_ms?.toFixed(1) ?? "–"} ms</span>
        </Field>
      </dl>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">Payload mentah (nilai parameter dari log DB)</span>
          <CopyButton text={log.raw_payload} />
        </div>
        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#1e120b] p-3 text-xs text-amber-100">
          {log.raw_payload}
        </pre>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">Setelah normalisasi (input model TF-IDF)</span>
          <CopyButton text={log.normalized_payload} />
        </div>
        <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-amber-950/10 bg-stone-100 p-3 text-xs text-stone-800">
          {log.normalized_payload}
        </pre>
      </div>

      {log.query_text && (
        <details>
          <summary className="cursor-pointer text-xs font-medium text-stone-600 hover:text-amber-800">
            Query SQL yang tercatat (parameterized)
          </summary>
          <div className="mt-1.5 flex justify-end">
            <CopyButton text={log.query_text} label="Salin SQL" />
          </div>
          <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-amber-950/10 bg-stone-100 p-3 text-xs text-stone-700">
            {log.query_text}
          </pre>
        </details>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-950/10 pt-3">
        <Button variant={log.is_false_positive ? "secondary" : "danger"} disabled={busy} onClick={toggleFp}>
          {log.is_false_positive ? "Batalkan tanda false positive" : "Tandai sebagai false positive"}
        </Button>
        {log.user_id && log.user_id !== me?.id && log.label === "SQLi" && !log.is_false_positive && (
          <Button variant="secondary" disabled={busy} onClick={suspendActor}>
            ⛔ Blokir Akun Pelaku
          </Button>
        )}
      </div>
    </div>
  );
}

export default function Logs() {
  const [params, setParams] = useSearchParams();
  const initial = {
    ...EMPTY,
    user: params.get("user") || "",
    ip: params.get("ip") || "",
    endpoint: params.get("endpoint") || "",
    severity: params.get("severity") || "",
  };
  const [filters, setFilters] = useState(initial);
  const [applied, setApplied] = useState(initial);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    api("/api/monitor/logs", { params: { ...toParams(applied), page, size: 25 } })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [applied, page]);

  useEffect(() => {
    const id = params.get("id");
    if (id) api(`/api/monitor/logs/${id}`).then(setDetail).catch(() => {});
  }, [params]);

  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const closeDetail = () => {
    setDetail(null);
    if (params.get("id")) {
      const next = new URLSearchParams(params);
      next.delete("id");
      setParams(next);
    }
  };
  const onChange = (updated) => {
    setDetail(updated);
    setData((d) => d && { ...d, items: d.items.map((x) => (x.id === updated.id ? updated : x)) });
  };
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">Log Deteksi SQLi</h1>
          <p className="text-sm text-stone-500">Inspeksi seluruh parameter input yang tercatat di log PostgreSQL, filter multi-kriteria, dan ekspor laporan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => download("/api/monitor/export.csv", toParams(applied), `sqli-report-${stamp}.csv`)}>
            Ekspor CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={() => download("/api/monitor/export.pdf", toParams(applied), `sqli-report-${stamp}.pdf`)}>
            Ekspor PDF
          </Button>
          <Button variant="ghost" size="sm" onClick={() => download("/api/monitor/false-positives.csv", {}, "false_positives.csv")}>
            Data FP (Retrain)
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <form
          className="grid grid-cols-2 gap-3 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setApplied(filters);
          }}
        >
          <Input label="Dari" type="datetime-local" value={filters.date_from} onChange={set("date_from")} />
          <Input label="Sampai" type="datetime-local" value={filters.date_to} onChange={set("date_to")} />
          <Input label="Pengguna" placeholder="nama / email" value={filters.user} onChange={set("user")} />
          <Input label="IP" placeholder="mis. 127.0.0.1" value={filters.ip} onChange={set("ip")} />
          <Input label="Endpoint" placeholder="mis. /api/products" value={filters.endpoint} onChange={set("endpoint")} />
          <Select label="Label" value={filters.label} onChange={set("label")}>
            <option value="">Semua</option>
            <option value="SQLi">SQLi</option>
            <option value="Normal">Normal</option>
          </Select>
          <Select label="Severity" value={filters.severity} onChange={set("severity")}>
            <option value="">Semua severity</option>
            <option value="High">▲ High (≥ 0.90)</option>
            <option value="Medium">◆ Medium (0.70–0.89)</option>
            <option value="Low">▼ Low (&lt; 0.70)</option>
          </Select>
          <Select label="False positive" value={filters.include_fp} onChange={set("include_fp")}>
            <option value="true">Tampilkan</option>
            <option value="false">Sembunyikan</option>
          </Select>
          <div className="col-span-2 flex gap-2 md:col-span-4">
            <Button type="submit">Terapkan Filter</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(EMPTY);
                setApplied(EMPTY);
                setPage(1);
              }}
            >
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {error && <Alert>{error}</Alert>}
      <Card className="overflow-x-auto">
        {!data ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty>Tidak ada data untuk filter ini.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-amber-950/[0.04] text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2.5 font-medium">Waktu</th>
                <th className="px-3 py-2.5 font-medium">Pengguna</th>
                <th className="px-3 py-2.5 font-medium">IP</th>
                <th className="px-3 py-2.5 font-medium">Endpoint</th>
                <th className="px-3 py-2.5 font-medium">Payload</th>
                <th className="px-3 py-2.5 font-medium">Label &amp; Severity</th>
                <th className="px-3 py-2.5 text-right font-medium">Prob.</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id} className="cursor-pointer border-t border-amber-950/10 align-top hover:bg-amber-50/50" onClick={() => setDetail(l)}>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular text-stone-600">{fmtDate(l.timestamp)}</td>
                  <td className="px-3 py-2.5">
                    {l.username || (
                      <span className="text-stone-500">
                        anonim{l.attempted_username ? ` (${l.attempted_username.slice(0, 20)})` : ""}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-stone-600">{l.ip}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-stone-700">{l.endpoint}</td>
                  <td className="max-w-xs px-3 py-2.5">
                    <span className="line-clamp-2 break-all font-mono text-xs text-stone-900">{l.raw_payload}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <LabelBadge label={l.label} fp={l.is_false_positive} />
                      {l.label === "SQLi" && !l.is_false_positive && <SeverityBadge severity={l.severity} />}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular">{l.probability.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {data && <Pagination page={page} size={data.size} total={data.total} onPage={setPage} itemLabel="entri log" />}

      <Modal open={!!detail} onClose={closeDetail} title={detail ? `Inspeksi Deteksi #${detail.id}` : ""} wide>
        {detail && <LogDetail log={detail} onChange={onChange} />}
      </Modal>
    </div>
  );
}

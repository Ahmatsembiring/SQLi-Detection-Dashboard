import { useState } from "react";

/* Small set of UI primitives (Tailwind). shadcn/ui was skipped on purpose: a handful of
   components is enough here and avoids extra setup that does not serve the thesis. */

const cx = (...c) => c.filter(Boolean).join(" ");

export function Button({ variant = "primary", size = "md", className, ...props }) {
  const variants = {
    primary: "bg-amber-800 text-amber-50 hover:bg-amber-900 disabled:bg-amber-300",
    secondary: "bg-white text-stone-800 border border-stone-300 hover:bg-stone-50 disabled:text-stone-400",
    danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
    ghost: "text-stone-700 hover:bg-stone-100",
  };
  const sizes = { sm: "px-2.5 py-1 text-xs", md: "px-4 py-2 text-sm", lg: "px-5 py-2.5 text-base" };
  return (
    <button
      className={cx("inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition duration-200 active:scale-[0.97]",
        "disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700",
        variants[variant], sizes[size], className)}
      {...props}
    />
  );
}

export function Input({ label, className, id, ...props }) {
  const inputId = id || props.name;
  return (
    <label className="block" htmlFor={inputId}>
      {label && <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>}
      <input
        id={inputId}
        className={cx("w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm",
          "focus:border-amber-700 focus:ring-2 focus:ring-amber-200 focus:outline-none", className)}
        {...props}
      />
    </label>
  );
}

export function Textarea({ label, className, ...props }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>}
      <textarea
        className={cx("w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm",
          "focus:border-amber-700 focus:ring-2 focus:ring-amber-200 focus:outline-none", className)}
        {...props}
      />
    </label>
  );
}

export function Select({ label, className, children, ...props }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>}
      <select
        className={cx("w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm",
          "focus:border-amber-700 focus:ring-2 focus:ring-amber-200 focus:outline-none", className)}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Card({ className, ...props }) {
  return (
    <div
      className={cx(
        "rounded-2xl border border-amber-950/10 bg-[#fffdf9]/95 shadow-[0_6px_24px_rgba(45,26,14,0.06)] backdrop-blur-sm",
        className
      )}
      {...props}
    />
  );
}

export function Badge({ tone = "slate", className, children }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-blue-50 text-blue-700",
    green: "bg-green-50 text-green-700",
    yellow: "bg-amber-50 text-amber-800",
    orange: "bg-orange-50 text-orange-700",
    red: "bg-red-50 text-red-700",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Status is never color-only: always icon + text. */
export function LabelBadge({ label, fp }) {
  if (fp) return <Badge tone="slate">✓ False positive</Badge>;
  return label === "SQLi" ? <Badge tone="red">⚠ SQLi</Badge> : <Badge tone="green">● Normal</Badge>;
}

export function SeverityBadge({ severity }) {
  const map = { High: ["red", "▲"], Medium: ["orange", "◆"], Low: ["yellow", "▼"] };
  const [tone, icon] = map[severity] || ["slate", "–"];
  return <Badge tone={tone}>{icon} {severity}</Badge>;
}

export function Alert({ tone = "red", children }) {
  const tones = { red: "border-red-200 bg-red-50 text-red-800", green: "border-green-200 bg-green-50 text-green-800",
    blue: "border-blue-200 bg-blue-50 text-blue-800" };
  return <div role="alert" className={cx("rounded-lg border px-3 py-2 text-sm", tones[tone])}>{children}</div>;
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-stone-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-700/30 border-t-amber-800" />
      <span>Memuat…</span>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx("animate-pulse rounded-xl bg-amber-950/10", className)} aria-hidden="true" />;
}

export function CopyButton({ text, label = "Salin" }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(text ?? ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-700 transition hover:bg-stone-100"
    >
      {copied ? "✓ Tersalin" : label}
    </button>
  );
}

export function Empty({ children }) {
  return <div className="py-10 text-center text-sm text-stone-500">{children}</div>;
}

export function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx("max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white p-5 shadow-xl", wide ? "max-w-3xl" : "max-w-lg")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Tutup">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Pagination({ page, size, total, onPage, itemLabel = "produk kopi" }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const go = (n) => {
    onPage(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const navBtn =
    "inline-flex h-9 items-center justify-center gap-1 rounded-full border border-amber-900/15 bg-[#fffdf9] px-4 text-xs font-semibold text-stone-700 shadow-sm transition hover:border-amber-700/40 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-amber-950/10 bg-[#fffdf9]/80 px-4 py-4 shadow-[0_6px_20px_rgba(45,26,14,0.05)] backdrop-blur-sm sm:flex-row sm:justify-between">
      <span className="tabular text-xs text-stone-600">
        Menampilkan <span className="font-semibold text-stone-900">{from}–{to}</span> dari{" "}
        <span className="font-semibold text-stone-900">{total}</span> {itemLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" className={navBtn} disabled={page <= 1} onClick={() => go(page - 1)} aria-label="Halaman sebelumnya">
          ← <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => go(n)}
            aria-current={n === page ? "page" : undefined}
            className={cx(
              "tabular h-9 w-9 rounded-full text-xs font-bold transition",
              n === page
                ? "bg-gradient-to-br from-amber-600 to-amber-800 text-amber-50 shadow-md"
                : "border border-amber-900/15 bg-[#fffdf9] text-stone-700 hover:border-amber-700/40 hover:bg-amber-50"
            )}
          >
            {n}
          </button>
        ))}
        <button type="button" className={navBtn} disabled={page >= pages} onClick={() => go(page + 1)} aria-label="Halaman berikutnya">
          <span className="hidden sm:inline">Berikutnya</span> →
        </button>
      </div>
    </div>
  );
}

const CATEGORY_GALLERIES = [
  [/arabika|gayo|toraja|flores|kintamani|ijen|mandheling/i, [
    "/images/coffee/arabika-2.jpg",
    "/images/coffee/arabika-3.jpg",
    "/images/coffee/arabika-4.jpg",
    "/images/coffee/arabika.jpg",
    "/images/coffee/espresso-blend.jpg",
  ]],
  [/robusta|lampung|temanggung|sidikalang|dampit/i, [
    "/images/coffee/robusta-2.jpg",
    "/images/coffee/robusta.jpg",
    "/images/coffee/arabika.jpg",
    "/images/coffee/espresso-blend.jpg",
  ]],
  [/espresso|blend|roast|decaf/i, [
    "/images/coffee/espresso-blend.jpg",
    "/images/coffee/robusta-2.jpg",
    "/images/coffee/arabika-2.jpg",
    "/images/coffee/robusta.jpg",
  ]],
  [/cold brew|iced|latte|susu gula aren|botol|ready-to-drink/i, [
    "/images/coffee/cold-brew.jpg",
    "/images/coffee/cold-brew-2.jpg",
  ]],
  [/alat seduh|brew|v60|kettle|grinder|timbangan|french press|filter/i, [
    "/images/coffee/brewing-gear.jpg",
    "/images/coffee/gear-2.jpg",
  ]],
  [/pastry|croissant|cinnamon|brownies|banana bread/i, [
    "/images/coffee/pastry.jpg",
    "/images/coffee/pastry-2.jpg",
  ]],
];

function resolveCoffeeImage(product) {
  if (product.image_url) return product.image_url;
  const hay = `${product.category?.name || ""} ${product.name || ""}`;
  const idx = Number(product.id || 0);
  for (const [re, gallery] of CATEGORY_GALLERIES) {
    if (re.test(hay)) return gallery[idx % gallery.length];
  }
  const fallback = [
    "/images/coffee/arabika-2.jpg",
    "/images/coffee/robusta-2.jpg",
    "/images/coffee/espresso-blend.jpg",
    "/images/coffee/cold-brew.jpg",
    "/images/coffee/brewing-gear.jpg",
    "/images/coffee/pastry.jpg",
  ];
  return fallback[idx % fallback.length];
}

/** High-resolution specialty coffee product photo with smart category mapping. */
export function ProductImage({ product, className }) {
  const src = resolveCoffeeImage(product);
  return (
    <div className={cx("overflow-hidden bg-[#2b1a10]", className)}>
      <img
        src={src}
        alt={product.name}
        loading="lazy"
        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
      />
    </div>
  );
}

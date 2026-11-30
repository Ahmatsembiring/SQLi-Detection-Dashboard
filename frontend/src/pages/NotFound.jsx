import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-950/15 bg-[#fffdf9] text-2xl font-bold text-amber-900 shadow-sm">
          404
        </div>
        <h1 className="font-display mt-4 text-2xl font-bold text-stone-900">Halaman Tidak Ditemukan</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Maaf, halaman yang Anda cari tidak tersedia atau telah dipindahkan.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl bg-amber-800 px-5 py-2.5 text-sm font-semibold text-amber-50 shadow-sm transition hover:bg-amber-900"
          >
            ← Kembali ke Beranda KopiAman
          </Link>
        </div>
      </div>
    </div>
  );
}

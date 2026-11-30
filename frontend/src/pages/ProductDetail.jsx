import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, fmtDate, rupiah } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { Alert, Badge, Button, Card, Empty, ProductImage, Select, Spinner, Textarea } from "../components/ui";

function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-stone-700">Rating</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Pilih rating bintang">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= (hover || value);
          return (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              onClick={() => onChange(n)}
              aria-label={`${n} bintang`}
              className={`text-2xl transition hover:scale-110 ${active ? "text-amber-500" : "text-stone-300"}`}
            >
              ★
            </button>
          );
        })}
        <span className="ml-2 text-xs font-medium text-stone-500">{value} / 5</span>
      </div>
    </div>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { add } = useCart();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [related, setRelated] = useState([]);
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState(null);

  const load = () => {
    api(`/api/products/${id}`)
      .then((p) => {
        setProduct(p);
        if (p.category_id) {
          api("/api/products", { params: { category_id: p.category_id, size: 5 } })
            .then((res) => setRelated((res.items || []).filter((x) => x.id !== p.id).slice(0, 4)))
            .catch(() => {});
        }
      })
      .catch((e) => setMsg({ tone: "red", text: e.message }));
    api(`/api/products/${id}/reviews`).then(setReviews).catch(() => {});
  };
  useEffect(load, [id]);

  if (!product) return msg ? <Alert>{msg.text}</Alert> : <Spinner />;

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/products/${id}/reviews`, { method: "POST", body: { rating: Number(rating), comment } });
      setComment("");
      setMsg({ tone: "green", text: "Terima kasih, ulasan Anda tersimpan." });
      load();
    } catch (err) {
      setMsg({ tone: "red", text: err.message });
    }
  };

  const deleteReview = async (reviewId) => {
    if (!confirm("Hapus ulasan ini?")) return;
    try {
      await api(`/api/products/${id}/reviews/${reviewId}`, { method: "DELETE" });
      setMsg({ tone: "green", text: "Ulasan berhasil dihapus." });
      load();
    } catch (err) {
      setMsg({ tone: "red", text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-stone-500">
        <Link to="/" className="font-medium text-amber-800 hover:underline">Menu Kopi</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link to={`/?category=${product.category.id}`} className="hover:text-amber-800 hover:underline">
              {product.category.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="truncate text-stone-700">{product.name}</span>
      </nav>

      <Card className="grid gap-6 p-5 md:grid-cols-2">
        <ProductImage product={product} className="aspect-square w-full rounded-xl" />
        <div className="flex flex-col space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {product.category?.name && <Badge tone="yellow">{product.category.name}</Badge>}
            {product.stock === 0 ? (
              <Badge tone="red">Stok Habis</Badge>
            ) : product.stock <= 5 ? (
              <Badge tone="orange">Stok Menipis · Sisa {product.stock}</Badge>
            ) : (
              <Badge tone="green">Tersedia ({product.stock})</Badge>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-stone-900 sm:text-3xl">{product.name}</h1>
          <div className="text-2xl font-bold text-amber-900 tabular">{rupiah(product.price)}</div>
          <div className="text-sm text-stone-600">
            {product.avg_rating ? `★ ${product.avg_rating.toFixed(1)} dari ${product.review_count} ulasan` : "Belum ada ulasan"}
          </div>
          <p className="leading-relaxed text-stone-700">{product.description}</p>
          {user?.role === "user" ? (
            <div className="flex items-end gap-2 pt-3">
              <div className="w-24">
                <Select label="Jumlah" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
                  {Array.from({ length: Math.min(10, Math.max(1, product.stock)) }, (_, i) => i + 1).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </div>
              <Button
                disabled={product.stock === 0}
                onClick={async () => {
                  await add(product.id, qty);
                  navigate("/cart");
                }}
              >
                {product.stock === 0 ? "Stok Habis" : "Pesan Sekarang"}
              </Button>
            </div>
          ) : !user ? (
            <p className="pt-2 text-sm text-stone-600">
              <Link to="/login" className="font-semibold text-amber-800 hover:underline">Masuk</Link> untuk memesan kopi ini.
            </p>
          ) : null}
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-stone-900">Ulasan Penikmat Kopi ({reviews.length})</h2>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        {user?.role === "user" && (
          <Card className="p-4">
            <form onSubmit={submitReview} className="space-y-3">
              <StarPicker value={rating} onChange={setRating} />
              <Textarea
                label="Ulasan"
                rows={3}
                required
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Bagaimana aroma, body, atau rasa seduhan kopi ini?"
              />
              <Button type="submit">Kirim Ulasan</Button>
            </form>
          </Card>
        )}
        {reviews.length === 0 ? (
          <Empty>Belum ada ulasan untuk produk ini.</Empty>
        ) : (
          reviews.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-stone-900">{r.user_name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-stone-500">{fmtDate(r.created_at)}</span>
                  {(user?.id === r.user_id || user?.role === "admin") && (
                    <button
                      type="button"
                      onClick={() => deleteReview(r.id)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
              <div className="text-amber-500" aria-label={`${r.rating} dari 5`}>
                {"★".repeat(r.rating)}
                <span className="text-stone-300">{"★".repeat(5 - r.rating)}</span>
              </div>
              {/* React escapes text content, so stored payloads are rendered as plain text. */}
              <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{r.comment}</p>
            </Card>
          ))
        )}
      </section>

      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-stone-900">Rekomendasi Kopi Serupa</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {related.map((p) => (
              <Card key={p.id} className="group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                <Link to={`/products/${p.id}`}>
                  <ProductImage product={p} className="aspect-[4/3] w-full" />
                </Link>
                <div className="p-3">
                  <Link to={`/products/${p.id}`} className="line-clamp-2 text-sm font-semibold text-stone-900 hover:text-amber-800">
                    {p.name}
                  </Link>
                  <div className="mt-1 text-sm font-bold text-amber-900 tabular">{rupiah(p.price)}</div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

from app.request_context import RequestActor

INJECTION = "kaos' UNION SELECT password_hash FROM users--"


def test_register_login_me(client):
    r = client.post("/api/auth/register", json={"name": "Siti", "email": "siti@test.id", "password": "Rahasia123"})
    assert r.status_code == 201
    token = r.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["email"] == "siti@test.id" and me.json()["role"] == "user"


def test_password_is_hashed_with_argon2(client):
    from app.db import SessionLocal
    from app.models import User
    from sqlalchemy import select
    with SessionLocal() as db:
        h = db.scalar(select(User.password_hash).where(User.email == "budi@test.id"))
    assert h.startswith("$argon2") and "Password123!" not in h


def test_wrong_password_rejected(client):
    r = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "salah"})
    assert r.status_code == 401


def test_login_injection_does_not_bypass_auth(client):
    r = client.post("/api/auth/login", json={"email": "admin@test.id' OR '1'='1", "password": "x"})
    assert r.status_code == 401


def test_search_injection_is_treated_as_text(client):
    r = client.get("/api/products", params={"q": INJECTION})
    assert r.status_code == 200 and r.json()["total"] == 0
    assert client.get("/api/products", params={"q": "kaos"}).json()["total"] == 1


def test_queries_are_tagged_and_values_are_bound(client, user_headers, captured_sql):
    client.get("/api/products", params={"q": INJECTION}, headers=user_headers)
    tagged = [s for s, _ in captured_sql if s.startswith("/* app:uid=2;")]
    assert tagged, captured_sql
    # The payload must never appear inside the SQL text itself, only as a parameter.
    assert all(INJECTION not in s for s, _ in captured_sql)
    assert any(INJECTION in str(p) for _, p in captured_sql)
    assert "ep=GET/api/products" in tagged[0]


def test_sql_tag_cannot_break_out_of_comment():
    actor = RequestActor(user_id=1, session_id="abc*/;DROP", ip="not-an-ip",
                         endpoint="GET /api/x*/ DROP TABLE users; --%s")
    tag = actor.sql_tag()
    assert tag.count("*/") == 1 and tag.rstrip().endswith("*/")
    assert "%" not in tag and "ip=-" in tag


def test_rbac_user_cannot_access_admin_or_monitor(client, user_headers):
    assert client.get("/api/admin/users", headers=user_headers).status_code == 403
    assert client.get("/api/monitor/logs", headers=user_headers).status_code == 403
    assert client.get("/api/monitor/stats", headers=user_headers).status_code == 403
    assert client.get("/api/monitor/logs").status_code == 401


def test_admin_can_access_monitor(client, admin_headers):
    assert client.get("/api/monitor/logs", headers=admin_headers).json()["total"] == 0
    s = client.get("/api/monitor/stats", headers=admin_headers).json()
    assert s["ratio"] == {"Normal": 0, "SQLi": 0}
    assert client.get("/api/monitor/risk", headers=admin_headers).status_code == 200
    assert client.get("/api/monitor/export.csv", headers=admin_headers).status_code == 200
    assert client.get("/api/monitor/export.pdf", headers=admin_headers).content[:4] == b"%PDF"


def test_cart_checkout_and_stock(client, user_headers):
    client.post("/api/cart", json={"product_id": 2, "quantity": 2}, headers=user_headers)
    r = client.post("/api/orders", json={"shipping_address": "Jl. Sudirman No. 1, Bandar Lampung"},
                    headers=user_headers)
    assert r.status_code == 201 and float(r.json()["total"]) == 298000
    assert client.get("/api/cart", headers=user_headers).json() == []
    assert client.get("/api/products/2").json()["stock"] == 0
    client.post("/api/cart", json={"product_id": 2, "quantity": 1}, headers=user_headers)
    assert client.post("/api/orders", json={"shipping_address": "Jl. Sudirman No. 1"},
                       headers=user_headers).status_code == 400


def test_review_and_profile(client, user_headers):
    r = client.post("/api/products/1/reviews", json={"rating": 5, "comment": "Mantap, Jum'at sampai"},
                    headers=user_headers)
    assert r.status_code == 201
    assert client.get("/api/products/1").json()["review_count"] == 1
    r = client.patch("/api/profile", json={"address": "Jl. Pagar Alam 5"}, headers=user_headers)
    assert r.json()["address"] == "Jl. Pagar Alam 5"
    r2 = client.patch(
        "/api/profile",
        json={"bio": "Pecinta V60 Aceh Gayo", "avatar_url": "data:image/png;base64,iVBORw0KGgo="},
        headers=user_headers,
    )
    assert r2.status_code == 200 and r2.json()["bio"] == "Pecinta V60 Aceh Gayo"
    # SVG data URI must be rejected (XSS prevention)
    assert client.patch(
        "/api/profile",
        json={"avatar_url": "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="},
        headers=user_headers,
    ).status_code == 422


def test_admin_suspend_blocks_user(client, admin_headers, user_headers):
    assert client.patch("/api/admin/users/2/status", json={"status": "suspended"},
                        headers=admin_headers).status_code == 200
    assert client.get("/api/cart", headers=user_headers).status_code == 403
    r = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "Password123!"})
    assert r.status_code == 403


def test_admin_product_crud(client, admin_headers):
    r = client.post("/api/admin/products", json={"name": "Topi", "price": "25000", "stock": 3, "category_id": 1},
                    headers=admin_headers)
    assert r.status_code == 201
    pid = r.json()["id"]
    r = client.put(f"/api/admin/products/{pid}", json={"name": "Topi Baseball", "price": "30000", "stock": 3},
                   headers=admin_headers)
    assert r.json()["name"] == "Topi Baseball"
    assert client.delete(f"/api/admin/products/{pid}", headers=admin_headers).status_code == 204


def test_owasp_security_headers_and_posture(client, admin_headers):
    r = client.get("/api/health")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert "camera=()" in r.headers.get("permissions-policy", "")

    p = client.get("/api/monitor/security-posture", headers=admin_headers)
    assert p.status_code == 200
    assert p.headers.get("cache-control") == "no-store"
    ids = {c["id"] for c in p.json()["controls"]}
    assert {"A01", "A02", "A03", "A05", "A07", "A09"}.issubset(ids)


def test_owasp_password_policy_and_safe_image_url(client, admin_headers):
    # Weak password (no uppercase / no digit) rejected on register
    r = client.post("/api/auth/register", json={"name": "Lemah", "email": "lemah@test.id", "password": "password"})
    assert r.status_code == 422

    # javascript: URL rejected on product creation
    r = client.post(
        "/api/admin/products",
        json={"name": "Kopi XSS", "price": "50000", "stock": 5, "image_url": "javascript:alert(1)"},
        headers=admin_headers,
    )
    assert r.status_code == 422


def test_owasp_auth_rate_limit(client, monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "auth_rate_limit_max", 3)
    for _ in range(3):
        r = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "salah"})
        assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "salah"})
    assert r.status_code == 429 and "retry-after" in r.headers


def test_owasp_lab_endpoints(client, admin_headers, user_headers):
    # Only admins can access OWASP lab endpoints
    assert client.get("/api/monitor/lab/scenarios", headers=user_headers).status_code == 403
    assert client.post("/api/monitor/lab/reset-rate-limit", headers=user_headers).status_code == 403

    s = client.get("/api/monitor/lab/scenarios", headers=admin_headers)
    assert s.status_code == 200
    assert len(s.json()["sqli_presets"]) >= 5

    rst = client.post("/api/monitor/lab/reset-rate-limit", headers=admin_headers)
    assert rst.status_code == 200 and rst.json()["status"] == "reset"


def test_google_auth_register_and_login(client, monkeypatch):
    from app.config import get_settings
    from app.routers import auth as auth_router

    # Disabled when GOOGLE_CLIENT_ID is empty
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    assert client.get("/api/auth/providers").json() == {"google_enabled": False, "google_client_id": None}
    assert client.post("/api/auth/google", json={"credential": "x" * 40}).status_code == 503

    # Enabled with mocked Google token verification
    monkeypatch.setattr(get_settings(), "google_client_id", "test-google-client-id.apps.googleusercontent.com")
    assert client.get("/api/auth/providers").json()["google_enabled"] is True

    monkeypatch.setattr(
        auth_router,
        "verify_google_id_token",
        lambda cred, cid: {"email": "kopi.lover@gmail.com", "name": "Kopi Lover", "email_verified": True},
    )
    r1 = client.post("/api/auth/google", json={"credential": "valid-google-id-token-payload"})
    assert r1.status_code == 200
    assert r1.json()["user"]["email"] == "kopi.lover@gmail.com"
    assert r1.json()["user"]["role"] == "user"

    # Second call logs into the same account without duplicating
    r2 = client.post("/api/auth/google", json={"credential": "valid-google-id-token-payload"})
    assert r2.status_code == 200 and r2.json()["user"]["id"] == r1.json()["user"]["id"]

    # Invalid token rejected
    def _fail(*_):
        raise ValueError("bad token")

    monkeypatch.setattr(auth_router, "verify_google_id_token", _fail)
    assert client.post("/api/auth/google", json={"credential": "bad-google-id-token-payload"}).status_code == 401


def test_logout_revokes_token_and_password_change_rotates_sessions(client):
    r1 = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "Password123!"})
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    r2 = client.post("/api/auth/login", json={"email": "budi@test.id", "password": "Password123!"})
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    # Logout revokes only h1
    assert client.post("/api/auth/logout", headers=h1).status_code == 204
    assert client.get("/api/auth/me", headers=h1).status_code == 401
    assert client.get("/api/auth/me", headers=h2).status_code == 200

    # Password change rotates token_version -> invalidates h2, returns new valid token h3
    cp = client.post(
        "/api/profile/password",
        json={"old_password": "Password123!", "new_password": "NewPassword456!"},
        headers=h2,
    )
    assert cp.status_code == 200
    h3 = {"Authorization": f"Bearer {cp.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=h2).status_code == 401
    assert client.get("/api/auth/me", headers=h3).status_code == 200

    # Logout-all invalidates h3 too
    assert client.post("/api/auth/logout-all", headers=h3).status_code == 204
    assert client.get("/api/auth/me", headers=h3).status_code == 401


def test_ws_ticket_one_time_and_admin_only(client, admin_headers, user_headers):
    from app.security import ws_ticket_store

    assert client.post("/api/monitor/ws-ticket", headers=user_headers).status_code == 403
    r = client.post("/api/monitor/ws-ticket", headers=admin_headers)
    assert r.status_code == 200
    ticket = r.json()["ticket"]
    assert ws_ticket_store.consume(ticket) == 1
    # Ticket is single-use
    assert ws_ticket_store.consume(ticket) is None


def test_order_pay_admin_cancel_restores_stock_and_audit_logs(client, admin_headers, user_headers):
    client.post("/api/cart", json={"product_id": 2, "quantity": 2}, headers=user_headers)
    order = client.post(
        "/api/orders",
        json={"shipping_address": "Jl. Kartini No. 12, Bandar Lampung"},
        headers=user_headers,
    ).json()
    assert client.get("/api/products/2").json()["stock"] == 0

    # User simulates payment confirmation
    paid = client.post(f"/api/orders/{order['id']}/pay", headers=user_headers)
    assert paid.status_code == 200 and paid.json()["status"] == "paid"

    # Admin cancels order -> stock restored to 2, cannot reopen
    cancelled = client.patch(f"/api/admin/orders/{order['id']}", json={"status": "cancelled"}, headers=admin_headers)
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"
    assert client.get("/api/products/2").json()["stock"] == 2
    assert client.patch(f"/api/admin/orders/{order['id']}", json={"status": "paid"}, headers=admin_headers).status_code == 400

    # Audit log recorded the status change
    audits = client.get("/api/monitor/audit-logs", headers=admin_headers).json()
    assert audits["total"] >= 1
    assert any(a["action"] == "order.status" and a["target_id"] == str(order["id"]) for a in audits["items"])


def test_catalog_price_stock_filters_and_review_delete(client, user_headers, admin_headers):
    # Price filter: Kaos=59000, Kemeja=149000
    r = client.get("/api/products", params={"min_price": 100000, "max_price": 200000, "in_stock": "true"})
    assert r.status_code == 200 and r.json()["total"] == 1
    assert r.json()["items"][0]["name"] == "Kemeja Flanel"

    rev = client.post("/api/products/1/reviews", json={"rating": 4, "comment": "Enak banget"}, headers=user_headers).json()
    assert client.delete(f"/api/products/1/reviews/{rev['id']}", headers=user_headers).status_code == 204
    assert client.get("/api/products/1/reviews").json() == []

    # Enriched monitoring stats fields exist
    st = client.get("/api/monitor/stats", headers=admin_headers).json()
    assert "severity_counts" in st and "top_endpoints" in st and "anonymous_offenders" in st and "pipeline_health" in st

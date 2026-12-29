from __future__ import annotations

import os
import re
from copy import deepcopy
from typing import Any

from fastapi.testclient import TestClient

from app.main import app
from app.routes.sales import due_date
from app.util import hash_password


class _FakeInsertRes:
    def __init__(self, inserted_id: Any):
        self.inserted_id = inserted_id


class _FakeUpdateRes:
    def __init__(self, matched_count: int):
        self.matched_count = matched_count


def _match_filter(doc: dict[str, Any], flt: dict[str, Any]) -> bool:
    for k, cond in flt.items():
        if k == "$or":
            if not any(_match_filter(doc, sub) for sub in cond):
                return False
            continue
        if k == "$expr":
            # Supports {"$lt": ["$stock", "$min_stock"]}
            lt = cond.get("$lt")
            if isinstance(lt, list) and len(lt) == 2:
                a = doc.get(lt[0].lstrip("$"), 0)
                b = doc.get(lt[1].lstrip("$"), 0)
                if not (a < b):
                    return False
            continue

        # Dotted key support e.g. data.tutorial_session_id
        val = doc
        for part in k.split("."):
            if isinstance(val, dict):
                val = val.get(part)
            else:
                val = None
                break

        if isinstance(cond, dict):
            if "$regex" in cond:
                flags = re.IGNORECASE if "i" in str(cond.get("$options", "")) else 0
                if val is None or not re.search(cond["$regex"], str(val), flags):
                    return False
            if "$ne" in cond and val == cond["$ne"]:
                return False
            if "$in" in cond and val not in cond["$in"]:
                return False
            if "$gte" in cond and (val is None or val < cond["$gte"]):
                return False
            if "$lte" in cond and (val is None or val > cond["$lte"]):
                return False
            if "$gt" in cond and (val is None or val <= cond["$gt"]):
                return False
            if "$elemMatch" in cond:
                sub_list = val if isinstance(val, list) else []
                if not any(_match_filter(el, cond["$elemMatch"]) for el in sub_list if isinstance(el, dict)):
                    return False
        else:
            if val != cond:
                return False
    return True


class _FakeCursor:
    def __init__(self, rows: list[dict[str, Any]]):
        self._rows = rows

    def sort(self, spec: list[tuple[str, int]]):
        rows = list(self._rows)
        for field, direction in reversed(spec):
            rows.sort(
                key=lambda d: (d.get(field) is None, str(d.get(field, "")) if not isinstance(d.get(field), (int, float)) else d.get(field)),
                reverse=(direction < 0),
            )
        return _FakeCursor(rows)

    def limit(self, n: int):
        if n > 0:
            return _FakeCursor(self._rows[:n])
        return self

    def __iter__(self):
        return iter([deepcopy(r) for r in self._rows])


class _FakeCollection:
    def __init__(self, rows: list[dict[str, Any]]):
        self._rows = rows

    def create_index(self, *_args, **_kwargs):
        return None

    def find_one(self, flt: dict[str, Any] | None = None, *_args, **_kwargs):
        flt = flt or {}
        for d in self._rows:
            if _match_filter(d, flt):
                return deepcopy(d)
        return None

    def find(self, flt: dict[str, Any] | None = None, **_kwargs):
        flt = flt or {}
        return _FakeCursor([d for d in self._rows if _match_filter(d, flt)])

    def count_documents(self, flt: dict[str, Any] | None = None):
        flt = flt or {}
        return sum(1 for d in self._rows if _match_filter(d, flt))

    def insert_one(self, doc: dict[str, Any], **_kwargs):
        copied = deepcopy(doc)
        self._rows.append(copied)
        return _FakeInsertRes(copied.get("_id"))

    def _apply_update(self, doc: dict[str, Any], update: dict[str, Any]):
        if "$set" in update:
            for k, v in update["$set"].items():
                doc[k] = deepcopy(v)
        if "$unset" in update:
            for k in update["$unset"]:
                doc.pop(k, None)
        if "$inc" in update:
            for k, v in update["$inc"].items():
                if ".$.delivered_qty" in k:
                    pass
                else:
                    doc[k] = (doc.get(k) or 0) + v
        if "$push" in update:
            for k, v in update["$push"].items():
                doc.setdefault(k, []).append(deepcopy(v))

    def find_one_and_update(self, flt: dict[str, Any], update: dict[str, Any], upsert: bool = False, return_document=None, **_kwargs):
        for d in self._rows:
            if _match_filter(d, flt):
                before = deepcopy(d)
                self._apply_update(d, update)
                return deepcopy(d) if return_document else before
        if upsert:
            doc = {k: deepcopy(v) for k, v in flt.items() if not k.startswith("$")}
            self._apply_update(doc, update)
            self._rows.append(doc)
            return deepcopy(doc)
        return None

    def update_one(self, flt: dict[str, Any], update: dict[str, Any], upsert: bool = False, **_kwargs):
        # Support positional array match items.id
        for d in self._rows:
            if "items.id" in flt:
                target_id = flt["items.id"]
                if d.get("_id") != flt.get("_id"):
                    continue
                for item in d.get("items", []):
                    if item.get("id") == target_id:
                        for uk, uv in update.get("$inc", {}).items():
                            if uk == "items.$.delivered_qty":
                                item["delivered_qty"] = item.get("delivered_qty", 0) + uv
                        return _FakeUpdateRes(1)
                return _FakeUpdateRes(0)
            if _match_filter(d, flt):
                self._apply_update(d, update)
                return _FakeUpdateRes(1)
        if upsert:
            doc = {k: deepcopy(v) for k, v in flt.items() if not k.startswith("$")}
            self._apply_update(doc, update)
            self._rows.append(doc)
            return _FakeUpdateRes(1)
        return _FakeUpdateRes(0)

    def update_many(self, flt: dict[str, Any], update: dict[str, Any], **_kwargs):
        cnt = 0
        for d in self._rows:
            if _match_filter(d, flt):
                self._apply_update(d, update)
                cnt += 1
        return _FakeUpdateRes(cnt)

    def delete_one(self, flt: dict[str, Any], **_kwargs):
        for idx, d in enumerate(self._rows):
            if _match_filter(d, flt):
                self._rows.pop(idx)
                return 1
        return 0

    def delete_many(self, flt: dict[str, Any], **_kwargs):
        before = len(self._rows)
        self._rows[:] = [d for d in self._rows if not _match_filter(d, flt)]
        return before - len(self._rows)

    def aggregate(self, pipeline: list[dict[str, Any]]):
        # Only used for reserved qty on /products
        rows = [d for d in self._rows if d.get("status") != "cancelada"]
        sums: dict[Any, int] = {}
        for s in rows:
            for it in s.get("items", []):
                pid = it.get("product_id")
                sums[pid] = sums.get(pid, 0) + int(it.get("qty", 0)) - int(it.get("delivered_qty", 0))
        return [{"_id": k, "n": v} for k, v in sums.items()]


def _install_fake_db(monkeypatch):
    os.environ["JWT_SECRET"] = "test-secret-python-muebleria-2026"
    store: dict[str, list[dict[str, Any]]] = {}

    def fake_col(name: str):
        return _FakeCollection(store.setdefault(name, []))

    def fake_tx(fn):
        return fn(None)

    monkeypatch.setattr("app.db.col", fake_col)
    monkeypatch.setattr("app.db.tx", fake_tx)
    monkeypatch.setattr("app.routes.catalog.col", fake_col)
    monkeypatch.setattr("app.routes.catalog.tx", fake_tx)
    monkeypatch.setattr("app.routes.sales.col", fake_col)
    monkeypatch.setattr("app.routes.sales.tx", fake_tx)
    monkeypatch.setattr("app.routes.ops.col", fake_col)
    monkeypatch.setattr("app.routes.ops.tx", fake_tx)
    monkeypatch.setattr("app.routes.settings.col", fake_col)
    monkeypatch.setattr("app.routes.ai.col", fake_col)
    monkeypatch.setattr("app.tutorial_sessions.col", fake_col)
    monkeypatch.setattr("app.tutorial_sessions.tx", fake_tx)
    monkeypatch.setattr("app.main.col", fake_col)
    monkeypatch.setattr("app.db.create_indexes", lambda: None)
    monkeypatch.setattr("app.main.create_indexes", lambda: None)

    # Seed admin with tutorial_pending: False
    fake_col("counters").insert_one({"_id": "users", "n": 1})
    fake_col("users").insert_one(
        {
            "_id": 1,
            "username": "admin",
            "name": "Administrador",
            "password_hash": hash_password("secreto123"),
            "role": "admin",
            "commission_pct": 0,
            "active": True,
            "tutorial_pending": False,
        }
    )
    return store


def test_monthly_due_date():
    assert due_date("2026-01-31", "mensual", 1) == "2026-02-28"
    assert due_date("2026-12-21", "quincenal", 1) == "2027-01-05"


def test_full_flow_auth_tutorial_cleanup_sales_delivery_cash(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = TestClient(app)

    # 1. Admin logs in -> tutorial_pending MUST be False
    login_admin = client.post("/api/login", json={"username": "admin", "password": "secreto123"})
    assert login_admin.status_code == 200
    admin_data = login_admin.json()
    assert admin_data["user"]["tutorial_pending"] is False
    admin_h = {"Authorization": f"Bearer {admin_data['token']}"}

    # 2. Admin creates new user -> DOES NOT auto-trigger tutorial on admin, new user has tutorial_pending=True on THEIR login
    res_new_seller = client.post(
        "/api/users",
        headers=admin_h,
        json={"username": "vende", "name": "Vendedor Nuevo", "password": "secreto123", "role": "vendedor", "commission_pct": 5},
    )
    assert res_new_seller.status_code == 200
    client.post(
        "/api/users",
        headers=admin_h,
        json={"username": "reparte", "name": "Repartidor", "password": "secreto123", "role": "repartidor"},
    )

    login_seller = client.post("/api/login", json={"username": "vende", "password": "secreto123"}).json()
    assert login_seller["user"]["tutorial_pending"] is True
    seller_h = {"Authorization": f"Bearer {login_seller['token']}"}
    driver_token = client.post("/api/login", json={"username": "reparte", "password": "secreto123"}).json()["token"]
    driver_h = {"Authorization": f"Bearer {driver_token}"}

    # 3. Real product created
    prod = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "SOF-1", "name": "Sofá Aurora", "cost": 5000, "price_cash": 9000, "price_credit": 9300, "min_stock": 1},
    ).json()
    supp_real = client.post("/api/suppliers", headers=admin_h, json={"name": "Proveedor Real"}).json()
    pur_real = client.post(
        "/api/purchases",
        headers=admin_h,
        json={"supplier_id": supp_real["id"], "items": [{"product_id": prod["id"], "qty": 3, "cost": 5000}]},
    ).json()
    assert client.post(f"/api/purchases/{pur_real['id']}/receive", headers=admin_h).status_code == 200

    # 4. Tutorial sandbox session: create test customer/supplier/sale/purchase & verify FULL CLEANUP
    tut = client.post("/api/tutorial/session/start", headers=seller_h).json()
    sid = tut["id"]
    tut_cust_id = tut["customer_id"]
    tut_sale = client.post(
        "/api/sales",
        headers=seller_h,
        json={
            "customer_id": tut_cust_id,
            "type": "credito",
            "items": [{"product_id": prod["id"], "qty": 1}],
            "down_payment": 2000,
            "num_payments": 2,
            "frequency": "quincenal",
            "tutorial_session_id": sid,
        },
    )
    assert tut_sale.status_code == 200
    assert client.post("/api/tutorial/session/cleanup", headers=seller_h, json={"session_id": sid}).status_code == 200
    assert client.post("/api/tutorial/complete", headers=seller_h).status_code == 200

    # Verify seller's tutorial_pending is now False and test customer/sale/notifications are GONE
    login_seller_again = client.post("/api/login", json={"username": "vende", "password": "secreto123"}).json()
    assert login_seller_again["user"]["tutorial_pending"] is False
    assert len(store.get("sales", [])) == 0
    assert len(store.get("customers", [])) == 0

    # 5. Real business flow: Customer -> Credit Sale -> Payment -> Delivery with valid PNG signature -> Cash -> Dashboard -> Reports
    cust = client.post("/api/customers", headers=seller_h, json={"name": "Cliente Real", "phone": "8670001111"}).json()
    client.put(f"/api/customers/{cust['id']}/credit", headers=admin_h, json={"id_checked": True, "credit_approved": True, "credit_limit": 20000})
    sale_res = client.post(
        "/api/sales",
        headers=seller_h,
        json={
            "customer_id": cust["id"],
            "type": "credito",
            "items": [{"product_id": prod["id"], "qty": 1}],
            "down_payment": 3000,
            "num_payments": 3,
            "frequency": "mensual",
        },
    )
    assert sale_res.status_code == 200
    sale_id = sale_res.json()["id"]
    sale_detail = client.get(f"/api/sales/{sale_id}", headers=seller_h).json()
    assert sale_detail["balance"] == 6300

    users_list = client.get("/api/users", headers=admin_h).json()
    driver_id = next(u["id"] for u in users_list if u["role"] == "repartidor")
    deliv = client.post(
        "/api/deliveries",
        headers=seller_h,
        json={
            "sale_id": sale_id,
            "scheduled_date": "2026-12-28",
            "driver_id": driver_id,
            "items": [{"sale_item_id": sale_detail["items"][0]["id"], "qty": 1}],
        },
    ).json()
    png_sig = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    st_res = client.post(
        f"/api/deliveries/{deliv['id']}/status",
        headers=driver_h,
        json={"status": "entregada", "received_by": "Cliente Real", "signature": png_sig, "paid": True, "paid_amount": 500},
    )
    assert st_res.status_code == 200

    pending = client.get("/api/pending-payments", headers=admin_h).json()
    assert len(pending) == 1
    assert client.post(f"/api/pending-payments/{pending[0]['id']}/capture", headers=admin_h, json={"amount": 500, "method": "efectivo"}).status_code == 200

    dash = client.get("/api/dashboard", headers=admin_h).json()
    assert dash["receivable"] == 5800
    cash = client.get("/api/cash", headers=admin_h).json()
    assert cash["expected"] == 3500
    reports = client.get("/api/reports", headers=admin_h).json()
    assert reports["margin"]["revenue"] == 9300

    # 6. Seed demo endpoint test
    seed_res = client.post("/api/settings/seed-demo", headers=admin_h)
    assert seed_res.status_code == 200
    assert seed_res.json()["products_created"] >= 8

    # 7. Per-provider AI key management without exposing plaintext keys
    put_res = client.put(
        "/api/settings",
        headers=admin_h,
        json={
            "name": "Nova Furniture Pro",
            "ai_provider": "auto",
            "ai_keys_update": {"gemini": "AIzaSyTestKey1234", "openai": "sk-test-ABCD"},
        },
    )
    assert put_res.status_code == 200
    status_map = put_res.json()["ai_providers_status"]
    assert status_map["gemini"]["has_db_key"] is True
    assert status_map["gemini"]["masked_key"].endswith("1234")
    assert status_map["openai"]["has_db_key"] is True
    assert status_map["groq"]["has_db_key"] is False
    # Clear OpenAI key
    clr_res = client.put(
        "/api/settings",
        headers=admin_h,
        json={"ai_keys_clear": ["openai"]},
    )
    assert clr_res.status_code == 200
    assert clr_res.json()["ai_providers_status"]["openai"]["has_db_key"] is False

    # 8. Legacy ai_model in DB must be unset and never sent to Cohere/other providers
    store["settings"][0]["ai_model"] = "gemini-2.5-flash"
    cohere_put = client.put(
        "/api/settings",
        headers=admin_h,
        json={"ai_keys_update": {"cohere": "cohere-test-9999"}},
    )
    assert cohere_put.status_code == 200
    assert "ai_model" not in cohere_put.json()
    assert cohere_put.json()["ai_providers_status"]["cohere"]["has_db_key"] is True
    assert cohere_put.json()["ai_providers_status"]["cohere"]["masked_key"].endswith("9999")

    # Even if ai_model somehow sits in DB, _provider_candidates must use each provider's own default
    store["settings"][0]["ai_model"] = "gemini-2.5-flash"
    from app.routes import ai as ai_routes

    called_cfgs: list[dict[str, str]] = []

    def _fake_provider(cfg: dict[str, str], **_kwargs):
        called_cfgs.append(dict(cfg))
        return "OK"

    monkeypatch.setattr(ai_routes, "_call_single_provider", _fake_provider)
    test_res = client.post("/api/ai/test", headers=admin_h, json={"provider": "cohere"})
    assert test_res.status_code == 200
    assert test_res.json()["provider"] == "cohere"
    assert test_res.json()["model"] == "command-a-03-2025"
    assert called_cfgs[0]["provider"] == "cohere"
    assert called_cfgs[0]["model"] == "command-a-03-2025"
    assert called_cfgs[0]["apiKey"] == "cohere-test-9999"

from __future__ import annotations

import inspect
import os
import re
import unittest.mock
from copy import deepcopy
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.main import app


def _make_client() -> TestClient:
    """Compatibilidad con httpx>=0.28, que ya no acepta el argumento app."""
    original_init = httpx.Client.__init__
    if "app" in inspect.signature(original_init).parameters:
        return TestClient(app)

    def _compat_init(self, *args, app=None, **kwargs):
        return original_init(self, *args, **kwargs)

    with unittest.mock.patch.object(httpx.Client, "__init__", _compat_init):
        return TestClient(app)
from pymongo.errors import DuplicateKeyError
from app.routes.sales import due_date
from app.util import add_days, hash_password, today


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
            if "$exists" in cond:
                parts = k.split(".")
                cur = doc
                exists = True
                for part in parts:
                    if isinstance(cur, dict) and part in cur:
                        cur = cur[part]
                    else:
                        exists = False
                        break
                if bool(cond["$exists"]) != exists:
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
            def _sort_key(d, f=field):
                actual = f if f in d else ("id" if f == "_id" else f)
                val = d.get(actual)
                return (val is None, val if isinstance(val, (int, float)) else str(val or ""))

            rows.sort(key=_sort_key, reverse=(direction < 0))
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
        if copied.get("_id") is not None and any(r.get("_id") == copied.get("_id") for r in self._rows):
            raise DuplicateKeyError("duplicate _id")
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
                            if uk.startswith("items.$."):
                                field = uk.split(".$.", 1)[1]
                                item[field] = item.get(field, 0) + uv
                        for uk, uv in update.get("$set", {}).items():
                            if uk.startswith("items.$."):
                                field = uk.split(".$.", 1)[1]
                                item[field] = deepcopy(uv)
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

    def aggregate(self, pipeline: list[dict[str, Any]], **_kwargs):
        # Supports $match stage + reserved qty on /products
        match_flt = {"status": {"$ne": "cancelada"}}
        if pipeline and "$match" in pipeline[0]:
            match_flt = pipeline[0]["$match"]
        rows = [d for d in self._rows if _match_filter(d, match_flt)]
        sums: dict[Any, int] = {}
        for s in rows:
            for it in s.get("items", []):
                pid = it.get("product_id")
                sums[pid] = sums.get(pid, 0) + int(it.get("qty") or 0) - int(it.get("delivered_qty") or 0)
        return [{"_id": k, "n": v} for k, v in sums.items()]


def _install_fake_db(monkeypatch, *, seed_license: bool = True):
    os.environ["JWT_SECRET"] = "test-secret-python-muebleria-2026"
    os.environ["LICENSE_SECRET"] = "test-license-secret-python-2026"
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
    monkeypatch.setattr("app.routes.license.col", fake_col)
    monkeypatch.setattr("app.routes.license.tx", fake_tx)
    monkeypatch.setattr("app.routes.delivery_routes.col", fake_col)
    monkeypatch.setattr("app.routes.settings.col", fake_col)
    monkeypatch.setattr("app.routes.ai.col", fake_col)
    monkeypatch.setattr("app.routes.ai_actions.col", fake_col)
    monkeypatch.setattr("app.routes.ai_actions.tx", fake_tx)
    monkeypatch.setattr("app.licenses.col", fake_col)
    monkeypatch.setattr("app.storage.col", fake_col)
    monkeypatch.setattr("app.routes.cfdi.col", fake_col)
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
    if seed_license:
        fake_col("counters").insert_one({"_id": "licenses", "n": 1})
        fake_col("counters").insert_one({"_id": "license_activations", "n": 1})
        fake_col("licenses").insert_one(
            {
                "_id": 9001,
                "token_id": 9001,
                "device_code": "NF-TEST-0000-0000-0001",
                "plan_id": "anio",
                "expires_at": "2099-12-31",
                "computers_count": 5,
                "web_max_uses": 5,
                "mobile_max_uses": 5,
                "max_uses": 10,
                "allowed_slots": ["web", "mobile"],
                "used_slots": ["web"],
                "used_web_devices": ["NF-TEST-0000-0000-0001"],
                "used_mobile_devices": [],
                "revoked": False,
            }
        )
        fake_col("license_activations").insert_one(
            {
                "_id": 1,
                "token_id": 9001,
                "device_code": "NF-TEST-0000-0000-0001",
                "slot": "web",
                "plan_id": "anio",
                "expires_at": "2099-12-31",
                "active": True,
            }
        )
    return store


def test_monthly_due_date():
    assert due_date("2026-01-31", "mensual", 1) == "2026-02-28"
    assert due_date("2026-12-21", "quincenal", 1) == "2027-01-05"


def test_full_flow_auth_tutorial_cleanup_sales_delivery_cash(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()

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
            "collect_on_delivery": True,
            "amount_to_collect": 500,
            "items": [{"sale_item_id": sale_detail["items"][0]["id"], "qty": 1}],
        },
    ).json()
    deliv_list = client.get("/api/deliveries", headers=driver_h).json()
    assert deliv_list[0]["collect_on_delivery"] is True
    assert deliv_list[0]["amount_to_collect"] == 500
    assert deliv_list[0]["sale_balance"] == 6300

    png_sig = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    st_res = client.post(
        f"/api/deliveries/{deliv['id']}/status",
        headers=driver_h,
        json={"status": "entregada", "received_by": "Cliente Real", "signature": png_sig, "paid": True, "paid_amount": 500},
    )
    assert st_res.status_code == 200
    sale_after_deliv = client.get(f"/api/sales/{sale_id}", headers=seller_h).json()
    assert sale_after_deliv["delivery_status"] == "entregado"
    assert sale_after_deliv["items"][0]["delivered_qty"] == 1

    pending = client.get("/api/pending-payments", headers=admin_h).json()
    assert len(pending) == 1
    assert client.post(f"/api/pending-payments/{pending[0]['id']}/capture", headers=admin_h, json={"amount": 500, "method": "efectivo"}).status_code == 200

    dash = client.get("/api/dashboard", headers=admin_h).json()
    assert dash["receivable"] == 5800
    cash = client.get("/api/cash", headers=admin_h).json()
    assert cash["expected"] == 3500
    reports = client.get("/api/reports", headers=admin_h).json()
    assert reports["margin"]["revenue"] == 9300

    # Cash sale paid in full must reject collect_on_delivery
    cash_sale = client.post(
        "/api/sales",
        headers=seller_h,
        json={"customer_id": cust["id"], "type": "contado", "method": "efectivo", "items": [{"product_id": prod["id"], "qty": 1}]},
    ).json()
    cash_detail = client.get(f"/api/sales/{cash_sale['id']}", headers=seller_h).json()
    bad_cod = client.post(
        "/api/deliveries",
        headers=seller_h,
        json={
            "sale_id": cash_sale["id"],
            "scheduled_date": "2026-12-28",
            "driver_id": driver_id,
            "collect_on_delivery": True,
            "amount_to_collect": 100,
            "items": [{"sale_item_id": cash_detail["items"][0]["id"], "qty": 1}],
        },
    )
    assert bad_cod.status_code == 400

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

    async def _fake_provider(cfg: dict[str, str], **_kwargs):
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

    # 9. AI Assistant guided format + full customer registration with address/credit/emergency contact
    guide_res = client.post("/api/ai/assistant", headers=admin_h, json={"question": "Agregar cliente"}).json()
    assert "Nombre:" in guide_res["answer"] and "Teléfono:" in guide_res["answer"]

    struct_res = client.post(
        "/api/ai/assistant",
        headers=admin_h,
        json={
            "question": "Agregar cliente\nNombre: Luis Torres\nTeléfono: 8675551234\nDirección: Hidalgo #50\nColonia: Centro\nCiudad: Nuevo Laredo\nContacto respaldo: María Torres (8671110000, Madre)\nCrédito: 9000"
        },
    ).json()
    pending_act = struct_res["pending_action"]
    assert pending_act["payload"]["address"] == "Hidalgo #50"
    assert pending_act["payload"]["neighborhood"] == "Centro"
    assert pending_act["payload"]["emergency_contact_name"] == "María Torres"
    conf_res = client.post(
        "/api/ai/assistant/confirm",
        headers=admin_h,
        json={"confirmed": True, "action_token": pending_act["action_token"]},
    )
    assert conf_res.status_code == 200
    assert conf_res.json()["result"]["emergency_contact_phone"] == "8671110000"


PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="


def _setup_sale_for_returns(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    admin_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'admin', 'password': 'secreto123'}).json()['token']}"}
    prod = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "SOF-R", "name": "Sofá Retorno", "cost": 4000, "price_cash": 9000, "price_credit": 9000, "min_stock": 0},
    ).json()
    client.post(f"/api/products/{prod['id']}/adjust", headers=admin_h, json={"qty": 3, "reason": "compra"})
    cust = client.post("/api/customers", headers=admin_h, json={"name": "Cliente Devolución", "phone": "8671112222"}).json()
    client.put(
        f"/api/customers/{cust['id']}/credit",
        headers=admin_h,
        json={"id_checked": True, "credit_approved": True, "credit_limit": 50000},
    )
    sale = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": cust["id"], "type": "credito", "items": [{"product_id": prod["id"], "qty": 2}], "down_payment": 6000, "num_payments": 2, "frequency": "mensual"},
    ).json()
    return store, client, admin_h, prod, cust, sale


def test_devoluciones_por_pieza_condicion_foto_saldo_y_reembolso(monkeypatch):
    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    sid = sale["id"]
    detail = client.get(f"/api/sales/{sid}", headers=admin_h).json()
    item_id = detail["items"][0]["id"]

    base = {"sale_item_id": item_id, "qty": 1, "reason": "Tela manchada", "condition": "vendible"}
    assert client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "proof_photo": ""}).status_code == 400
    assert client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "proof_photo": PHOTO, "reason": ""}).status_code == 400
    assert client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "proof_photo": PHOTO}).status_code == 400

    def _deliver(qty):
        d = client.post(
            "/api/deliveries",
            headers=admin_h,
            json={"sale_id": sid, "scheduled_date": "2026-12-30", "items": [{"sale_item_id": item_id, "qty": qty}]},
        ).json()
        assert client.post(
            f"/api/deliveries/{d['id']}/status",
            headers=admin_h,
            json={"status": "entregada", "received_by": cust["name"], "signature": PHOTO},
        ).status_code == 200

    _deliver(1)
    assert client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "qty": 2, "proof_photo": PHOTO}).status_code == 400

    stock_before = next(p["stock"] for p in client.get("/api/products", headers=admin_h).json() if p["id"] == prod["id"])
    res = client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "proof_photo": PHOTO, "refund": 1000, "method": "transferencia"})
    assert res.status_code == 200
    body = res.json()
    assert body["balance"] == 4000
    detail = client.get(f"/api/sales/{sid}", headers=admin_h).json()
    item = detail["items"][0]
    assert item["returned_qty"] == 1
    assert item["return_reason"] == "Tela manchada"
    assert item["return_photo"] == PHOTO
    assert detail["total"] == 9000
    assert detail["refunded"] == 1000
    assert detail["balance"] == 4000
    assert sum(i["amount"] for i in detail["installments"]) == 4000
    assert any(r["sale_id"] == sid and r["amount"] == 1000 for r in client.get("/api/cash", headers=admin_h).json()["expenses"])
    stock_after = next(p["stock"] for p in client.get("/api/products", headers=admin_h).json() if p["id"] == prod["id"])
    assert stock_after == stock_before + 1

    moves = [m for m in client.get("/api/movements", headers=admin_h).json() if m.get("return_qty")]
    assert len(moves) == 1
    assert moves[0]["qty"] == 1
    assert moves[0]["reason"] == "Devolución: Tela manchada"
    assert moves[0]["ref"] == f"Folio {sid}"
    assert moves[0]["user_id"] == 1
    assert moves[0]["day"] and moves[0]["created_at"]
    assert moves[0]["proof_photo"] == PHOTO

    assert client.post(f"/api/sales/{sid}/return", headers=admin_h, json={**base, "proof_photo": PHOTO}).status_code == 400

    _deliver(1)
    stock_before = next(p["stock"] for p in client.get("/api/products", headers=admin_h).json() if p["id"] == prod["id"])
    damaged = client.post(
        f"/api/sales/{sid}/return",
        headers=admin_h,
        json={"sale_item_id": item_id, "qty": 1, "reason": "Pata rota", "condition": "dañada", "proof_photo": PHOTO},
    )
    assert damaged.status_code == 200
    stock_after = next(p["stock"] for p in client.get("/api/products", headers=admin_h).json() if p["id"] == prod["id"])
    assert stock_after == stock_before
    moves = [m for m in client.get("/api/movements", headers=admin_h).json() if m.get("return_qty")]
    assert len(moves) == 2
    assert moves[0]["qty"] == 0 and moves[0]["condition"] == "dañada" and moves[0]["proof_photo"] == PHOTO
    assert moves[0]["reason"] == "Devolución: Pata rota"


def test_recibo_calcula_saldo_al_momento_del_pago(monkeypatch):
    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    sid = sale["id"]
    assert client.post(f"/api/sales/{sid}/payments", headers=admin_h, json={"amount": 2000, "method": "efectivo"}).status_code == 200
    assert client.post(f"/api/sales/{sid}/payments", headers=admin_h, json={"amount": 1000, "method": "tarjeta"}).status_code == 200
    detail = client.get(f"/api/sales/{sid}", headers=admin_h).json()
    enganche, first, second = detail["payments"][0], detail["payments"][1], detail["payments"][2]
    assert enganche["balance_before"] == 18000
    assert enganche["balance_after"] == 12000
    assert first["balance_before"] == 12000
    assert first["balance_after"] == 10000
    assert second["balance_before"] == 10000
    assert second["balance_after"] == 9000

    item_id = detail["items"][0]["id"]
    d = client.post(
        "/api/deliveries",
        headers=admin_h,
        json={"sale_id": sid, "scheduled_date": "2026-12-30", "items": [{"sale_item_id": item_id, "qty": 1}]},
    ).json()
    assert client.post(f"/api/deliveries/{d['id']}/status", headers=admin_h, json={"status": "entregada", "received_by": cust["name"], "signature": PHOTO}).status_code == 200
    assert client.post(
        f"/api/sales/{sid}/return",
        headers=admin_h,
        json={"sale_item_id": item_id, "qty": 1, "reason": "Cambio de medida", "condition": "vendible", "proof_photo": PHOTO},
    ).status_code == 200

    again = client.get(f"/api/sales/{sid}", headers=admin_h).json()
    first_again = next(p for p in again["payments"] if p["id"] == first["id"])
    assert first_again["balance_before"] == 12000
    assert first_again["balance_after"] == 10000


def test_bitacora_incluye_ingresos_egresos_y_saldo_acumulado(monkeypatch):
    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    sid = sale["id"]
    assert client.post("/api/expenses", headers=admin_h, json={"concept": "Gasto luz", "amount": 250, "method": "efectivo"}).status_code == 200
    supp = client.post("/api/suppliers", headers=admin_h, json={"name": "Proveedor Bitácora"}).json()
    pur = client.post("/api/purchases", headers=admin_h, json={"supplier_id": supp["id"], "items": [{"product_id": prod["id"], "qty": 1, "cost": 4000}]}).json()
    assert client.post(f"/api/purchases/{pur['id']}/pay", headers=admin_h, json={"amount": 1500, "method": "transferencia"}).status_code == 200

    voided = client.post(f"/api/sales/{sid}/payments", headers=admin_h, json={"amount": 400, "method": "efectivo"}).json()
    assert client.post(f"/api/payments/{voided['id']}/void", headers=admin_h, json={"reason": "Error"}).status_code == 200

    all_rows = client.get("/api/bitacora", headers=admin_h).json()
    assert all_rows["code"] == "CONTNOVA-01"
    assert all_rows["total_ingreso"] == 6000
    assert all_rows["total_egreso"] == 1750
    assert all_rows["final_balance"] == 4250
    assert [r["no"] for r in all_rows["rows"]] == list(range(1, len(all_rows["rows"]) + 1))
    descriptions = " | ".join(r["descripcion"] for r in all_rows["rows"])
    assert "enganche" in descriptions and "Gasto luz" in descriptions and "Pago a proveedor" in descriptions
    assert not any(r["ingreso"] == 400 for r in all_rows["rows"])

    day_str = today()
    filtered = client.get("/api/bitacora", headers=admin_h, params={"start_date": day_str, "end_date": day_str, "initial_balance": 100}).json()
    assert filtered["prior_balance"] == 100
    assert filtered["final_balance"] == all_rows["final_balance"] + 100


def test_actualizar_precios_parcial_historial_y_sin_afectar_ventas(monkeypatch):
    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    other = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "SIL-P", "name": "Silla Precio", "cost": 1000, "price_cash": 3100, "price_credit": 3100, "min_stock": 2},
    ).json()
    quote = client.post("/api/quotes", headers=admin_h, json={"customer_id": cust["id"], "items": [{"product_id": prod["id"], "qty": 1}]}).json()
    assert quote["total_cash"] == 9000

    res = client.patch(
        f"/api/products/{prod['id']}/price",
        headers=admin_h,
        json={"price_cash": 9500, "price_credit": 9700},
    )
    assert res.status_code == 200
    patched = next(p for p in client.get("/api/products", headers=admin_h).json() if p["id"] == prod["id"])
    assert patched["price_cash"] == 9500 and patched["price_credit"] == 9700
    assert patched["cost"] == 4000 and patched["sku"] == "SOF-R" and patched["min_stock"] == 0

    bulk = client.patch(
        "/api/products/prices",
        headers=admin_h,
        json={"updates": [
            {"product_id": prod["id"], "price_cash": 10000},
            {"product_id": other["id"], "price_cash": 3300, "price_credit": 3300},
        ]},
    )
    assert bulk.status_code == 200
    assert bulk.json()["updated"] == 2
    history = client.get("/api/products/price-history", headers=admin_h).json()
    assert len(history) == 3
    prod_change = next(h for h in history if h["product_id"] == prod["id"] and h["new_price_cash"] == 10000)
    assert prod_change["previous_price_cash"] == 9500 and prod_change["previous_price_credit"] == 9700
    assert prod_change["user_id"] == 1 and prod_change["day"] and prod_change["created_at"]
    assert any(h["previous_price_cash"] == 9000 and h["new_price_credit"] == 9700 for h in history)

    detail = client.get(f"/api/sales/{sale['id']}", headers=admin_h).json()
    assert detail["items"][0]["unit_price"] == 9000
    assert client.get("/api/quotes", headers=admin_h).json()[0]["total_cash"] == 9000

    client.post("/api/users", headers=admin_h, json={"username": "vend", "name": "Vendedor", "password": "secreto123", "role": "vendedor"})
    seller_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'vend', 'password': 'secreto123'}).json()['token']}"}
    assert client.patch(f"/api/products/{prod['id']}/price", headers=seller_h, json={"price_cash": 1}).status_code == 403
    assert client.get("/api/products/price-history", headers=seller_h).status_code == 403


def test_seed_nova_products_idempotente_sin_tocar_existencias(monkeypatch):
    store = _install_fake_db(monkeypatch)
    from scripts.seed_nova_products import CATALOG, main

    store.setdefault("counters", []).append({"_id": "products", "n": 1})
    store.setdefault("products", []).append({"_id": 1, "sku": "COLOMBIA", "name": "Colombia", "category": "recamara", "price_cash": 10000, "price_credit": 10000, "stock": 7})
    first = main()
    assert first["created"] == len(CATALOG) - 1 and first["skipped"] == 1
    assert all(p.get("stock", 0) == 0 for p in store["products"] if p["_id"] != 1)
    assert len(store.get("movements", [])) == 0
    existing = next(p for p in store["products"] if p["_id"] == 1)
    assert existing["stock"] == 7 and existing["price_cash"] == 10000
    second = main()
    assert second["created"] == 0 and second["skipped"] == len(CATALOG)


def test_sistema_de_licencias_externo_dos_usos_y_aviso(monkeypatch):
    store = _install_fake_db(monkeypatch, seed_license=False)
    from datetime import datetime, timedelta
    import sys
    from pathlib import Path
    from app.licenses import add_months, license_status, verify_token

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "generador-licencias"))
    import generate_token

    client = _make_client()
    device = client.get("/api/license/device").json()
    code = device["device_code"]
    assert code.startswith("NF-")
    assert device["activated"] is False
    assert device["contact"]["email"] == "leijahector5@gmail.com"
    assert device["contact"]["phone"] == "8674718298"
    assert {p["id"] for p in device["plans"]} == {"mes", "trimestre", "anio", "personalizado", "trial"}

    lic_id = 1
    issued = generate_token.build_token(code, "anio", customer="Mueblería Prueba", save=False, token_id=lic_id)
    token = issued["token"]
    assert verify_token(token)["device_code"] == code
    assert issued["max_uses"] == 2 and issued["allowed_slots"] == ["web", "mobile"]
    store.setdefault("counters", []).append({"_id": "licenses", "n": lic_id})
    store.setdefault("licenses", []).append(
        {
            "_id": lic_id,
            "token_id": lic_id,
            "device_code": code,
            "plan_id": "anio",
            "expires_at": issued["expires_at"],
            "max_uses": 2,
            "allowed_slots": ["web", "mobile"],
            "used_slots": [],
            "revoked": False,
        }
    )

    assert client.post("/api/license/generate", json={"device_code": code}).status_code == 404
    assert client.post("/api/license/activate", json={"token": token + "x", "slot": "web"}).status_code == 400
    assert client.post("/api/license/activate", json={"token": token, "slot": "otro"}).status_code == 400

    other = generate_token.build_token("NF-AAAA-BBBB-CCCC-DDDD", "mes", save=False)["token"]
    assert client.post("/api/license/activate", json={"token": other, "slot": "web"}).status_code == 400

    web = client.post("/api/license/activate", json={"token": token, "slot": "web"})
    assert web.status_code == 200
    assert web.json()["activated"] is True
    assert web.json()["uses"] == 1 and web.json()["max_uses"] == 2
    assert client.get("/api/license/status", params={"slot": "web"}).json()["activated"] is True
    assert client.get("/api/license/status", params={"slot": "mobile"}).json()["activated"] is False

    mobile = client.post("/api/license/activate", json={"token": token, "slot": "mobile"})
    assert mobile.status_code == 200
    assert mobile.json()["uses"] == 2
    assert client.get("/api/license/status", params={"slot": "mobile"}).json()["activated"] is True

    def _register(payload):
        lid = len(store["licenses"]) + 1
        store["licenses"].append(
            {
                "_id": lid,
                **payload,
                "used_slots": [],
                "revoked": False,
            }
        )
        return lid

    single_payload = {"device_code": code, "plan_id": "mes", "expires_at": add_months(today(), 1), "max_uses": 1, "allowed_slots": ["web"]}
    single_id = len(store["licenses"]) + 1
    single = generate_token.build_token(save=False, token_id=single_id, **single_payload)["token"]
    _register({"token_id": single_id, **single_payload})
    assert client.post("/api/license/activate", json={"token": single, "slot": "mobile"}).status_code == 400
    assert client.post("/api/license/activate", json={"token": single, "slot": "web"}).status_code == 200

    expiring_date = (datetime.strptime(today(), "%Y-%m-%d") + timedelta(days=5)).strftime("%Y-%m-%d")
    expiring_payload = {"device_code": code, "plan_id": "personalizado", "expires_at": expiring_date, "max_uses": 2, "allowed_slots": ["web", "mobile"]}
    expiring_id = len(store["licenses"]) + 1
    expiring = generate_token.build_token(save=False, token_id=expiring_id, **expiring_payload)["token"]
    _register({"token_id": expiring_id, **expiring_payload})
    status = client.post("/api/license/activate", json={"token": expiring, "slot": "web"}).json()
    assert status["warning"] is True and status["days_remaining"] == 5
    assert "vence" in status["warning_message"].lower()

    expired = (datetime.strptime(today(), "%Y-%m-%d") - timedelta(days=1)).strftime("%Y-%m-%d")
    assert license_status(True, expired)["expired"] is True

    store["licenses"][-1]["revoked"] = True
    assert client.get("/api/license/status", params={"slot": "web"}).json()["expired"] is True
    assert client.post("/api/license/activate", json={"token": expiring, "slot": "web"}).status_code == 400
    assert add_months("2026-01-31", 1) == "2026-02-28"
    assert lic_id == 1


def test_rutas_optimizadas_vueltas_y_checklist_de_piezas(monkeypatch):
    from app.routes.delivery_routes import distance_km, optimize_order, split_into_trips

    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    recamara = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "REC-PARTS", "name": "Recámara Colombia", "category": "recamara", "price_cash": 27500, "price_credit": 27500},
    ).json()
    with_parts = next(p for p in client.get("/api/products", headers=admin_h).json() if p["id"] == recamara["id"])
    assert {"Piecera", "Buros", "Vanity", "Espejo grande", "Cajonera", "Respaldo"} <= {p["name"] for p in with_parts["parts"]}
    client.post(f"/api/products/{recamara['id']}/adjust", headers=admin_h, json={"qty": 3, "reason": "compra"})
    recamara_sale = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": cust["id"], "type": "contado", "items": [{"product_id": recamara["id"], "qty": 2}]},
    ).json()
    recamara_item_id = client.get(f"/api/sales/{recamara_sale['id']}", headers=admin_h).json()["items"][0]["id"]

    # Distancia y orden optimizado por cercanía a la sucursal
    branch = {"lat": 27.4858, "lng": -99.5075}
    far = {"lat": 27.60, "lng": -99.60}
    near = {"lat": 27.49, "lng": -99.51}
    mid = {"lat": 27.53, "lng": -99.54}
    assert distance_km(branch, near) < distance_km(branch, mid) < distance_km(branch, far)
    order = optimize_order(branch, [{"id": 3, **far}, {"id": 1, **near}, {"id": 2, **mid}])
    assert [s["id"] for s in order] == [1, 2, 3]
    assert len(split_into_trips(order, 2)) == 2

    delivery = client.post(
        "/api/deliveries",
        headers=admin_h,
        json={
            "sale_id": recamara_sale["id"],
            "scheduled_date": "2026-12-30",
            "lat": near["lat"],
            "lng": near["lng"],
            "items": [{"sale_item_id": recamara_item_id, "qty": 2}],
        },
    ).json()
    did = delivery["id"]

    assert client.post(f"/api/deliveries/{did}/status", headers=admin_h, json={"status": "en_ruta"}).status_code == 400

    check = client.get(f"/api/deliveries/{did}/checklist", headers=admin_h).json()
    assert check["can_start_route"] is False
    expected = {i["key"]: i["qty_expected"] for i in check["items"]}
    assert expected[f"{recamara_item_id}:Piecera"] == 2
    assert expected[f"{recamara_item_id}:Buros"] == 4
    assert expected[f"{recamara_item_id}:Espejo grande"] == 2

    partial = client.post(
        f"/api/deliveries/{did}/checklist",
        headers=admin_h,
        json={"items": [{"key": k, "qty_checked": q - 1} for k, q in expected.items()], "confirmed": True},
    )
    assert partial.status_code == 400

    complete = client.post(
        f"/api/deliveries/{did}/checklist",
        headers=admin_h,
        json={"items": [{"key": k, "qty_checked": q} for k, q in expected.items()], "confirmed": True},
    )
    assert complete.status_code == 200 and complete.json()["can_start_route"] is True
    assert next(d for d in client.get("/api/deliveries", headers=admin_h).json() if d["id"] == did)["ready"] is True

    assert client.post("/api/deliveries/assign-trip", headers=admin_h, json={"delivery_ids": [did], "trip_no": 2}).status_code == 200
    routes = client.get("/api/delivery-routes", headers=admin_h, params={"date": "2026-12-30", "ready_only": "true", "max_stops": 2}).json()
    assert routes["total_stops"] == 1
    assert routes["trips"][0]["trip_no"] == 2
    stop = routes["trips"][0]["stops"][0]
    assert stop["id"] == did and stop["priority"] == 1 and stop["distance_from_branch_km"] >= 0
    assert stop["travel_min"] > 0 and stop["ready"] is True and stop["checklist_ok"] is True

    assert client.post(f"/api/deliveries/{did}/status", headers=admin_h, json={"status": "en_ruta"}).status_code == 200
    listed = client.get("/api/deliveries", headers=admin_h).json()[0]
    assert listed["ready"] is True and listed["trip_no"] == 2 and listed["checklist_ok"] is True


def test_corte_de_caja_requiere_doble_confirmacion_y_ack_de_diferencia(monkeypatch):
    _, client, admin_h, _, _, _ = _setup_sale_for_returns(monkeypatch)
    cash = client.get("/api/cash", headers=admin_h).json()
    expected = cash["expected"]
    assert expected == 6000
    base = {"counted": expected + 50, "expected_confirm": expected}
    assert client.post("/api/cash/close", headers=admin_h, json={**base, "confirm_counted": expected}).status_code == 400
    assert client.post("/api/cash/close", headers=admin_h, json={**base, "confirm_counted": expected + 50}).status_code == 400
    res = client.post("/api/cash/close", headers=admin_h, json={**base, "confirm_counted": expected + 50, "difference_ack": True})
    assert res.status_code == 200 and res.json()["difference"] == 50
    assert client.post("/api/cash/close", headers=admin_h, json={**base, "confirm_counted": expected + 50, "difference_ack": True}).status_code == 400


def test_client_device_code_rastreo_y_solicitud_credito(monkeypatch):
    store, client, admin_h, _, _, _ = _setup_sale_for_returns(monkeypatch)
    from app.licenses import add_months, sign_payload
    from app.util import today

    client_code = "NF-A1B2-C3D4-E5F6-0123"
    dev = client.get("/api/license/device", params={"slot": "web", "device_code": client_code}).json()
    assert dev["device_code"] == client_code and dev["activated"] is False

    lic_id = len(store.setdefault("licenses", [])) + 1
    payload = {
        "token_id": lic_id,
        "license_id": "LIC-TEST-CLIENT",
        "device_code": client_code,
        "plan_id": "mes",
        "expires_at": add_months(today(), 1),
        "max_uses": 2,
        "allowed_slots": ["web", "mobile"],
    }
    store["licenses"].append({"_id": lic_id, **payload, "used_slots": [], "revoked": False})
    tok = sign_payload(payload)
    act = client.post("/api/license/activate", json={"token": tok, "slot": "web", "device_code": client_code}).json()
    assert act["activated"] is True and act["device_code"] == client_code

    # Rastreo de repartidor: sin coordenadas de sucursal no falla y queda activo
    away = client.post(
        "/api/driver-location",
        headers=admin_h,
        json={"lat": 27.60, "lng": -99.60, "returning_to_branch": False},
    ).json()
    assert away["tracking"] is True and away["arrived_at_branch"] is False

    # Con sucursal configurada, al acercarse a menos de 150m se detiene automáticamente
    client.put("/api/settings", headers=admin_h, json={"branch_lat": 27.5005, "branch_lng": -99.5150})
    listed = client.get("/api/driver-locations", headers=admin_h).json()
    assert len(listed["drivers"]) == 1 and listed["drivers"][0]["tracking"] is True

    branch = listed["branch"]
    arrived = client.post(
        "/api/driver-location",
        headers=admin_h,
        json={"lat": branch["lat"], "lng": branch["lng"], "returning_to_branch": True},
    ).json()
    assert arrived["tracking"] is False and arrived["arrived_at_branch"] is True

    # Limpiar coordenadas o tener legado erróneo (27.4858,-99.5075) con domicilio default usa 27.48149,-99.5191
    store["settings"][0]["branch_lat"] = 27.4858
    store["settings"][0]["branch_lng"] = -99.5075
    fixed_branch = client.get("/api/driver-locations", headers=admin_h).json()["branch"]
    assert abs(fixed_branch["lat"] - 27.48149) < 1e-4
    assert abs(fixed_branch["lng"] - (-99.5191)) < 1e-4

    # Enviar branch_lat/lng vacíos limpia coordenadas personalizadas previas
    client.put("/api/settings", headers=admin_h, json={"branch_lat": 27.5005, "branch_lng": -99.5150})
    cleared = client.put("/api/settings", headers=admin_h, json={"branch_lat": None, "branch_lng": None}).json()
    assert abs(cleared["branch_lat"] - 27.48149) < 1e-4

    # Campos extendidos de solicitud de crédito
    cust = client.post(
        "/api/customers",
        headers=admin_h,
        json={
            "name": "María López",
            "phone": "8671112233",
            "email": "maria@correo.mx",
            "spouse_name": "Carlos Ruiz",
            "personal_refs": [{"name": "Ana", "address": "Centro", "phone": "8672223344", "relation": "Hermana"}],
            "commercial_refs": [{"company": "Mueblería Norte", "client_time": "2 años", "active_account": "Sí", "paid_account": "No", "authorized_amount": "15000"}],
        },
    ).json()
    assert cust["email"] == "maria@correo.mx"
    assert cust["spouse_name"] == "Carlos Ruiz"
    assert len(cust["personal_refs"]) == 1 and len(cust["commercial_refs"]) == 1


def test_deduccion_descuento_contado_20_porciento_y_groq_fallback(monkeypatch):
    store, client, admin_h, _, cust, _ = _setup_sale_for_returns(monkeypatch)
    customer_id = cust["id"]
    # Producto sin costo expuesto pero margen > 20%: deduce 20% de descuento contado
    prod_ok = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "DESC-20", "name": "Sofá Elegante", "cost": 6000, "price_cash": 10000, "price_credit": 12000, "min_stock": 0},
    ).json()
    client.post(f"/api/products/{prod_ok['id']}/adjust", headers=admin_h, json={"qty": 5, "reason": "compra"})
    # Producto con margen ajustado (solo 10%)
    prod_low = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "DESC-10", "name": "Banco Básico", "cost": 900, "price_cash": 1000, "price_credit": 1200, "min_stock": 0},
    ).json()
    client.post(f"/api/products/{prod_low['id']}/adjust", headers=admin_h, json={"qty": 5, "reason": "compra"})

    seller = client.post(
        "/api/users",
        headers=admin_h,
        json={"username": "vend_desc", "name": "Vendedor", "password": "Password1!", "role": "vendedor"},
    ).json()
    assert seller.get("id")
    vend_tok = client.post("/api/login", json={"username": "vend_desc", "password": "Password1!"}).json()["token"]
    vend_h = {"Authorization": f"Bearer {vend_tok}"}

    prods = {p["id"]: p for p in client.get("/api/products", headers=vend_h).json()}
    assert prods[prod_ok["id"]]["max_cash_discount_pct"] == 20.0
    assert prods[prod_ok["id"]]["cash_discount_eligible"] is True
    assert "cost" not in prods[prod_ok["id"]]
    assert prods[prod_low["id"]]["max_cash_discount_pct"] == 10.0

    # Contado con 20% de descuento ($2,000) permitido para vendedor
    ok_cash = client.post(
        "/api/sales",
        headers=vend_h,
        json={
            "customer_id": customer_id,
            "type": "contado",
            "method": "efectivo",
            "discount": 2000,
            "items": [{"product_id": prod_ok["id"], "qty": 1}],
        },
    )
    assert ok_cash.status_code == 200
    ok_detail = client.get(f"/api/sales/{ok_cash.json()['id']}", headers=vend_h).json()
    assert ok_detail["total"] == 8000

    # Crédito con 20% rechazado para vendedor
    bad_credit = client.post(
        "/api/sales",
        headers=vend_h,
        json={
            "customer_id": customer_id,
            "type": "credito",
            "method": "efectivo",
            "discount": 2400,
            "down_payment": 1000,
            "num_payments": 6,
            "frequency": "quincenal",
            "items": [{"product_id": prod_ok["id"], "qty": 1}],
        },
    )
    assert bad_credit.status_code == 400

    # Verificar fallback dinámico de Groq cuando un modelo no existe o no tiene acceso
    from app.routes import ai as ai_mod

    seen_models: list[str] = []

    async def fake_oai(_client, *, url, api_key, label, model, content_oai, want_json, allow_json_format):
        seen_models.append(model)
        if model == "llama-3.1-8b-instant":
            return False, "The model `llama-3.1-8b-instant` does not exist or you do not have access to it."
        if model == "dyn-groq-ok":
            return True, "OK"
        return False, "Model not found"

    async def fake_groq_models(*_a, **_kw):
        return ["dyn-groq-ok"]

    import asyncio

    monkeypatch.setattr(ai_mod, "_call_openai_compat", fake_oai)
    monkeypatch.setattr(ai_mod, "_groq_available_models", fake_groq_models)
    res = asyncio.run(
        ai_mod._call_single_provider(
            {"provider": "groq", "apiKey": "gsk_test", "model": "llama-3.1-8b-instant", "label": "Groq"},
            prompt="hola",
            image_data_urls=[],
            want_json=False,
        )
    )
    assert res == "OK" and "dyn-groq-ok" in seen_models


def test_licencias_multiuso_independiente_pc_y_movil(monkeypatch):
    store = _install_fake_db(monkeypatch, seed_license=False)
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "generador-licencias"))
    import generate_token

    client = _make_client()
    pc1 = "NF-1111-1111-1111-1111"
    pc2 = "NF-2222-2222-2222-2222"
    pc3 = "NF-3333-3333-3333-3333"
    mob1 = "NF-AAAA-0000-0000-0001"
    mob2 = "NF-AAAA-0000-0000-0002"
    mob3 = "NF-AAAA-0000-0000-0003"

    lic_id = len(store.setdefault("licenses", [])) + 1
    issued = generate_token.build_token(
        pc1,
        "anio",
        computers_count=2,
        mobile_uses=2,
        save=False,
        token_id=lic_id,
    )
    tok = issued["token"]
    store["licenses"].append(
        {
            "_id": lic_id,
            "token_id": lic_id,
            "device_code": pc1,
            "plan_id": "anio",
            "expires_at": issued["expires_at"],
            "computers_count": 2,
            "web_max_uses": 2,
            "mobile_max_uses": 2,
            "max_uses": 2,
            "allowed_slots": ["web", "mobile"],
            "used_slots": [],
            "used_web_devices": [],
            "used_mobile_devices": [],
            "revoked": False,
        }
    )

    # 2 computadoras distintas permitidas; la 3ra se bloquea
    r_pc1 = client.post("/api/license/activate", json={"token": tok, "slot": "web", "device_code": pc1})
    r_pc2 = client.post("/api/license/activate", json={"token": tok, "slot": "web", "device_code": pc2})
    r_pc3 = client.post("/api/license/activate", json={"token": tok, "slot": "web", "device_code": pc3})
    assert r_pc1.status_code == 200 and r_pc1.json()["web_uses"] == 1
    assert r_pc2.status_code == 200 and r_pc2.json()["web_uses"] == 2
    assert r_pc3.status_code == 400

    # En móvil NO necesita coincidir con pc1; acepta 2 dispositivos móviles y bloquea el 3ro
    r_m1 = client.post("/api/license/activate", json={"token": tok, "slot": "mobile", "device_code": mob1})
    r_m2 = client.post("/api/license/activate", json={"token": tok, "slot": "mobile", "device_code": mob2})
    r_m3 = client.post("/api/license/activate", json={"token": tok, "slot": "mobile", "device_code": mob3})
    assert r_m1.status_code == 200 and r_m1.json()["mobile_uses"] == 1
    assert r_m2.status_code == 200 and r_m2.json()["mobile_uses"] == 2
    assert r_m3.status_code == 400

    # Validar precios con/sin implementación, descuento, normalización y verificación HMAC en generador
    renewal = generate_token.build_token(
        "nf1111222233334444",
        "mes",
        computers_count=2,
        mobile_uses=3,
        include_implementation=False,
        discount_amount=500,
        customer="Mueblería Central",
        save=False,
        token_id=99,
    )
    assert renewal["device_code"] == "NF-1111-2222-3333-4444"
    assert renewal["total_price"] == generate_token.MONTHLY_RENT + generate_token.EXTRA_COMPUTER_PRICE - 500
    assert "Mueblería Central" in renewal["delivery_message"]
    decoded = generate_token.verify_token(renewal["token"])
    assert decoded["valid"] is True and decoded["payload"]["mobile_max_uses"] == 3


def test_offline_token_auto_registers_and_plans_expose_renewal_price(monkeypatch):
    store = _install_fake_db(monkeypatch, seed_license=False)
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "generador-licencias"))
    import generate_token

    client = _make_client()
    plans_res = client.get("/api/license/plans")
    assert plans_res.status_code == 200
    plans = {p["id"]: p for p in plans_res.json()["plans"]}
    assert plans["mes"]["price"] == 12097
    assert plans["mes"]["renewal_price"] == 4597
    assert plans["anio"]["renewal_price"] == 51664

    pc = "NF-AAAA-BBBB-CCCC-DDDD"
    offline = generate_token.build_token(
        pc,
        "trimestre",
        computers_count=2,
        mobile_uses=1,
        include_implementation=False,
        save=False,
        token_id=0,
    )
    assert len(store.get("licenses", [])) == 0

    # Pegar token con saltos de línea o espacios (como desde WhatsApp) también activa sin error
    wrapped = f"  {offline['token'][:20]}\n{offline['token'][20:]}  "
    act_web = client.post("/api/license/activate", json={"token": wrapped, "slot": "web", "device_code": pc})
    assert act_web.status_code == 200
    assert act_web.json()["activated"] is True
    assert act_web.json()["web_uses"] == 1
    assert len(store.get("licenses", [])) == 1

    # Ahora revocamos esa licencia auto-registrada y validamos que bloquee un segundo dispositivo
    store["licenses"][0]["revoked"] = True
    act_blocked = client.post(
        "/api/license/activate",
        json={"token": offline["token"], "slot": "mobile", "device_code": "NF-9999-8888-7777-6666"},
    )
    assert act_blocked.status_code == 400


def test_tutorial_sandbox_autocreates_product_and_supplier_and_cleans_all(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    # En base vacía, iniciar guía crea cliente, proveedor y mueble temporal con stock
    tut = client.post("/api/tutorial/session/start", headers=h).json()
    assert tut["customer_id"] > 0
    assert tut["supplier_id"] > 0
    assert tut["product_id"] > 0
    assert len(store.get("products", [])) == 1
    assert len(store.get("suppliers", [])) == 1
    assert len(store.get("customers", [])) == 1

    # Limpiar incluso sin pasar session_id elimina todo lo creado en la sesión activa
    clean = client.post("/api/tutorial/session/cleanup", headers=h, json={}).json()
    assert clean["cleaned"] is True
    assert len(store.get("products", [])) == 0
    assert len(store.get("suppliers", [])) == 0
    assert len(store.get("customers", [])) == 0
    assert len(store.get("movements", [])) == 0


def test_phase1_ai_actions_rbac_replay_and_adjust_stock(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    admin_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'admin', 'password': 'secreto123'}).json()['token']}"}

    client.post("/api/users", headers=admin_h, json={"username": "vend_ai", "name": "Vend AI", "password": "Password1!", "role": "vendedor"})
    vend_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'vend_ai', 'password': 'Password1!'}).json()['token']}"}
    prod = client.post("/api/products", headers=admin_h, json={"sku": "AI-STK-1", "name": "Mesa AI", "cost": 1000, "price_cash": 2000, "price_credit": 2200, "min_stock": 1}).json()
    cust = client.post("/api/customers", headers=vend_h, json={"name": "Sin Credito", "phone": "8675559999"}).json()

    # 1) Vendedor NO puede aprobar crédito vía update_customer ni create_customer del asistente
    esc_upd = client.post(
        "/api/ai/assistant",
        headers=vend_h,
        json={"question": "Modificar cliente\nBuscar: Sin Credito\nDirección: Calle Nueva 1\nCrédito: 25000"},
    ).json()
    if esc_upd.get("pending_action"):
        res_conf = client.post(
            "/api/ai/assistant/confirm",
            headers=vend_h,
            json={"confirmed": True, "action_token": esc_upd["pending_action"]["action_token"]},
        )
        assert res_conf.status_code in (400, 403) or res_conf.json().get("result", {}).get("credit_approved") is not True
    cust_after = next(c for c in store["customers"] if c["_id"] == cust["id"])
    assert not cust_after.get("credit_approved")
    assert float(cust_after.get("credit_limit") or 0) == 0.0

    # 2) Replay attack en AIA1: el mismo token NO puede ejecutarse dos veces
    exp_act = client.post(
        "/api/ai/assistant",
        headers=admin_h,
        json={"question": "Registrar gasto de 350 por flete local en efectivo"},
    ).json()
    # Si el LLM está offline, probamos directamente con sign_action
    from app.routes.ai_actions import sign_action
    tok = (exp_act.get("pending_action") or {}).get("action_token") or sign_action(
        {"type": "create_expense", "label": "Registro de gasto", "summary": "Flete", "confirm_message": "ok", "payload": {"concept": "Flete", "amount": 350.0, "method": "efectivo"}},
        {"id": 1, "role": "admin"},
    )
    first_use = client.post("/api/ai/assistant/confirm", headers=admin_h, json={"confirmed": True, "action_token": tok})
    assert first_use.status_code == 200
    replay_use = client.post("/api/ai/assistant/confirm", headers=admin_h, json={"confirmed": True, "action_token": tok})
    assert replay_use.status_code == 400

    # 3) adjust_stock desde asistente debe funcionar (antes crasheaba con TypeError por falta de session)
    stk_res = client.post(
        "/api/ai/assistant",
        headers=admin_h,
        json={"question": "Ajustar stock\nProducto: AI-STK-1\nCantidad: +4\nMotivo: Ingreso inicial"},
    ).json()
    assert stk_res.get("pending_action") is not None
    stk_conf = client.post(
        "/api/ai/assistant/confirm",
        headers=admin_h,
        json={"confirmed": True, "action_token": stk_res["pending_action"]["action_token"]},
    )
    assert stk_conf.status_code == 200
    assert stk_conf.json()["result"]["stock"] == 4


def test_phase1_cash_closing_immutability_and_return_rbac_commission(monkeypatch):
    store, client, admin_h, prod, cust, sale = _setup_sale_for_returns(monkeypatch)
    # Crear vendedor y cobrador para probar permisos de devolución con reembolso
    client.post("/api/users", headers=admin_h, json={"username": "vend_ret", "name": "Vendedor Comision", "password": "Password1!", "role": "vendedor", "commission_pct": 10})
    vend_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'vend_ret', 'password': 'Password1!'}).json()['token']}"}

    # Vendedor registra venta de 2 piezas ($18,000, comisión 10% = $1,800) y 1 pieza se entrega
    s2 = client.post(
        "/api/sales",
        headers=vend_h,
        json={"customer_id": cust["id"], "type": "credito", "items": [{"product_id": prod["id"], "qty": 2}], "down_payment": 4000, "num_payments": 2, "frequency": "mensual"},
    ).json()
    s2_detail = client.get(f"/api/sales/{s2['id']}", headers=admin_h).json()
    item_id = s2_detail["items"][0]["id"]
    d = client.post("/api/deliveries", headers=admin_h, json={"sale_id": s2["id"], "scheduled_date": today(), "items": [{"sale_item_id": item_id, "qty": 1}]}).json()
    assert client.post(f"/api/deliveries/{d['id']}/status", headers=admin_h, json={"status": "entregada", "received_by": cust["name"], "signature": PHOTO}).status_code == 200

    # Vendedor NO puede autorizar reembolso en efectivo (refund > 0) -> 403
    bad_ref = client.post(
        f"/api/sales/{s2['id']}/return",
        headers=vend_h,
        json={"sale_item_id": item_id, "qty": 1, "reason": "Defecto", "condition": "vendible", "proof_photo": PHOTO, "refund": 500, "method": "efectivo"},
    )
    assert bad_ref.status_code == 403

    # Vendedor SÍ puede devolver físicamente sin reembolso (refund=0), y comisión se recalcula de $1,800 a $900
    ok_phys = client.post(
        f"/api/sales/{s2['id']}/return",
        headers=vend_h,
        json={"sale_item_id": item_id, "qty": 1, "reason": "Cambio", "condition": "vendible", "proof_photo": PHOTO, "refund": 0},
    )
    assert ok_phys.status_code == 200
    s2_after = client.get(f"/api/sales/{s2['id']}", headers=admin_h).json()
    assert s2_after["total"] == 9000
    assert s2_after["commission"] == 900

    # Cerrar caja del día -> no deben permitirse egresos, abonos ni anular pagos de ese día
    cash = client.get("/api/cash", headers=admin_h).json()
    expected = cash["expected"]
    assert client.post("/api/cash/close", headers=admin_h, json={"counted": expected, "expected_confirm": expected, "confirm_counted": expected}).status_code == 200

    assert client.post("/api/expenses", headers=admin_h, json={"concept": "Tardio", "amount": 100, "method": "efectivo"}).status_code >= 400
    assert client.post(f"/api/sales/{s2['id']}/payments", headers=admin_h, json={"amount": 100, "method": "efectivo"}).status_code >= 400
    last_payment_id = s2_detail["payments"][0]["id"]
    assert client.post(f"/api/payments/{last_payment_id}/void", headers=admin_h, json={"reason": "Intento post corte"}).status_code >= 400


def test_phase1_tutorial_isolation_and_full_cleanup(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    admin_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'admin', 'password': 'secreto123'}).json()['token']}"}

    # Producto real con costo 5000 y stock 2
    real_prod = client.post("/api/products", headers=admin_h, json={"sku": "REAL-1", "name": "Real Sofa", "cost": 5000, "price_cash": 9000, "price_credit": 10000, "min_stock": 1}).json()
    client.post(f"/api/products/{real_prod['id']}/adjust", headers=admin_h, json={"qty": 2, "reason": "real"})

    # Sesión de práctica debe crear su PROPIO producto y no usar real_prod ni contaminar caja real
    tut = client.post("/api/tutorial/session/start", headers=admin_h).json()
    assert tut["product_id"] != real_prod["id"]
    tut_sale = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": tut["customer_id"], "type": "contado", "method": "efectivo", "items": [{"product_id": tut["product_id"], "qty": 1}], "tutorial_session_id": tut["id"]},
    ).json()

    # Caja real debe seguir en 0 mientras el tutorial está activo
    assert client.get("/api/cash", headers=admin_h).json()["expected"] == 0

    # Cancelar venta de tutorial con reembolso -> tras limpiar sesión NO debe quedar gasto huérfano ni mutar real_prod
    assert client.post(f"/api/sales/{tut_sale['id']}/cancel", headers=admin_h, json={"reason": "Prueba", "refund": 1000, "method": "efectivo"}).status_code == 200
    assert client.post("/api/tutorial/session/cleanup", headers=admin_h, json={"session_id": tut["id"]}).status_code == 200
    assert len(store.get("expenses", [])) == 0
    assert len(store.get("sales", [])) == 0
    assert next(p for p in store["products"] if p["_id"] == real_prod["id"])["stock"] == 2


def test_phase1_quote_conversion_preserves_price_and_rejects_expired(monkeypatch):
    store, client, admin_h, prod, cust, _ = _setup_sale_for_returns(monkeypatch)
    # Cotización con precio contado 9000 / crédito 9000
    quote = client.post("/api/quotes", headers=admin_h, json={"customer_id": cust["id"], "items": [{"product_id": prod["id"], "qty": 1}]}).json()
    assert quote["total_cash"] == 9000

    # Sube precio de catálogo después de cotizar
    assert client.patch(f"/api/products/{prod['id']}/price", headers=admin_h, json={"price_cash": 12500, "price_credit": 14000}).status_code == 200

    # Convertir cotización respeta precio cotizado (9000) y la marca convertida
    conv = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": cust["id"], "type": "contado", "method": "efectivo", "quote_id": quote["id"], "items": [{"product_id": prod["id"], "qty": 1}]},
    )
    assert conv.status_code == 200
    detail = client.get(f"/api/sales/{conv.json()['id']}", headers=admin_h).json()
    assert detail["total"] == 9000

    # No permite reconvertir la misma cotización ni convertir una vencida
    assert client.post("/api/sales", headers=admin_h, json={"customer_id": cust["id"], "type": "contado", "quote_id": quote["id"], "items": [{"product_id": prod["id"], "qty": 1}]}).status_code == 400
    expired_q = client.post("/api/quotes", headers=admin_h, json={"customer_id": cust["id"], "items": [{"product_id": prod["id"], "qty": 1}]}).json()
    next(q for q in store["quotes"] if q["_id"] == expired_q["id"])["valid_until"] = "2020-01-01"
    assert client.post("/api/sales", headers=admin_h, json={"customer_id": cust["id"], "type": "contado", "quote_id": expired_q["id"], "items": [{"product_id": prod["id"], "qty": 1}]}).status_code == 400


def test_phase1_license_enforcement_blocks_revoked_or_unlicensed(monkeypatch):
    store = _install_fake_db(monkeypatch, seed_license=False)
    client = _make_client()
    tok = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    admin_h = {"Authorization": f"Bearer {tok}"}

    # Sin licencia activada, endpoints de negocio deben bloquearse (403)
    assert client.get("/api/products", headers=admin_h).status_code == 403
    assert client.get("/api/license/device").status_code == 200

    # Activar licencia en un equipo y consultar enviando X-Device-Code + X-License-Slot
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "generador-licencias"))
    import generate_token

    pc = "NF-DEAD-BEEF-CAFE-0001"
    issued = generate_token.build_token(pc, "mes", save=False, token_id=501)
    assert client.post("/api/license/activate", json={"token": issued["token"], "slot": "web", "device_code": pc}).status_code == 200

    licensed_h = {**admin_h, "X-Device-Code": pc, "X-License-Slot": "web"}
    assert client.get("/api/products", headers=licensed_h).status_code == 200

    # Revocar licencia en BD -> vuelve a bloquear con 403 inmediatamente
    store["licenses"][0]["revoked"] = True
    assert client.get("/api/products", headers=licensed_h).status_code == 403


def test_phase2_partial_puts_settings_discounts_rbac_and_roles(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    admin_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'admin', 'password': 'secreto123'}).json()['token']}"}

    # 1) PUT /products parcial preserva cost, min_stock, spec_3d, etc.
    p = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "PRT-1", "name": "Original", "cost": 950, "price_cash": 1000, "price_credit": 1200, "min_stock": 3, "color": "Nogal"},
    ).json()
    assert client.put(f"/api/products/{p['id']}", headers=admin_h, json={"name": "Renombrado"}).status_code == 200
    p_after = next(x for x in store["products"] if x["_id"] == p["id"])
    assert p_after["name"] == "Renombrado"
    assert p_after["cost"] == 950 and p_after["min_stock"] == 3 and p_after["sku"] == "PRT-1"

    # 2) PUT /customers parcial preserva name/phone/neighborhood
    c = client.post("/api/customers", headers=admin_h, json={"name": "Cliente Parcial", "phone": "8671230000", "neighborhood": "Centro"}).json()
    assert client.put(f"/api/customers/{c['id']}", headers=admin_h, json={"address": "Nueva 123"}).status_code == 200
    c_after = next(x for x in store["customers"] if x["_id"] == c["id"])
    assert c_after["address"] == "Nueva 123" and c_after["neighborhood"] == "Centro" and c_after["name"] == "Cliente Parcial"

    # 3) Settings: 0 en seller_max_discount_pct NO se convierte en 10; quote_valid_days se respeta
    assert client.put("/api/settings", headers=admin_h, json={"seller_max_discount_pct": 0, "quote_valid_days": 7}).status_code == 200
    assert client.get("/api/settings", headers=admin_h).json()["seller_max_discount_pct"] == 0
    q = client.post("/api/quotes", headers=admin_h, json={"customer_id": c["id"], "items": [{"product_id": p["id"], "qty": 1}]}).json()
    assert q["valid_until"] == add_days(today(), 7)

    # 4) Descuento contado nunca debajo del costo para vendedor (cost 950, price 1000 -> máx 50, rechaza 100)
    assert client.post("/api/users", headers=admin_h, json={"username": "vend_p2", "name": "Vend P2", "password": "Password1!", "role": "vendedor"}).status_code == 200
    assert client.post("/api/users", headers=admin_h, json={"username": "cob_p2", "name": "Cobrador P2", "password": "Password1!", "role": "cobrador"}).status_code == 200
    assert client.post("/api/users", headers=admin_h, json={"username": "bod_p2", "name": "Bodega P2", "password": "Password1!", "role": "bodega"}).status_code == 200
    assert client.post("/api/users", headers=admin_h, json={"username": "rep_p2", "name": "Repartidor P2", "password": "Password1!", "role": "repartidor"}).status_code == 200

    vend_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'vend_p2', 'password': 'Password1!'}).json()['token']}"}
    bod_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'bod_p2', 'password': 'Password1!'}).json()['token']}"}
    rep_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'rep_p2', 'password': 'Password1!'}).json()['token']}"}

    assert client.post("/api/sales", headers=vend_h, json={"customer_id": c["id"], "type": "contado", "discount": 100, "items": [{"product_id": p["id"], "qty": 1}]}).status_code == 400
    ok_sale = client.post("/api/sales", headers=vend_h, json={"customer_id": c["id"], "type": "contado", "discount": 50, "items": [{"product_id": p["id"], "qty": 1}]})
    assert ok_sale.status_code == 200

    # 5) PII & AI isolation por rol
    client.put(f"/api/customers/{c['id']}/credit", headers=admin_h, json={"id_checked": True, "credit_approved": True, "credit_limit": 5000, "curp": "CURP123", "ine_folio": "INE123", "email": "privado@test.mx", "spouse_name": "Esposo"})
    bod_sale = client.get(f"/api/sales/{ok_sale.json()['id']}", headers=bod_h).json()
    assert "curp" not in bod_sale.get("customerData", {})
    assert "ine_folio" not in bod_sale.get("customerData", {})
    assert "email" not in client.get(f"/api/customers/{c['id']}/summary", headers=vend_h).json()["customer"]
    assert "ai_providers_status" not in client.get("/api/settings", headers=rep_h).json()

    ai_rep = client.post("/api/ai/assistant", headers=rep_h, json={"question": "hola"}).json()
    assert "total_ventas_hoy" not in ai_rep.get("context", {})
    assert "por_cobrar" not in ai_rep.get("context", {})

    # 6) reload_env no borra variables del entorno del sistema
    from app.db import reload_env
    monkeypatch.setenv("OPENAI_API_KEY", "sk-system-preserved")
    reload_env()
    assert os.environ.get("OPENAI_API_KEY") == "sk-system-preserved"

    # 7) /license/device no expone customer sin autenticar
    dev_unauth = client.get("/api/license/device", params={"device_code": "NF-TEST-0000-0000-0001"}).json()
    assert dev_unauth.get("customer") is None


def test_phase3_backend_medium_fixes(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    admin_token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    admin_h = {"Authorization": f"Bearer {admin_token}"}

    # Decimal rounding precision in cents()
    from app.util import cents
    assert cents(1.005) == 101
    assert cents(19.995) == 2000
    assert cents("10.075") == 1008

    # Create users for ownership/RBAC checks
    assert client.post("/api/users", headers=admin_h, json={"username": "rep_a", "name": "Repartidor A", "password": "Password1!", "role": "repartidor"}).status_code == 200
    assert client.post("/api/users", headers=admin_h, json={"username": "rep_b", "name": "Repartidor B", "password": "Password1!", "role": "repartidor"}).status_code == 200
    assert client.post("/api/users", headers=admin_h, json={"username": "cob_p3", "name": "Cobrador P3", "password": "Password1!", "role": "cobrador"}).status_code == 200

    rep_a_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'rep_a', 'password': 'Password1!'}).json()['token']}"}
    rep_b_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'rep_b', 'password': 'Password1!'}).json()['token']}"}
    cob_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'cob_p3', 'password': 'Password1!'}).json()['token']}"}

    # Unificar criterio de stock bajo (available <= min_stock cuando min_stock > 0)
    prod = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "LOW-3", "name": "Mueble Stock Unificado", "cost": 1000, "price_cash": 2000, "price_credit": 2400, "min_stock": 1},
    ).json()
    client.post(f"/api/products/{prod['id']}/adjust", headers=admin_h, json={"qty": 2, "reason": "Carga inicial"})
    cust = client.post("/api/customers", headers=admin_h, json={"name": "Ana", "phone": "8671110000"}).json()

    # Venta de 1 unidad pendiente de entrega -> stock=2, reserved=1, available=1 == min_stock(1) -> stock bajo
    s1 = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": cust["id"], "type": "contado", "items": [{"product_id": prod["id"], "qty": 1}]},
    ).json()
    assert client.get("/api/alerts", headers=admin_h).json()["low_stock_count"] == 1
    assert len(client.get("/api/dashboard", headers=admin_h).json()["low_stock"]) == 1
    assert len(client.post("/api/ai/assistant", headers=admin_h, json={"question": "resumen"}).json()["context"]["stock_bajo"]) == 1

    # Venta contado de 2 piezas de $1,000 (total 2000): devolver 1 con reembolso > valor devuelto (1200 > 1000) falla
    p2 = client.post(
        "/api/products",
        headers=admin_h,
        json={"sku": "RET-C3", "name": "Silla Contado", "cost": 500, "price_cash": 1000, "price_credit": 1200, "min_stock": 0},
    ).json()
    client.post(f"/api/products/{p2['id']}/adjust", headers=admin_h, json={"qty": 5, "reason": "Stock"})
    s_cont = client.post(
        "/api/sales",
        headers=admin_h,
        json={"customer_id": cust["id"], "type": "contado", "items": [{"product_id": p2["id"], "qty": 2}]},
    ).json()
    s1_detail = client.get(f"/api/sales/{s1['id']}", headers=admin_h).json()
    s_cont_detail = client.get(f"/api/sales/{s_cont['id']}", headers=admin_h).json()
    rep_b_id = next(u["_id"] for u in store["users"] if u["username"] == "rep_b")
    deliv = client.post(
        "/api/deliveries",
        headers=admin_h,
        json={
            "sale_id": s_cont["id"],
            "scheduled_date": today(),
            "driver_id": rep_b_id,
            "lat": 27.5,
            "lng": -99.5,
            "items": [{"sale_item_id": s_cont_detail["items"][0]["id"], "qty": 2}],
        },
    ).json()
    did = deliv["id"]

    # Repartidor A NO puede operar ready/checklist/assign-trip sobre entrega de Repartidor B
    assert client.post(f"/api/deliveries/{did}/ready", headers=rep_a_h, json={"ready": True}).status_code == 403
    assert client.get(f"/api/deliveries/{did}/checklist", headers=rep_a_h).status_code == 403
    assert client.post(
        f"/api/deliveries/{did}/checklist",
        headers=rep_a_h,
        json={"items": [], "confirmed": False},
    ).status_code == 403
    assert client.post("/api/deliveries/assign-trip", headers=rep_a_h, json={"delivery_ids": [did], "trip_no": 2}).status_code == 403

    # Repartidor B sí confirma checklist y asigna trip_no=2 -> /delivery-routes respeta trip_no=2
    chk = client.get(f"/api/deliveries/{did}/checklist", headers=rep_b_h).json()
    assert client.post(
        f"/api/deliveries/{did}/checklist",
        headers=rep_b_h,
        json={"items": [{"key": i["key"], "qty_checked": i["qty_expected"]} for i in chk["items"]], "confirmed": True},
    ).status_code == 200
    assert client.post("/api/deliveries/assign-trip", headers=rep_b_h, json={"delivery_ids": [did], "trip_no": 2}).status_code == 200
    routes = client.get("/api/delivery-routes", headers=admin_h, params={"date": today()}).json()
    assert routes["trips"][0]["trip_no"] == 2

    # Entregar con pago reportado y verificar que cobrador puede descartarlo (200)
    png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    assert client.post(f"/api/deliveries/{did}/status", headers=rep_b_h, json={"status": "en_ruta"}).status_code == 200
    assert client.post(
        f"/api/deliveries/{did}/status",
        headers=rep_b_h,
        json={"status": "entregada", "received_by": "Ana", "signature": png, "paid": False},
    ).status_code == 200

    # Devolución en contado con reembolso > valor devuelto (1200 > 1000) debe rechazarse
    bad_ret = client.post(
        f"/api/sales/{s_cont['id']}/return",
        headers=admin_h,
        json={"sale_item_id": s_cont_detail["items"][0]["id"], "qty": 1, "condition": "vendible", "reason": "Defecto", "proof_photo": png, "refund": 1200},
    )
    assert bad_ret.status_code == 400

    # Asistente IA: Buscar vs Nombre al modificar cliente permite renombrar sin perder objetivo
    ask = client.post("/api/ai/assistant", headers=admin_h, json={"question": "Modificar cliente\nBuscar: Ana\nNombre: Ana Maria"})
    assert ask.status_code == 200
    pending = ask.json().get("pending_action")
    assert pending and pending["payload"].get("search_name") == "Ana" and pending["payload"].get("name") == "Ana Maria"
    exec_res = client.post(
        "/api/ai/assistant/confirm",
        headers=admin_h,
        json={"action_token": pending["action_token"], "confirmed": True},
    )
    assert exec_res.status_code == 200
    assert any(c.get("name") == "Ana Maria" for c in store["customers"])

    # Cambio de contraseña revoca JWT anterior inmediatamente (token_version)
    assert client.put("/api/auth/password", headers=rep_b_h, json={"current_password": "Password1!", "new_password": "Password2!"}).status_code == 200
    assert client.get("/api/products", headers=rep_b_h).status_code == 401
    new_rep_b_h = {"Authorization": f"Bearer {client.post('/api/login', json={'username': 'rep_b', 'password': 'Password2!'}).json()['token']}"}
    assert client.get("/api/products", headers=new_rep_b_h).status_code == 200

    # Desactivar cobrador o usuario + dismiss pending payment por cobrador
    deliv2 = client.post(
        "/api/deliveries",
        headers=admin_h,
        json={"sale_id": s1["id"], "scheduled_date": today(), "driver_id": rep_b_id, "items": [{"sale_item_id": s1_detail["items"][0]["id"], "qty": 1}]},
    ).json()
    chk2 = client.get(f"/api/deliveries/{deliv2['id']}/checklist", headers=rep_b_h if False else new_rep_b_h).json()
    client.post(f"/api/deliveries/{deliv2['id']}/checklist", headers=new_rep_b_h, json={"items": [{"key": i["key"], "qty_checked": i["qty_expected"]} for i in chk2["items"]], "confirmed": True})
    client.post(f"/api/deliveries/{deliv2['id']}/status", headers=new_rep_b_h, json={"status": "en_ruta"})
    # Simular pago pendiente directo en entrega para probar dismiss de cobrador
    store["deliveries"][-1]["status"] = "entregada"
    store["deliveries"][-1]["paid_reported"] = True
    store["deliveries"][-1]["reported_amount"] = 100
    assert client.post(f"/api/pending-payments/{deliv2['id']}/dismiss", headers=cob_h, json={"reason": "No procedió"}).status_code == 200

    # legacy ai_api_key solo se asocia a gemini, no a groq
    from app.routes.ai import _provider_candidates
    store["settings"] = [{"_id": 1, "ai_provider": "groq", "ai_api_key": "AIza-legacy-gemini-only", "ai_keys": {}}]
    cands = _provider_candidates(False, only_provider="groq")
    assert all(c["apiKey"] != "AIza-legacy-gemini-only" for c in cands)

    # Generador de licencias: mobile-only no cobra PCs extra, redacta errores Mongo y conserva slots al renovar
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "generador-licencias"))
    import generate_token

    mob_only = generate_token.build_token(
        "NF-1111-2222-3333-4444",
        "mes",
        allowed_slots=["mobile"],
        computers_count=4,
        mobile_uses=2,
        include_implementation=False,
        save=False,
    )
    assert mob_only["extra_computers_cost"] == 0
    assert mob_only["web_max_uses"] == 0 and mob_only["mobile_max_uses"] == 2
    assert generate_token.verify_token(mob_only["token"])["valid"] is True

    monkeypatch.setenv("MONGO_URL", "mongodb://invalid-secret-uri:27017")
    monkeypatch.setattr(generate_token, "_mongo_client_and_db", lambda: (_ for _ in ()).throw(RuntimeError("mongodb://user:pass@secret-host")))
    hstat = generate_token.health_status()
    assert hstat["mongo_connected"] is False and "secret-host" not in str(hstat.get("mongo_error") or "")

    # Ola 1 IMP-18: Token trial ($0, 7 días) limitado a 1 activación por device_code
    trial1 = generate_token.build_token("NF-AAAA-BBBB-CCCC-0001", "trial", save=False)
    assert trial1["total_price"] == 0
    res_t1 = client.post(
        "/api/license/activate",
        json={"token": trial1["token"], "slot": "web", "device_code": "NF-AAAA-BBBB-CCCC-0001"},
    )
    assert res_t1.status_code == 200 and res_t1.json()["activated"] is True

    trial2 = generate_token.build_token("NF-AAAA-BBBB-CCCC-0001", "trial", expires_at=add_days(today(), 14), save=False)
    res_t2 = client.post(
        "/api/license/activate",
        json={"token": trial2["token"], "slot": "web", "device_code": "NF-AAAA-BBBB-CCCC-0001"},
    )
    assert res_t2.status_code == 400
    assert "prueba gratuita" in res_t2.json()["error"].lower()


def test_ola2a_moratorio_promesas_apartado_y_reestructuracion(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    # Producto con 3 piezas
    prod = client.post(
        "/api/products",
        headers=h,
        json={"sku": "OLA2-SOF", "name": "Sofá OLA2", "price_cash": 6000, "price_credit": 7200, "cost": 3000},
    ).json()
    assert client.post(f"/api/products/{prod['id']}/adjust", headers=h, json={"qty": 3, "reason": "Carga inicial"}).status_code == 200
    cust = client.post(
        "/api/customers",
        headers=h,
        json={"name": "María Promesa", "phone": "8671112233"},
    ).json()
    assert client.put(
        f"/api/customers/{cust['id']}/credit",
        headers=h,
        json={"id_checked": True, "credit_approved": True, "credit_limit": 20000},
    ).status_code == 200
    cust_cash_only = client.post(
        "/api/customers",
        headers=h,
        json={"name": "Juan Apartado", "phone": "8674445566"},
    ).json()

    # 1. Apartado sin crédito aprobado: reserva stock (3 -> available 2) y bloquea entregas hasta convertir
    apartado = client.post(
        "/api/sales",
        headers=h,
        json={
            "customer_id": cust_cash_only["id"],
            "type": "apartado",
            "down_payment": 1500,
            "method": "efectivo",
            "items": [{"product_id": prod["id"], "qty": 1}],
        },
    )
    assert apartado.status_code == 200
    ap_id = apartado.json()["id"]
    ap_detail = client.get(f"/api/sales/{ap_id}", headers=h).json()
    assert ap_detail["status"] == "apartado"
    assert ap_detail["balance"] == 4500

    p_after = client.get(f"/api/products", headers=h).json()
    target_p = next(p for p in p_after if p["id"] == prod["id"])
    assert target_p["reserved"] == 1 and target_p["available"] == 2

    # Entrega bloqueada mientras siga apartado
    bad_del = client.post(
        "/api/deliveries",
        headers=h,
        json={"sale_id": ap_id, "scheduled_date": today(), "items": [{"sale_item_id": ap_detail["items"][0]["id"], "qty": 1}]},
    )
    assert bad_del.status_code == 400

    # Abono al apartado y conversión a contado -> activa y permite programar entrega
    assert client.post(f"/api/sales/{ap_id}/payments", headers=h, json={"amount": 500, "method": "efectivo"}).status_code == 200
    conv = client.post(f"/api/sales/{ap_id}/convert-apartado", headers=h, json={"type": "contado"})
    assert conv.status_code == 200 and conv.json()["status"] == "activa" and conv.json()["balance"] == 4000

    # 2. Crédito atrasado -> moratorio configurable + condonación + filtro promesas hoy + reestructuración
    assert client.put("/api/settings", headers=h, json={"late_fee_pct_monthly": 10.0}).status_code == 200
    cred_res = client.post(
        "/api/sales",
        headers=h,
        json={
            "customer_id": cust["id"],
            "type": "credito",
            "down_payment": 1200,
            "method": "efectivo",
            "num_payments": 4,
            "frequency": "quincenal",
            "items": [{"product_id": prod["id"], "qty": 1}],
        },
    )
    assert cred_res.status_code == 200, cred_res.text
    cred = cred_res.json()
    # Simular que las primeras 2 cuotas vencieron hace 30 y 15 días
    for s in store["sales"]:
        if (s.get("_id") or s.get("id")) == cred["id"]:
            s["installments"][0]["due_date"] = add_days(today(), -30)
            s["installments"][1]["due_date"] = add_days(today(), -15)

    # Registrar promesa de pago para HOY
    note_res = client.post(
        f"/api/sales/{cred['id']}/collection-note",
        headers=h,
        json={"note": "Llamada contestada, pasa hoy", "promised_date": today(), "promised_amount": 1500},
    )
    assert note_res.status_code == 200

    prom_rows = client.get("/api/collections?filter=promises_today", headers=h).json()
    assert len(prom_rows) == 1 and prom_rows[0]["id"] == cred["id"]
    assert prom_rows[0]["days_overdue"] == 30
    assert prom_rows[0]["late_fee"] > 0

    # Condonar moratorio
    assert client.post(f"/api/sales/{cred['id']}/condone-late-fee", headers=h, json={"reason": "Cliente frecuente"}).status_code == 200
    after_condone = client.get(f"/api/sales/{cred['id']}", headers=h).json()
    assert after_condone["late_fee"] == 0 and after_condone["late_fee_condoned"] is True

    # Pagar 1000 y luego reestructurar saldo restante (5000 en 5 pagos mensuales); overdue debe quedar en 0
    assert client.post(f"/api/sales/{cred['id']}/payments", headers=h, json={"amount": 1000, "method": "efectivo"}).status_code == 200
    restruct = client.post(
        f"/api/sales/{cred['id']}/restructure",
        headers=h,
        json={"num_payments": 5, "frequency": "mensual", "note": "Convenio 5 meses"},
    )
    assert restruct.status_code == 200 and restruct.json()["balance"] == 5000
    d_after = client.get(f"/api/sales/{cred['id']}", headers=h).json()
    assert d_after["overdue"] == 0 and d_after["balance"] == 5000
    assert len(d_after["installments"]) == 5
    assert all(inst["paid"] == 0 for inst in d_after["installments"])


def test_ola2b_public_catalog_no_pii_or_cost(monkeypatch):
    _install_fake_db(monkeypatch)
    client = _make_client()
    token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    prod = client.post(
        "/api/products",
        headers=h,
        json={"sku": "PUB-1", "name": "Comedor Público", "price_cash": 9000, "price_credit": 10800, "cost": 4500},
    ).json()
    assert client.post(f"/api/products/{prod['id']}/adjust", headers=h, json={"qty": 4, "reason": "Inicial"}).status_code == 200

    # Sin token: /api/public/catalog y /api/public/products/{id} funcionan y nunca exponen cost
    cat_res = client.get("/api/public/catalog")
    assert cat_res.status_code == 200
    body = cat_res.json()
    assert "business" in body
    pub_prod = next(p for p in body["products"] if p["id"] == prod["id"])
    assert "cost" not in pub_prod and pub_prod["available"] == 4

    det_res = client.get(f"/api/public/products/{prod['id']}")
    assert det_res.status_code == 200
    assert "cost" not in det_res.json()["product"]

    # Ola 2C IMP-12: Resumen ejecutivo diario (solo admin, fallback local si no hay key IA)
    import app.routes.ai as ai_mod

    async def _no_ai(*_args, **_kwargs):
        raise RuntimeError("offline test")

    monkeypatch.setattr(ai_mod, "call_ai", _no_ai)
    assert client.post("/api/users", headers=h, json={"username": "vend2c", "name": "Vendedor", "password": "Password1!", "role": "vendedor"}).status_code == 200
    vend_tok = client.post("/api/login", json={"username": "vend2c", "password": "Password1!"}).json()["token"]
    assert client.post("/api/ai/daily-brief", headers={"Authorization": f"Bearer {vend_tok}"}).status_code == 403
    brief_res = client.post("/api/ai/daily-brief", headers=h)
    assert brief_res.status_code == 200
    assert "Corte ejecutivo" in brief_res.json()["summary"] and "metrics" in brief_res.json()


def test_ola3a_auditoria_fondo_caja_respaldo_proveedores_y_leads(monkeypatch):
    _install_fake_db(monkeypatch)
    client = _make_client()
    token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    # 1. Fondo inicial de caja + cierre con arqueo tarjeta/transferencia
    op = client.post("/api/cash/opening", headers=h, json={"amount": 1500})
    assert op.status_code == 200 and op.json()["opening_float"] == 1500
    cash_before = client.get("/api/cash", headers=h).json()
    assert cash_before["opening_float"] == 1500 and cash_before["expected"] == 1500

    close_res = client.post(
        "/api/cash/close",
        headers=h,
        json={"counted": 1500, "confirm_counted": 1500, "expected_confirm": 1500, "card_counted": 0, "transfer_counted": 0},
    )
    assert close_res.status_code == 200

    # 2. Proveedor editable + recepcion parcial de compra
    sup = client.post("/api/suppliers", headers=h, json={"name": "Maderas Norte", "credit_days": 15}).json()
    upd_sup = client.put(f"/api/suppliers/{sup['id']}", headers=h, json={"name": "Maderas del Norte SA", "credit_days": 30})
    assert upd_sup.status_code == 200 and upd_sup.json()["credit_days"] == 30

    prod = client.post(
        "/api/products",
        headers=h,
        json={"sku": "OLA3-SILL", "name": "Silla OLA3", "price_cash": 1200, "price_credit": 1400, "cost": 600},
    ).json()
    po = client.post(
        "/api/purchases",
        headers=h,
        json={"supplier_id": sup["id"], "items": [{"product_id": prod["id"], "qty": 5, "cost": 600}]},
    ).json()
    rec1 = client.post(f"/api/purchases/{po['id']}/receive", headers=h, json={"items": [{"product_id": prod["id"], "qty": 2}]})
    assert rec1.status_code == 200 and rec1.json()["status"] == "parcial"
    rec2 = client.post(f"/api/purchases/{po['id']}/receive", headers=h, json={})
    assert rec2.status_code == 200 and rec2.json()["status"] == "recibida"

    # 3. Lead público de landing + respaldo JSON + audit_logs
    lead_res = client.post(
        "/api/public/leads",
        json={"name": "Prospecto Laredo", "business": "Mueblería Laredo", "contact": "8675551234", "plan_id": "anual", "computers_count": 2},
    )
    assert lead_res.status_code == 200
    assert len(client.get("/api/leads", headers=h).json()) >= 1

    backup = client.get("/api/settings/backup", headers=h)
    assert backup.status_code == 200 and "products" in backup.json()["collections"]
    logs = client.get("/api/audit-logs", headers=h).json()
    actions = {l["action"] for l in logs}
    assert {"cash_opening_set", "cash_closed", "supplier_updated", "backup_exported"}.issubset(actions)


def test_ola3b_offline_idempotencia_sucursales_preload_y_cfdi_draft(monkeypatch):
    _install_fake_db(monkeypatch)
    client = _make_client()
    token = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    # 1. Sucursales y traspasos de inventario (IMP-16)
    branches = client.get("/api/branches", headers=h)
    assert branches.status_code == 200 and len(branches.json()) >= 1
    b1_id = branches.json()[0]["id"]
    b2 = client.post("/api/branches", headers=h, json={"name": "Sucursal Poniente", "address": "Av. Reforma #120"})
    assert b2.status_code == 200
    b2_id = b2.json()["id"]

    prod = client.post(
        "/api/products",
        headers=h,
        json={"sku": "MUB-BR1", "name": "Mesa Sucursal", "category": "Salas", "price_cash": 5000, "price_credit": 6000, "cost": 2500},
    ).json()
    assert client.post(f"/api/products/{prod['id']}/adjust", headers=h, json={"qty": 6, "reason": "Carga inicial"}).status_code == 200
    same_br = client.post(
        f"/api/products/{prod['id']}/transfer",
        headers=h,
        json={"from_branch_id": b1_id, "to_branch_id": b1_id, "qty": 1},
    )
    assert same_br.status_code == 400
    over_br = client.post(
        f"/api/products/{prod['id']}/transfer",
        headers=h,
        json={"from_branch_id": b1_id, "to_branch_id": b2_id, "qty": 99},
    )
    assert over_br.status_code == 400
    tr = client.post(
        f"/api/products/{prod['id']}/transfer",
        headers=h,
        json={"from_branch_id": b1_id, "to_branch_id": b2_id, "qty": 2},
    )
    assert tr.status_code == 200
    assert tr.json()["stock_by_branch"][str(b1_id)] == 4
    assert tr.json()["stock_by_branch"][str(b2_id)] == 2

    # 2. Configuracion fiscal y Pre-CFDI 4.0 (IMP-07)
    s_up = client.put(
        "/api/settings",
        headers=h,
        json={"fiscal_profile": {"rfc": "NFU240101AB1", "razon_social": "NOVA FURNITURE SA DE CV", "regimen_fiscal": "601", "cp_expedicion": "88000", "iva_pct": 16}},
    )
    assert s_up.status_code == 200
    assert s_up.json()["fiscal_profile"]["rfc"] == "NFU240101AB1"

    cust = client.post(
        "/api/customers",
        headers=h,
        json={"name": "Cliente CFDI", "phone": "8675551234", "address": "Centro, Nuevo Laredo"},
    ).json()
    assert client.put(
        f"/api/customers/{cust['id']}/credit",
        headers=h,
        json={"id_checked": True, "credit_approved": True, "credit_limit": 20000},
    ).status_code == 200
    sale_res = client.post(
        "/api/sales",
        headers=h,
        json={
            "customer_id": cust["id"],
            "type": "credito",
            "down_payment": 1000,
            "method": "efectivo",
            "frequency": "semanal",
            "num_payments": 4,
            "items": [{"product_id": prod["id"], "qty": 1}],
        },
    )
    assert sale_res.status_code == 200, sale_res.text
    sale = sale_res.json()
    sale_detail = client.get(f"/api/sales/{sale['id']}", headers=h).json()

    cfdi = client.get(f"/api/sales/{sale['id']}/cfdi-draft", headers=h)
    assert cfdi.status_code == 200
    cfdi_body = cfdi.json()
    assert cfdi_body["timbrado_status"] == "borrador_sin_pac"
    assert cfdi_body["requires_pac_credentials"] is True
    assert "<cfdi:Comprobante" in cfdi_body["xml_draft"]
    assert "NFU240101AB1" in cfdi_body["xml_draft"]

    # 3. Idempotencia en abonos, evidencia pre-carga y resumen de cierre de ruta (IMP-05, IMP-09)
    idem_pay = "pay-offline-abc-1"
    p1 = client.post(
        f"/api/sales/{sale['id']}/payments",
        headers=h,
        json={"amount": 500, "method": "efectivo", "idempotency_key": idem_pay},
    )
    p2 = client.post(
        f"/api/sales/{sale['id']}/payments",
        headers=h,
        json={"amount": 500, "method": "efectivo", "idempotency_key": idem_pay},
    )
    assert p1.status_code == 200 and p2.status_code == 200
    sale_after = client.get(f"/api/sales/{sale['id']}", headers=h).json()
    assert sale_after["paid"] == 1500.0 and sale_after["balance"] == 4500.0  # 1000 enganche + 500 unico

    del_res = client.post(
        "/api/deliveries",
        headers=h,
        json={"sale_id": sale["id"], "scheduled_date": today(), "items": [{"sale_item_id": sale_detail["items"][0]["id"], "qty": 1}]},
    )
    assert del_res.status_code == 200, del_res.text
    del_id = del_res.json()["id"]
    png_sample = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    chk_get = client.get(f"/api/deliveries/{del_id}/checklist", headers=h).json()
    chk = client.post(
        f"/api/deliveries/{del_id}/checklist",
        headers=h,
        json={
            "items": [{"key": it["key"], "qty_checked": it["qty_expected"]} for it in chk_get["items"]],
            "confirmed": True,
            "pre_load_photos": [png_sample],
        },
    )
    assert chk.status_code == 200, chk.text
    assert len(chk.json().get("pre_load_photos", [])) == 1
    assert len(client.get(f"/api/deliveries/{del_id}/checklist", headers=h).json().get("pre_load_photos", [])) == 1

    idem_del = "del-offline-xyz-1"
    st_payload = {
        "status": "entregada",
        "received_by": "Cliente CFDI",
        "signature": png_sample,
        "paid": True,
        "paid_amount": 500,
        "paid_method": "efectivo",
        "idempotency_key": idem_del,
    }
    st1 = client.post(f"/api/deliveries/{del_id}/status", headers=h, json=st_payload)
    st2 = client.post(f"/api/deliveries/{del_id}/status", headers=h, json=st_payload)
    assert st1.status_code == 200 and st2.status_code == 200
    ev = client.get(f"/api/deliveries/{del_id}/evidence", headers=h)
    assert ev.status_code == 200 and len(ev.json().get("pre_load_photos", [])) == 1
    summary = client.get("/api/deliveries/route-close-summary", headers=h)
    assert summary.status_code == 200
    assert summary.json()["reported_total"] >= 500.0
    # Verify media offload served as binary PNG
    assert ev.json()["signature"].startswith("/api/media/")
    media_res = client.get(ev.json()["signature"])
    assert media_res.status_code == 200 and media_res.headers["content-type"].startswith("image/png")


def test_waves1_to_3b_crm_rooms_branches_portal_cfdi_backup_and_encryption(monkeypatch):
    store = _install_fake_db(monkeypatch)
    client = _make_client()
    login_data = client.post("/api/login", json={"username": "admin", "password": "secreto123"}).json()
    h = {"Authorization": f"Bearer {login_data['token']}"}
    assert login_data["user"]["tenant_id"] == "default"

    # 1. PUT /users/{id} (nombre, rol, commission_pct) + cierre comisión en reportes
    seller = client.post(
        "/api/users",
        headers=h,
        json={"username": "vend1", "name": "Vendedor Uno", "password": "Password1!", "role": "vendedor", "commission_pct": 3},
    )
    assert seller.status_code == 200
    sid_user = seller.json()["id"]
    upd_user = client.put(f"/api/users/{sid_user}", headers=h, json={"name": "Vendedor Top", "commission_pct": 5.5})
    assert upd_user.status_code == 200 and upd_user.json()["commission_pct"] == 5.5

    # 2. Leads CRM público + listado + cambio estado
    lead_pub = client.post(
        "/api/public/leads",
        json={"name": "Mueblería Norte", "contact": "8675551234", "plan_id": "anio", "computers_count": 3, "mobile_uses": 4, "include_implementation": True},
    )
    assert lead_pub.status_code == 200
    lead_id = lead_pub.json()["id"]
    leads_list = client.get("/api/leads", headers=h).json()
    assert len(leads_list) == 1 and leads_list[0]["mobile_uses"] == 4
    patch_lead = client.patch(f"/api/leads/{lead_id}", headers=h, json={"status": "contactado", "notes": "Llamar mañana"})
    assert patch_lead.status_code == 200 and patch_lead.json()["status"] == "contactado"

    # 3. Room Planner 3D (/room-designs)
    room_res = client.post(
        "/api/room-designs",
        headers=h,
        json={"name": "Sala Principal", "width_m": 5.0, "depth_m": 4.2, "items": [{"product_id": 1, "x_cm": 100, "z_cm": 120, "rotation_deg": 90}]},
    )
    assert room_res.status_code == 200
    room_id = room_res.json()["id"]
    assert len(client.get("/api/room-designs", headers=h).json()) == 1
    assert client.delete(f"/api/room-designs/{room_id}", headers=h).json()["ok"] is True

    # 4. Sucursal + movimiento de inventario sincronizado + clave SAT producto + fiscal cliente
    br = client.post("/api/branches", headers=h, json={"name": "Sucursal Sur", "code": "SUR", "address": "Av. Reforma 100"}).json()
    prod = client.post(
        "/api/products",
        headers=h,
        json={
            "sku": "CFDI-01",
            "name": "Comedor Roble",
            "price_cash": 10000,
            "price_credit": 12000,
            "cost": 5000,
            "clave_prod_serv": "56101502",
            "clave_unidad": "H87",
        },
    ).json()
    assert prod["tenant_id"] == "default"
    assert client.post(f"/api/products/{prod['id']}/adjust", headers=h, json={"qty": 4, "reason": "Entrada sucursal", "branch_id": br["id"]}).status_code == 200
    prods_after_adj = client.get("/api/products", headers=h).json()
    p_row = next(p for p in prods_after_adj if p["id"] == prod["id"])
    assert p_row["stock"] == 4 and p_row["stock_by_branch"].get(str(br["id"])) == 4

    cust = client.post(
        "/api/customers",
        headers=h,
        json={
            "name": "Empresa Demo SA",
            "phone": "8678889900",
            "rfc": "EDM010101AAA",
            "razon_social": "Empresa Demo SA de CV",
            "regimen_fiscal": "601",
            "codigo_postal": "88000",
            "uso_cfdi": "G03",
        },
    ).json()
    assert client.put(f"/api/customers/{cust['id']}/credit", headers=h, json={"id_checked": True, "credit_approved": True, "credit_limit": 50000}).status_code == 200
    summary_cust = client.get(f"/api/customers/{cust['id']}/summary", headers=h).json()
    assert summary_cust["credit_grade"] in ("A", "B", "C")

    # 5. Venta con descuento + idempotencia en notas + portal público del cliente + CFDI 4.0 + REP 2.0
    sale_res = client.post(
        "/api/sales",
        headers=h,
        json={
            "customer_id": cust["id"],
            "branch_id": br["id"],
            "type": "contado",
            "discount": 500,
            "down_payment": 9500,
            "method": "transferencia",
            "items": [{"product_id": prod["id"], "qty": 1}],
            "idempotency_key": "sale-idem-1",
        },
    )
    assert sale_res.status_code == 200
    sale_id = sale_res.json()["id"]
    sale_dup = client.post(
        "/api/sales",
        headers=h,
        json={
            "customer_id": cust["id"],
            "type": "contado",
            "discount": 500,
            "down_payment": 9500,
            "method": "transferencia",
            "items": [{"product_id": prod["id"], "qty": 1}],
            "idempotency_key": "sale-idem-1",
        },
    )
    assert sale_dup.json()["id"] == sale_id

    # Idempotencia en nota de cobranza
    n1 = client.post(f"/api/sales/{sale_id}/collection-note", headers=h, json={"note": "Acuerdo firmado", "idempotency_key": "note-1"})
    n2 = client.post(f"/api/sales/{sale_id}/collection-note", headers=h, json={"note": "Acuerdo firmado", "idempotency_key": "note-1"})
    assert n1.status_code == 200 and n2.status_code == 200
    assert len(client.get(f"/api/sales/{sale_id}", headers=h).json()["collection_notes"]) == 1

    # Portal cliente HMAC
    portal_link = client.get(f"/api/sales/{sale_id}/portal-link", headers=h).json()
    assert portal_link["token"]
    portal_public = client.get(f"/api/public/account/{portal_link['token']}").json()
    assert portal_public["account"]["sale_id"] == sale_id
    assert client.get("/api/public/account/1.1.badtoken").status_code in (400, 403)

    # CFDI 4.0 XML detallado con FormaPago 03, Impuestos por concepto, Descuento y timbrado PAC requerido
    cfdi_draft = client.get(f"/api/sales/{sale_id}/cfdi-draft", headers=h).json()
    assert 'FormaPago="03"' in cfdi_draft["xml_draft"]
    assert 'Descuento="' in cfdi_draft["xml_draft"]
    assert "<cfdi:Impuestos>" in cfdi_draft["xml_draft"]
    assert 'ClaveProdServ="56101502"' in cfdi_draft["xml_draft"]
    assert cfdi_draft["requires_pac_credentials"] is True

    # Sin credenciales PAC falla honestamente con 400
    assert client.post(f"/api/sales/{sale_id}/cfdi/stamp", headers=h).status_code == 400
    # Con credenciales sandbox timbra y luego cancela con audit_log
    monkeypatch.setenv("PAC_PROVIDER", "sandbox")
    monkeypatch.setenv("PAC_API_KEY", "sandbox-key-123")
    stamped = client.post(f"/api/sales/{sale_id}/cfdi/stamp", headers=h)
    assert stamped.status_code == 200 and stamped.json()["status"] == "timbrado"
    cancelled = client.post(f"/api/sales/{sale_id}/cfdi/cancel", headers=h, json={"motivo": "02"})
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelado"

    # REP 2.0 sobre el pago registrado
    sale_full = client.get(f"/api/sales/{sale_id}", headers=h).json()
    pay_id = sale_full["payments"][0]["id"]
    rep = client.get(f"/api/payments/{pay_id}/rep-draft", headers=h)
    assert rep.status_code == 200 and 'pago20:Pagos Version="2.0"' in rep.json()["xml_rep"]

    # 6. Cifrado de ai_keys en settings + respaldo completo con todas las colecciones y sin password_hash
    assert client.put("/api/settings", headers=h, json={"ai_keys_update": {"gemini": "AIzaSyTestSecretKey9876"}}).status_code == 200
    raw_stored_key = store["settings"][0]["ai_keys"]["gemini"]
    assert raw_stored_key.startswith("enc:v1:") and "AIzaSyTest" not in raw_stored_key
    got_settings = client.get("/api/settings", headers=h).json()
    assert got_settings["ai_providers_status"]["gemini"]["db_masked_key"].endswith("9876")

    backup = client.get("/api/settings/backup", headers=h).json()
    for col_name in ("users", "leads", "room_designs", "movements", "audit_logs", "licenses"):
        assert col_name in backup["collections"]
    for u_row in backup["collections"]["users"]:
        assert "password_hash" not in u_row

    # 7. Entregas assign & cancel + idempotencia en checklist
    drv = client.post(
        "/api/users",
        headers=h,
        json={"username": "rep1", "name": "Repartidor Uno", "password": "Password1!", "role": "repartidor"},
    ).json()
    d_created = client.post(
        "/api/deliveries",
        headers=h,
        json={"sale_id": sale_id, "scheduled_date": today(), "items": [{"sale_item_id": sale_full["items"][0]["id"], "qty": 1}]},
    ).json()
    d_id = d_created["id"]
    assert client.post(f"/api/deliveries/{d_id}/assign", headers=h, json={"driver_id": drv["id"], "route": "Ruta Sur"}).status_code == 200
    chk_items = client.get(f"/api/deliveries/{d_id}/checklist", headers=h).json()["items"]
    c1 = client.post(f"/api/deliveries/{d_id}/checklist", headers=h, json={"items": [{"key": i["key"], "qty_checked": i["qty_expected"]} for i in chk_items], "confirmed": True, "idempotency_key": "chk-1"})
    c2 = client.post(f"/api/deliveries/{d_id}/checklist", headers=h, json={"items": [{"key": i["key"], "qty_checked": i["qty_expected"]} for i in chk_items], "confirmed": True, "idempotency_key": "chk-1"})
    assert c1.status_code == 200 and c2.status_code == 200
    assert client.post(f"/api/deliveries/{d_id}/cancel", headers=h, json={"reason": "Cliente reprogramó"}).json()["status"] == "cancelada"
    assert isinstance(client.get("/api/reports", headers=h).json()["commissions_by_seller"], list)















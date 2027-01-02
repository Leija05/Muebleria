from __future__ import annotations

import hashlib
import os
from datetime import datetime, timezone
from typing import Any
from xml.sax.saxutils import escape

import httpx
from fastapi import APIRouter, Depends, Request

from ..audit import log_audit
from ..db import by_id, col, find, lookup
from ..util import cents, fail, num, one_of, opt, require_roles, today

router = APIRouter()

_FORMA_PAGO_SAT = {
    "efectivo": "01",
    "transferencia": "03",
    "tarjeta": "04",
    "credito": "99",
    "por_definir": "99",
}


def sat_forma_pago(method_name: str | None, *, metodo_pago: str = "PUE") -> str:
    if metodo_pago == "PPD":
        return "99"
    clean = str(method_name or "efectivo").strip().lower()
    return _FORMA_PAGO_SAT.get(clean, "01")


def build_cfdi_40_payload(
    sale: dict[str, Any],
    customer: dict[str, Any],
    payments: list[dict[str, Any]],
    fiscal: dict[str, Any],
    settings: dict[str, Any],
    products_map: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    emisor_rfc = str(fiscal.get("rfc") or "XAXX010101000").upper()
    emisor_nombre = str(fiscal.get("razon_social") or settings.get("legalName") or "Nova Furniture S.A. de C.V.")
    emisor_regimen = str(fiscal.get("regimen_fiscal") or "601")
    cp_exp = str(fiscal.get("cp_expedicion") or "88000")
    iva_rate = float(fiscal.get("iva_pct") if fiscal.get("iva_pct") is not None else 16) / 100.0

    receptor_rfc = str(customer.get("rfc") or "XAXX010101000").upper()
    receptor_nombre = str(customer.get("razon_social") or customer.get("name") or "PUBLICO EN GENERAL")
    receptor_cp = str(customer.get("codigo_postal") or cp_exp)
    receptor_regimen = str(customer.get("regimen_fiscal") or "616")
    uso_cfdi = str(customer.get("uso_cfdi") or ("S01" if receptor_rfc == "XAXX010101000" else "G03"))

    discount_total = round(float(sale.get("discount") or 0), 2)
    total_val = round(float(sale.get("total") or 0), 2)
    subtotal_gross = round((total_val + discount_total) / (1.0 + iva_rate), 2) if iva_rate > 0 else round(total_val + discount_total, 2)
    descuento_base = round(discount_total / (1.0 + iva_rate), 2) if (iva_rate > 0 and discount_total > 0) else discount_total
    base_net = round(max(0.0, subtotal_gross - descuento_base), 2)
    iva_val = round(total_val - base_net, 2) if iva_rate > 0 else 0.0

    metodo_pago = "PUE" if sale.get("type") == "contado" else "PPD"
    first_pay = next((p for p in payments if not p.get("voided")), None)
    forma_pago = sat_forma_pago(first_pay.get("method") if first_pay else "efectivo", metodo_pago=metodo_pago)

    raw_items = sale.get("items") or []
    gross_items_sum = sum(float(it.get("unit_price") or 0) * int(it.get("qty") or 1) for it in raw_items) or 1.0
    conceptos: list[dict[str, Any]] = []
    for it in raw_items:
        qty = max(1, int(it.get("qty") or 1))
        pid = int(it.get("product_id") or 0)
        prod = (products_map or {}).get(pid, {})
        clave_prod_serv = str(it.get("clave_prod_serv") or prod.get("clave_prod_serv") or "56101500")
        clave_unidad = str(it.get("clave_unidad") or prod.get("clave_unidad") or "H87")
        line_bruto = float(it.get("unit_price") or 0) * qty
        line_base = round(line_bruto / (1.0 + iva_rate), 2) if iva_rate > 0 else round(line_bruto, 2)
        unit_base = round(line_base / qty, 4)
        line_desc = round(descuento_base * (line_bruto / gross_items_sum), 2) if descuento_base > 0 else 0.0
        tax_base = round(max(0.0, line_base - line_desc), 2)
        tax_imp = round(tax_base * iva_rate, 2) if iva_rate > 0 else 0.0
        objeto_imp = "02" if iva_rate > 0 else "01"
        conceptos.append(
            {
                "ClaveProdServ": clave_prod_serv,
                "NoIdentificacion": it.get("sku") or str(pid),
                "Cantidad": qty,
                "ClaveUnidad": clave_unidad,
                "Unidad": "Pieza",
                "Descripcion": it.get("name") or "Mueble",
                "ValorUnitario": unit_base,
                "Importe": line_base,
                "Descuento": line_desc,
                "BaseImpuesto": tax_base,
                "ImporteImpuesto": tax_imp,
                "ObjetoImp": objeto_imp,
            }
        )

    concepto_lines: list[str] = []
    for c in conceptos:
        desc_attr = f' Descuento="{c["Descuento"]:.2f}"' if c["Descuento"] > 0 else ""
        if c["ObjetoImp"] == "02":
            imp_block = (
                "\n      <cfdi:Impuestos>\n"
                "        <cfdi:Traslados>\n"
                f'          <cfdi:Traslado Base="{c["BaseImpuesto"]:.2f}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="{iva_rate:.6f}" Importe="{c["ImporteImpuesto"]:.2f}"/>\n'
                "        </cfdi:Traslados>\n"
                "      </cfdi:Impuestos>"
            )
            concepto_lines.append(
                f'    <cfdi:Concepto ClaveProdServ="{escape(c["ClaveProdServ"])}" NoIdentificacion="{escape(str(c["NoIdentificacion"]))}" Cantidad="{c["Cantidad"]}" ClaveUnidad="{escape(c["ClaveUnidad"])}" Unidad="Pieza" Descripcion="{escape(str(c["Descripcion"]))}" ValorUnitario="{c["ValorUnitario"]:.2f}" Importe="{c["Importe"]:.2f}"{desc_attr} ObjetoImp="02">{imp_block}\n    </cfdi:Concepto>'
            )
        else:
            concepto_lines.append(
                f'    <cfdi:Concepto ClaveProdServ="{escape(c["ClaveProdServ"])}" NoIdentificacion="{escape(str(c["NoIdentificacion"]))}" Cantidad="{c["Cantidad"]}" ClaveUnidad="{escape(c["ClaveUnidad"])}" Unidad="Pieza" Descripcion="{escape(str(c["Descripcion"]))}" ValorUnitario="{c["ValorUnitario"]:.2f}" Importe="{c["Importe"]:.2f}"{desc_attr} ObjetoImp="01"/>'
            )

    conceptos_xml = "\n".join(concepto_lines)
    header_desc = f' Descuento="{descuento_base:.2f}"' if descuento_base > 0 else ""
    impuestos_doc = (
        f'  <cfdi:Impuestos TotalImpuestosTrasladados="{iva_val:.2f}">\n'
        f'    <cfdi:Traslados><cfdi:Traslado Base="{base_net:.2f}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="{iva_rate:.6f}" Importe="{iva_val:.2f}"/></cfdi:Traslados>\n'
        '  </cfdi:Impuestos>\n'
        if iva_rate > 0
        else ""
    )

    xml_draft = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Serie="NF" Folio="{sale["id"]}" Fecha="{sale.get("day")}T12:00:00" FormaPago="{forma_pago}" SubTotal="{subtotal_gross:.2f}"{header_desc} Moneda="MXN" Total="{total_val:.2f}" TipoDeComprobante="I" Exportacion="01" MetodoPago="{metodo_pago}" LugarExpedicion="{escape(cp_exp)}">\n'
        f'  <cfdi:Emisor Rfc="{escape(emisor_rfc)}" Nombre="{escape(emisor_nombre)}" RegimenFiscal="{escape(emisor_regimen)}"/>\n'
        f'  <cfdi:Receptor Rfc="{escape(receptor_rfc)}" Nombre="{escape(receptor_nombre)}" DomicilioFiscalReceptor="{escape(receptor_cp)}" RegimenFiscalReceptor="{escape(receptor_regimen)}" UsoCFDI="{escape(uso_cfdi)}"/>\n'
        f'  <cfdi:Conceptos>\n{conceptos_xml}\n  </cfdi:Conceptos>\n'
        f'{impuestos_doc}'
        '</cfdi:Comprobante>\n'
    )

    return {
        "timbrado_status": sale.get("cfdi_status") or "borrador_sin_pac",
        "cfdi_uuid": sale.get("cfdi_uuid"),
        "requires_pac_credentials": not bool(_pac_credentials(fiscal)),
        "pac_provider": str(fiscal.get("pac_provider") or os.getenv("PAC_PROVIDER") or ""),
        "sale_id": sale["id"],
        "json_cfdi": {
            "Version": "4.0",
            "Serie": "NF",
            "Folio": sale["id"],
            "MetodoPago": metodo_pago,
            "FormaPago": forma_pago,
            "SubTotal": subtotal_gross,
            "Descuento": descuento_base,
            "TotalImpuestosTrasladados": iva_val,
            "Total": total_val,
            "Emisor": {"Rfc": emisor_rfc, "Nombre": emisor_nombre, "RegimenFiscal": emisor_regimen},
            "Receptor": {
                "Rfc": receptor_rfc,
                "Nombre": receptor_nombre,
                "DomicilioFiscalReceptor": receptor_cp,
                "RegimenFiscalReceptor": receptor_regimen,
                "UsoCFDI": uso_cfdi,
            },
            "Conceptos": conceptos,
        },
        "xml_draft": xml_draft,
    }


def _pac_credentials(fiscal: dict[str, Any]) -> dict[str, str] | None:
    provider = str(os.getenv("PAC_PROVIDER") or fiscal.get("pac_provider") or "").strip().lower()
    api_key = str(os.getenv("PAC_API_KEY") or "").strip()
    api_url = str(os.getenv("PAC_BASE_URL") or "").strip()
    csd_cer = str(os.getenv("PAC_CSD_CER_PATH") or "").strip()
    csd_key = str(os.getenv("PAC_CSD_KEY_PATH") or "").strip()
    if not provider or not api_key:
        return None
    return {
        "provider": provider,
        "api_key": api_key,
        "api_url": api_url,
        "csd_cer": csd_cer,
        "csd_key": csd_key,
    }


@router.get("/payments/{payment_id}/rep-draft")
def get_payment_rep_draft(
    payment_id: int,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador")),
):
    payment = by_id("payments", payment_id)
    if not payment or payment.get("voided"):
        fail("Pago no encontrado o anulado", 404)
    sale = by_id("sales", payment.get("sale_id"))
    if not sale:
        fail("Venta relacionada no encontrada", 404)
    customer = by_id("customers", sale.get("customer_id")) or {}
    settings = col("settings").find_one({"_id": 1}) or {}
    fiscal = settings.get("fiscal_profile") if isinstance(settings.get("fiscal_profile"), dict) else {}

    all_payments = sorted(
        [p for p in find("payments", {"sale_id": sale["id"], "voided": False})],
        key=lambda row: int(row["id"]),
    )
    prior_paid_c = 0
    parcialidad = 1
    for p in all_payments:
        if int(p["id"]) < int(payment["id"]):
            prior_paid_c += cents(p.get("amount"))
            parcialidad += 1

    paid_c = cents(payment.get("amount"))
    total_c = cents(sale.get("total"))
    saldo_ant_c = max(0, total_c - prior_paid_c)
    saldo_insoluto_c = max(0, saldo_ant_c - paid_c)
    forma = sat_forma_pago(payment.get("method"), metodo_pago="PUE")
    emisor_rfc = str(fiscal.get("rfc") or "XAXX010101000").upper()
    emisor_nombre = str(fiscal.get("razon_social") or settings.get("legalName") or "Nova Furniture S.A. de C.V.")
    emisor_regimen = str(fiscal.get("regimen_fiscal") or "601")
    cp_exp = str(fiscal.get("cp_expedicion") or "88000")
    receptor_rfc = str(customer.get("rfc") or "XAXX010101000").upper()
    receptor_nombre = str(customer.get("razon_social") or customer.get("name") or "PUBLICO EN GENERAL")
    receptor_cp = str(customer.get("codigo_postal") or cp_exp)
    receptor_regimen = str(customer.get("regimen_fiscal") or "616")
    doc_rel_uuid = str(sale.get("cfdi_uuid") or "00000000-0000-0000-0000-000000000000")

    xml_rep = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:pago20="http://www.sat.gob.mx/Pagos20" '
        f'Version="4.0" Serie="NFP" Folio="{payment["id"]}" Fecha="{payment.get("day") or today()}T12:00:00" '
        f'SubTotal="0" Moneda="XXX" Total="0" TipoDeComprobante="P" Exportacion="01" LugarExpedicion="{escape(cp_exp)}">\n'
        f'  <cfdi:Emisor Rfc="{escape(emisor_rfc)}" Nombre="{escape(emisor_nombre)}" RegimenFiscal="{escape(emisor_regimen)}"/>\n'
        f'  <cfdi:Receptor Rfc="{escape(receptor_rfc)}" Nombre="{escape(receptor_nombre)}" DomicilioFiscalReceptor="{escape(receptor_cp)}" RegimenFiscalReceptor="{escape(receptor_regimen)}" UsoCFDI="CP01"/>\n'
        '  <cfdi:Conceptos>\n'
        '    <cfdi:Concepto ClaveProdServ="84111506" Cantidad="1" ClaveUnidad="ACT" Descripcion="Pago" ValorUnitario="0" Importe="0" ObjetoImp="01"/>\n'
        '  </cfdi:Conceptos>\n'
        '  <cfdi:Complemento>\n'
        '    <pago20:Pagos Version="2.0">\n'
        f'      <pago20:Totales MontoTotalPagos="{paid_c / 100:.2f}"/>\n'
        f'      <pago20:Pago FechaPago="{payment.get("day") or today()}T12:00:00" FormaDePagoP="{forma}" MonedaP="MXN" TipoCambioP="1" Monto="{paid_c / 100:.2f}">\n'
        f'        <pago20:DoctoRelacionado IdDocumento="{escape(doc_rel_uuid)}" Folio="{sale["id"]}" MonedaDR="MXN" EquivalenciaDR="1" NumParcialidad="{parcialidad}" ImpSaldoAnt="{saldo_ant_c / 100:.2f}" ImpPagado="{paid_c / 100:.2f}" ImpSaldoInsoluto="{saldo_insoluto_c / 100:.2f}" ObjetoImpDR="02"/>\n'
        '      </pago20:Pago>\n'
        '    </pago20:Pagos>\n'
        '  </cfdi:Complemento>\n'
        '</cfdi:Comprobante>\n'
    )
    return {
        "payment_id": payment["id"],
        "sale_id": sale["id"],
        "parcialidad": parcialidad,
        "forma_pago": forma,
        "imp_saldo_ant": round(saldo_ant_c / 100.0, 2),
        "imp_pagado": round(paid_c / 100.0, 2),
        "imp_saldo_insoluto": round(saldo_insoluto_c / 100.0, 2),
        "requires_pac_credentials": not bool(_pac_credentials(fiscal)),
        "xml_rep": xml_rep,
    }


@router.post("/sales/{sale_id}/cfdi/stamp")
async def stamp_sale_cfdi(
    sale_id: int,
    user: dict[str, Any] = Depends(require_roles()),
):
    sale = by_id("sales", sale_id)
    if not sale:
        fail("Venta no encontrada", 404)
    if sale.get("cfdi_uuid"):
        return {
            "ok": True,
            "already_stamped": True,
            "uuid": sale["cfdi_uuid"],
            "status": sale.get("cfdi_status") or "timbrado",
        }
    settings = col("settings").find_one({"_id": 1}) or {}
    fiscal = settings.get("fiscal_profile") if isinstance(settings.get("fiscal_profile"), dict) else {}
    creds = _pac_credentials(fiscal)
    if not creds:
        fail(
            "Configura las credenciales del PAC (PAC_PROVIDER, PAC_API_KEY) y certificados CSD en variables de entorno antes de timbrar CFDI 4.0 ante el SAT.",
            400,
        )

    customer = by_id("customers", sale.get("customer_id")) or {}
    payments = find("payments", {"sale_id": sale_id, "voided": False})
    prods = lookup("products", [i.get("product_id") for i in sale.get("items", [])])
    draft = build_cfdi_40_payload(sale, customer, payments, fiscal, settings, prods)

    if creds["provider"] in ("sandbox", "mock") or creds["api_url"]:
        if creds["api_url"]:
            async with httpx.AsyncClient(timeout=20.0) as client:
                res = await client.post(
                    creds["api_url"],
                    headers={"Authorization": f"Bearer {creds['api_key']}", "Content-Type": "application/json"},
                    json=draft["json_cfdi"],
                )
                if not res.is_success:
                    fail(f"El PAC rechazó el timbrado ({res.status_code})")
                data = res.json() if res.content else {}
                uuid_sat = str(data.get("uuid") or data.get("Id") or "").strip()
                if not uuid_sat:
                    fail("El PAC no devolvió un UUID fiscal válido")
        else:
            digest = hashlib.sha256(f"nf-sandbox-{sale_id}-{sale.get('day')}".encode("utf-8")).hexdigest()
            uuid_sat = f"{digest[:8]}-{digest[8:12]}-4{digest[13:16]}-8{digest[17:20]}-{digest[20:32]}".upper()
    else:
        fail("Define PAC_BASE_URL con el endpoint de tu PAC autorizado para emitir CFDI en producción", 400)

    now = datetime.now(timezone.utc)
    col("sales").update_one(
        {"_id": int(sale_id)},
        {
            "$set": {
                "cfdi_uuid": uuid_sat,
                "cfdi_status": "timbrado",
                "cfdi_stamped_at": now,
                "cfdi_provider": creds["provider"],
            }
        },
    )
    log_audit("cfdi_stamped", "sales", sale_id, user, {"uuid": uuid_sat, "provider": creds["provider"]})
    return {"ok": True, "uuid": uuid_sat, "status": "timbrado", "provider": creds["provider"]}


@router.post("/sales/{sale_id}/cfdi/cancel")
async def cancel_sale_cfdi(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json() if (await request.body()) else {}
    motivo = one_of(b.get("motivo") or "02", ["01", "02", "03", "04"], "motivo de cancelación SAT")
    sale = by_id("sales", sale_id)
    if not sale or not sale.get("cfdi_uuid"):
        fail("La venta no tiene un CFDI timbrado para cancelar")
    now = datetime.now(timezone.utc)
    col("sales").update_one(
        {"_id": int(sale_id)},
        {
            "$set": {
                "cfdi_status": "cancelado",
                "cfdi_cancel_motivo": motivo,
                "cfdi_cancelled_at": now,
            }
        },
    )
    log_audit("cfdi_cancelled", "sales", sale_id, user, {"uuid": sale.get("cfdi_uuid"), "motivo": motivo})
    return {"ok": True, "uuid": sale.get("cfdi_uuid"), "status": "cancelado", "motivo": motivo}

import type { InvoiceRecord } from '@lib/types';

export function downloadPreCfdiXml(inv: InvoiceRecord) {
  const itemsXml = inv.items
    .map(
      (it) =>
        `    <cfdi:Concepto ClaveProdServ="${it.clave_prod_serv}" NoIdentificacion="${it.sku}" Cantidad="${it.cantidad}" ClaveUnidad="${it.clave_unidad}" Unidad="Pieza" Descripcion="${it.descripcion.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" ValorUnitario="${it.valor_unitario.toFixed(2)}" Importe="${it.importe.toFixed(2)}" ObjetoImp="02">\n      <cfdi:Impuestos>\n        <cfdi:Traslados>\n          <cfdi:Traslado Base="${it.importe.toFixed(2)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${(it.importe * 0.16).toFixed(2)}" />\n        </cfdi:Traslados>\n      </cfdi:Impuestos>\n    </cfdi:Concepto>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Serie="${inv.serie}" Folio="${inv.id}" Fecha="${inv.day}T12:00:00" FormaPago="${inv.forma_pago}" SubTotal="${inv.subtotal.toFixed(2)}" Moneda="${inv.moneda}" Total="${inv.total.toFixed(2)}" TipoDeComprobante="I" Exportacion="01" MetodoPago="${inv.metodo_pago}" LugarExpedicion="${inv.lugar_expedicion}">
  <cfdi:Emisor Rfc="${inv.emisor_rfc}" Nombre="${inv.emisor_nombre}" RegimenFiscal="${inv.emisor_regimen}" />
  <cfdi:Receptor Rfc="${inv.receptor_rfc}" Nombre="${inv.receptor_nombre}" DomicilioFiscalReceptor="${inv.receptor_cp}" RegimenFiscalReceptor="${inv.receptor_regimen}" UsoCFDI="${inv.uso_cfdi}" />
  <cfdi:Conceptos>
${itemsXml}
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="${inv.iva.toFixed(2)}">
    <cfdi:Traslados>
      <cfdi:Traslado Base="${inv.subtotal.toFixed(2)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${inv.iva.toFixed(2)}" />
    </cfdi:Traslados>
  </cfdi:Impuestos>
</cfdi:Comprobante>`;

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CFDI-${inv.serie}${inv.id}-Folio${inv.sale_id}.xml`;
  a.click();
  URL.revokeObjectURL(url);
}

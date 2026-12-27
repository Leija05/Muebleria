import type { InvoiceRecord, SaleDetail } from '@lib/types';
import { BUSINESS } from '../../business';
import { useSettings } from '@hooks/useApi';
import { day, formatFolio, mxn } from '@lib/utils/format';

interface PrintDocsProps {
  sale: SaleDetail;
  doc: string;
  invoice?: InvoiceRecord | null;
}

function VerificationMark({ folio, docType }: { folio: string; docType: string }) {
  const seed = (folio + docType).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const cells = Array.from({ length: 25 }, (_, i) => ((seed * (i + 7)) % 11) > 4);
  return (
    <div className="inline-flex flex-col items-center gap-1 p-2 rounded-lg border border-neutral-200 bg-neutral-50">
      <svg width="46" height="46" viewBox="0 0 25 25" aria-hidden="true">
        <rect width="25" height="25" fill="#ffffff" />
        {cells.map((filled, idx) => {
          const x = (idx % 5) * 5;
          const y = Math.floor(idx / 5) * 5;
          return filled ? <rect key={idx} x={x} y={y} width="4.2" height="4.2" fill="#231f1d" rx="0.6" /> : null;
        })}
      </svg>
      <span className="text-[9px] font-mono tracking-wider text-neutral-500 uppercase">{folio}</span>
    </div>
  );
}

export function PrintDocs({ sale: s, doc, invoice }: PrintDocsProps) {
  const { data: settings } = useSettings();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    legalName: settings?.legalName ?? BUSINESS.legalName,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
    rfc: (settings?.rfc ?? '') || 'NFU260101AAA',
    regimen: (settings?.regimen_fiscal ?? '') || '601',
    cp: (settings?.cp_expedicion ?? '') || '88000',
    lateInterest: settings?.lateInterest ?? BUSINESS.lateInterest,
    creditTerms: settings?.creditTerms ?? BUSINESS.creditTerms,
    warranty: settings?.warranty ?? BUSINESS.warranty,
    privacy: settings?.privacy ?? BUSINESS.privacy,
  };

  const c = s.customerData;
  const address = c ? [c.address, c.neighborhood, c.city].filter(Boolean).join(', ') : '';
  const folioStr = `#${formatFolio(s.id)}`;

  const header = (title: string, subtitle?: string) => (
    <div className="mb-6">
      <div className="flex flex-wrap justify-between items-start gap-4 pb-5 border-b-2 border-[#b4532a]">
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-xl bg-[#231f1d] text-white flex items-center justify-center font-bold text-lg tracking-tight shrink-0 print:border print:border-neutral-800">
            NF
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#b4532a]">Nova Furniture · Sistema Comercial</p>
            <h2 className="text-xl font-extrabold text-neutral-900 tracking-tight">{biz.name}</h2>
            <p className="text-xs text-neutral-600">{biz.legalName} · RFC: <span className="font-mono">{biz.rfc}</span></p>
            <p className="text-xs text-neutral-500">{biz.address}, {biz.city} · Tel. {biz.phone}</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="text-right">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#fdf3ee] text-[#b4532a] border border-[#f5d0bf] mb-1">
              {subtitle ?? (s.type === 'credito' ? 'Operación a Crédito' : 'Operación de Contado')}
            </span>
            <h3 className="text-base font-extrabold text-neutral-900 uppercase tracking-tight">{title}</h3>
            <p className="text-xs text-neutral-600 font-mono mt-0.5">
              Folio {folioStr} · Fecha {day(s.created_at)}
            </p>
            {s.seller && <p className="text-[11px] text-neutral-500">Asesor: {s.seller}</p>}
          </div>
          <VerificationMark folio={folioStr} docType={doc} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Datos del Cliente</p>
          <p className="font-bold text-neutral-900 text-sm">{c?.name ?? s.customer ?? 'Público en General'}</p>
          <p className="text-neutral-600">Tel: <span className="font-medium">{c?.phone ?? s.phone ?? '—'}</span></p>
          <p className="text-neutral-600">Domicilio: {address || 'Domicilio en mostrador'}</p>
        </div>
        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Resumen de Cuenta</p>
          <div className="flex justify-between">
            <span className="text-neutral-600">Total operación:</span>
            <span className="font-bold tabular-nums text-neutral-900">{mxn(s.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">Abonado / Enganche:</span>
            <span className="font-semibold tabular-nums text-emerald-700">{mxn(s.paid)}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-neutral-200">
            <span className="font-semibold text-neutral-800">Saldo pendiente:</span>
            <span className="font-extrabold tabular-nums text-[#b4532a]">{mxn(s.balance)}</span>
          </div>
        </div>
      </div>
    </div>
  );

  const itemsTable = (
    <div className="mb-5 overflow-hidden rounded-xl border border-neutral-200">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-[#231f1d] text-white">
            <th className="px-3 py-2 text-left font-semibold">Clave</th>
            <th className="px-3 py-2 text-center font-semibold">Cant.</th>
            <th className="px-3 py-2 text-left font-semibold">Descripción del Mueble</th>
            <th className="px-3 py-2 text-right font-semibold">Precio Unit.</th>
            <th className="px-3 py-2 text-right font-semibold">Importe</th>
          </tr>
        </thead>
        <tbody>
          {s.items.map((item, idx) => (
            <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/80'}>
              <td className="px-3 py-2 font-mono text-[11px] text-neutral-500 border-t border-neutral-200">{item.sku}</td>
              <td className="px-3 py-2 text-center font-semibold tabular-nums border-t border-neutral-200">{item.qty}</td>
              <td className="px-3 py-2 font-medium text-neutral-900 border-t border-neutral-200">{item.name}</td>
              <td className="px-3 py-2 text-right tabular-nums border-t border-neutral-200">{mxn(item.unit_price)}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums border-t border-neutral-200">{mxn(item.qty * item.unit_price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const totalsBlock = (
    <div className="flex justify-end mb-6">
      <div className="w-full sm:w-72 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs space-y-1.5">
        <div className="flex justify-between text-neutral-600">
          <span>Subtotal</span>
          <span className="tabular-nums font-medium">{mxn(s.subtotal)}</span>
        </div>
        {s.discount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>Descuento aplicado</span>
            <span className="tabular-nums font-medium">-{mxn(s.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1.5 border-t border-neutral-200">
          <span>Total</span>
          <span className="tabular-nums">{mxn(s.total)}</span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Enganche / pago inicial</span>
          <span className="tabular-nums">{mxn(s.down_payment)}</span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Total pagado a la fecha</span>
          <span className="tabular-nums font-semibold text-emerald-700">{mxn(s.paid)}</span>
        </div>
        <div className="flex justify-between font-bold text-[#b4532a] pt-1 border-t border-neutral-200">
          <span>Saldo restante</span>
          <span className="tabular-nums">{mxn(s.balance)}</span>
        </div>
      </div>
    </div>
  );

  const signaturePad = (label: string, caption?: string) => (
    <div className="flex-1 min-w-[200px] pt-10">
      <div className="border-t border-neutral-400 pt-2 text-center">
        <p className="text-xs font-bold text-neutral-800">{label}</p>
        {caption && <p className="text-[10px] text-neutral-500 mt-0.5">{caption}</p>}
      </div>
    </div>
  );

  const activeInvoice = invoice ?? s.invoices?.[0] ?? null;
  const receipt = s.payments.find((p) => `recibo-${p.id}` === doc && !p.voided);

  let body: React.ReactNode = null;

  if (doc === 'factura') {
    const ivaPct = Number(settings?.iva_pct ?? 16);
    const invSub = activeInvoice?.subtotal ?? Number((s.total / (1 + ivaPct / 100)).toFixed(2));
    const invIva = activeInvoice?.iva ?? Number((s.total - invSub).toFixed(2));
    const invTotal = activeInvoice?.total ?? s.total;
    const invRfc = activeInvoice?.receptor_rfc ?? c?.rfc ?? 'XAXX010101000';
    const invRazon = activeInvoice?.receptor_nombre ?? c?.razon_social ?? c?.name ?? 'PÚBLICO EN GENERAL';
    const invRegimen = activeInvoice?.receptor_regimen ?? c?.regimen_fiscal ?? '616';
    const invCp = activeInvoice?.receptor_cp ?? c?.codigo_postal ?? biz.cp;
    const invUso = activeInvoice?.uso_cfdi ?? c?.uso_cfdi ?? 'G03';

    body = (
      <>
        {header('Pre-Factura / Comprobante CFDI 4.0', activeInvoice?.status === 'timbrada' ? 'CFDI Timbrado' : 'Pre-Comprobante Fiscal')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 text-xs">
          <div className="p-3 rounded-xl border border-neutral-200 bg-white space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#b4532a]">Emisor Fiscal</p>
            <p className="font-bold text-neutral-900">{biz.legalName}</p>
            <p>RFC: <span className="font-mono font-semibold">{biz.rfc}</span></p>
            <p>Régimen Fiscal: <span className="font-mono">{biz.regimen}</span> · Lugar Exp.: <span className="font-mono">{biz.cp}</span></p>
          </div>
          <div className="p-3 rounded-xl border border-neutral-200 bg-white space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#b4532a]">Receptor CFDI 4.0</p>
            <p className="font-bold text-neutral-900">{invRazon}</p>
            <p>RFC: <span className="font-mono font-semibold">{invRfc}</span> · CP: <span className="font-mono">{invCp}</span></p>
            <p>Régimen: <span className="font-mono">{invRegimen}</span> · Uso CFDI: <span className="font-mono">{invUso}</span></p>
          </div>
        </div>

        <div className="mb-5 overflow-hidden rounded-xl border border-neutral-200">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#231f1d] text-white">
                <th className="px-2.5 py-2 text-left">Clave SAT</th>
                <th className="px-2.5 py-2 text-center">Cant.</th>
                <th className="px-2.5 py-2 text-center">Unidad</th>
                <th className="px-2.5 py-2 text-left">Concepto</th>
                <th className="px-2.5 py-2 text-right">Valor Unit.</th>
                <th className="px-2.5 py-2 text-right">Importe</th>
              </tr>
            </thead>
            <tbody>
              {(activeInvoice?.items ?? s.items.map((it) => ({
                clave_prod_serv: '56101500',
                clave_unidad: 'H87',
                sku: it.sku,
                descripcion: it.name,
                cantidad: it.qty,
                valor_unitario: Number((it.unit_price / (1 + ivaPct / 100)).toFixed(2)),
                importe: Number(((it.unit_price * it.qty) / (1 + ivaPct / 100)).toFixed(2)),
              }))).map((it, idx) => (
                <tr key={`${it.sku}-${idx}`} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50'}>
                  <td className="px-2.5 py-2 font-mono text-[11px] border-t border-neutral-200">{it.clave_prod_serv}</td>
                  <td className="px-2.5 py-2 text-center tabular-nums border-t border-neutral-200">{it.cantidad}</td>
                  <td className="px-2.5 py-2 text-center font-mono border-t border-neutral-200">{it.clave_unidad}</td>
                  <td className="px-2.5 py-2 font-medium border-t border-neutral-200">{it.descripcion}</td>
                  <td className="px-2.5 py-2 text-right tabular-nums border-t border-neutral-200">{mxn(it.valor_unitario)}</td>
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums border-t border-neutral-200">{mxn(it.importe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start mb-4">
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-[11px] space-y-1 text-neutral-700">
            <p><strong>Forma de Pago SAT:</strong> {activeInvoice?.forma_pago ?? '01'} ({s.payments[0]?.method ?? 'efectivo'})</p>
            <p><strong>Método de Pago:</strong> {activeInvoice?.metodo_pago ?? (s.status === 'liquidada' ? 'PUE - Pago en una sola exhibición' : 'PPD - Pago en parcialidades')}</p>
            <p><strong>UUID / Folio Fiscal:</strong> <span className="font-mono">{(activeInvoice?.uuid ?? '') || 'Pendiente de timbrado PAC'}</span></p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1.5">
            <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums font-medium">{mxn(invSub)}</span></div>
            <div className="flex justify-between"><span>IVA Trasladado ({ivaPct}%)</span><span className="tabular-nums font-medium">{mxn(invIva)}</span></div>
            <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1.5 border-t border-neutral-200">
              <span>Total MXN</span>
              <span className="tabular-nums text-[#b4532a]">{mxn(invTotal)}</span>
            </div>
          </div>
        </div>
      </>
    );
  } else if (receipt) {
    const receiptIdx = s.payments.findIndex((p) => p.id === receipt.id);
    const paidUpToHere = s.payments
      .slice(0, receiptIdx + 1)
      .filter((p) => !p.voided)
      .reduce((acc, p) => acc + p.amount, 0);
    const progressPct = s.total > 0 ? Math.min(100, Math.round((s.paid / s.total) * 100)) : 100;

    body = (
      <>
        {header(`Recibo Oficial de Pago #${receipt.id}`, 'Comprobante de Abono')}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 text-xs">
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase text-emerald-800">Monto Recibido</p>
            <p className="text-xl font-extrabold text-emerald-900 tabular-nums mt-1">{mxn(receipt.amount)}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5 capitalize">Forma: {receipt.method}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] font-bold uppercase text-neutral-500">Detalle del Movimiento</p>
            <p className="font-semibold text-neutral-900 mt-1 capitalize">{receipt.concept}</p>
            <p className="text-[11px] text-neutral-600 mt-0.5">Fecha: {day(receipt.created_at)}</p>
            <p className="text-[11px] text-neutral-500">Acumulado: {mxn(paidUpToHere)}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#fdf6f2] border border-[#f5d0bf]">
            <p className="text-[10px] font-bold uppercase text-[#b4532a]">Avance de Liquidación</p>
            <p className="text-xl font-extrabold text-[#b4532a] tabular-nums mt-1">{progressPct}%</p>
            <p className="text-[11px] text-neutral-700 mt-0.5">Saldo restante: {mxn(s.balance)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad(`Recibió: ${receipt.user_name ?? biz.name}`, 'Cajero / Cobranza autorizada')}
          {signaturePad(c?.name ?? s.customer ?? 'Cliente', 'Conformidad del cliente')}
        </div>
      </>
    );
  } else if (doc === 'contrato') {
    const financingDiff = Math.max(0, s.total - (s.cash_price ?? s.subtotal));
    body = (
      <>
        {header('Contrato de Compraventa a Crédito', 'Documento Contractual')}
        {itemsTable}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 text-xs">
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Precio Contado</p>
            <p className="font-bold tabular-nums">{mxn(s.cash_price ?? s.subtotal)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Total Crédito</p>
            <p className="font-bold tabular-nums text-[#b4532a]">{mxn(s.total)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Enganche Inicial</p>
            <p className="font-bold tabular-nums">{mxn(s.down_payment)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Plan Pactado</p>
            <p className="font-bold">{s.num_payments ?? 0} pagos {s.frequency ?? ''}</p>
          </div>
        </div>

        {s.installments.length > 0 && (
          <div className="mb-5">
            <p className="text-xs font-bold text-neutral-800 mb-2 uppercase tracking-wide">Calendario de Amortización</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 text-[11px]">
              {s.installments.map((inst) => {
                const paid = Number(inst.paid ?? 0);
                const covered = paid >= inst.amount - 0.01;
                return (
                  <div
                    key={inst.number}
                    className={`p-2 rounded-lg border ${covered ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-white border-neutral-200 text-neutral-800'}`}
                  >
                    <div className="flex justify-between font-bold">
                      <span>#{inst.number}</span>
                      <span className="tabular-nums">{mxn(inst.amount)}</span>
                    </div>
                    <p className="text-[10px] text-neutral-500">{day(inst.due_date)} {covered ? '· Pagado' : ''}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-[11px] leading-relaxed text-neutral-700 space-y-1.5 mb-4">
          <p><strong>1. Objeto y Financiamiento:</strong> El comprador adquiere los muebles descritos bajo esquema de crédito con cargo financiero de {mxn(financingDiff)}.</p>
          <p><strong>2. Interés Moratorio:</strong> En caso de atraso en cualquier parcialidad, aplicará {biz.lateInterest}.</p>
          <p><strong>3. Liquidación Anticipada:</strong> {biz.creditTerms}</p>
        </div>

        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma del Comprador', c?.name ?? s.customer ?? 'Titular de la cuenta')}
          {signaturePad('Representante Autorizado', biz.legalName)}
        </div>
      </>
    );
  } else if (doc === 'pagare') {
    const lastDue = s.installments[s.installments.length - 1]?.due_date;
    const principal = Math.max(0, s.total - s.down_payment);
    body = (
      <>
        {header('Pagaré Mercantil Único', 'Título de Crédito')}
        <div className="p-5 rounded-2xl border-2 border-neutral-800 bg-[#fdfbf8] space-y-4 text-xs leading-relaxed text-neutral-800">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-neutral-300">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Bueno por</p>
              <p className="text-2xl font-extrabold font-mono text-neutral-900">{mxn(principal)} MXN</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Vencimiento</p>
              <p className="text-sm font-bold text-[#b4532a]">{lastDue ? day(lastDue) : 'A la vista'}</p>
            </div>
          </div>
          <p>
            Debe(mos) y pagaré(mos) incondicionalmente por este <strong>PAGARÉ</strong> a la orden de{' '}
            <strong>{biz.legalName}</strong> en la plaza de <strong>{biz.city}</strong>, la cantidad de{' '}
            <strong>{mxn(principal)} MXN</strong>, valor recibido en mercancía mobiliaria a entera satisfacción según folio{' '}
            <strong>{folioStr}</strong>, liquidable mediante {s.num_payments ?? 1} parcialidades {s.frequency ?? 'pactadas'}.
          </p>
          <p>
            La falta de pago puntual de cualquier abono dará por vencido anticipadamente el saldo insoluto y generará un interés moratorio de{' '}
            <strong>{biz.lateInterest}</strong> hasta su total liquidación.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 text-[11px]">
            <div>
              <p className="font-bold text-neutral-900">Datos del Suscriptor (Deudor)</p>
              <p>Nombre: {c?.name ?? s.customer ?? '—'}</p>
              <p>Teléfono: {c?.phone ?? s.phone ?? '—'}</p>
              <p>Domicilio: {address || '________________________________'}</p>
            </div>
            <div>
              <p className="font-bold text-neutral-900">Lugar y Fecha de Suscripción</p>
              <p>{biz.city}, a {day(s.created_at)}</p>
              <p className="mt-2 text-neutral-500">Acepto los términos y calendario del crédito.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma del Suscriptor / Deudor', c?.name ?? s.customer ?? '')}
          {signaturePad('Aval / Testigo (Opcional)', 'Nombre y firma')}
        </div>
      </>
    );
  } else if (doc === 'garantia') {
    body = (
      <>
        {header('Póliza de Garantía Oficial', 'Certificado de Calidad')}
        {itemsTable}
        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 leading-relaxed space-y-2 mb-4">
          <p className="font-bold text-[#b4532a] uppercase text-[11px]">Cobertura y Condiciones</p>
          <p>{biz.warranty}</p>
          <p className="text-neutral-600">
            Para hacer válida la garantía es indispensable presentar esta póliza o el folio de compra {folioStr} sin alteraciones.
          </p>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad('Sello y Autorización', biz.name)}
          {signaturePad('Recibí Póliza de Conformidad', c?.name ?? s.customer ?? 'Cliente')}
        </div>
      </>
    );
  } else if (doc === 'privacidad') {
    body = (
      <>
        {header('Aviso de Privacidad Integral', 'Protección de Datos')}
        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 leading-relaxed space-y-2 mb-4">
          <p><strong>Responsable:</strong> {biz.legalName}, con domicilio en {biz.address}, {biz.city}.</p>
          <p>{biz.privacy}</p>
          <p className="text-neutral-600">
            Usted tiene derecho a conocer, rectificar o cancelar sus datos personales directamente en sucursal o al teléfono {biz.phone}.
          </p>
        </div>
        {signaturePad('Firma de Consentimiento del Titular', c?.name ?? s.customer ?? 'Cliente')}
      </>
    );
  } else {
    body = (
      <>
        {header('Nota de Venta y Remisión', 'Comprobante Comercial')}
        {itemsTable}
        {totalsBlock}
        {s.notes && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
            <strong>Notas de venta / entrega:</strong> {s.notes}
          </div>
        )}
        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma de Recibido de Conformidad', c?.name ?? s.customer ?? 'Cliente')}
          {signaturePad(`Atendió: ${s.seller ?? biz.name}`, biz.name)}
        </div>
      </>
    );
  }

  return (
    <div className="bg-white text-neutral-900 p-6 sm:p-8 rounded-2xl border border-neutral-200 shadow-sm print:shadow-none print:border-0 print:p-0">
      {body}
      <div className="mt-8 pt-3 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-400">
        <span>Documento emitido por {biz.name} · Powered by Nova Furniture ERP</span>
        <span>Conserve este comprobante para aclaraciones, entregas y garantías</span>
      </div>
    </div>
  );
}

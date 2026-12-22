import type { SaleDetail } from '@lib/types';
import { BUSINESS } from '../../business';
import { useSettings } from '@hooks/useApi';
import { day, formatFolio, mxn } from '@lib/utils/format';

interface PrintDocsProps {
  sale: SaleDetail;
  doc: string;
}

export function PrintDocs({ sale: s, doc }: PrintDocsProps) {
  const { data: settings } = useSettings();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    legalName: settings?.legalName ?? BUSINESS.legalName,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
    lateInterest: settings?.lateInterest ?? BUSINESS.lateInterest,
    creditTerms: settings?.creditTerms ?? BUSINESS.creditTerms,
    warranty: settings?.warranty ?? BUSINESS.warranty,
    privacy: settings?.privacy ?? BUSINESS.privacy,
  };

  const c = s.customerData;
  const address = c ? [c.address, c.neighborhood, c.city].filter(Boolean).join(', ') : '';

  const header = (title: string) => (
    <div className="border-b border-neutral-300 pb-4 mb-4">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900">{biz.name}</h2>
          <p className="text-xs text-neutral-600">{biz.address} · Tel. {biz.phone}</p>
        </div>
        <div className="text-right">
          <h3 className="text-base font-bold text-neutral-900">{title}</h3>
          <p className="text-xs text-neutral-600 font-mono">Folio #{formatFolio(s.id)} · {day(s.created_at)}</p>
        </div>
      </div>
      <div className="mt-3 text-xs text-neutral-700 space-y-0.5">
        <p><strong>Cliente:</strong> {c?.name ?? s.customer ?? '—'} · <strong>Tel:</strong> {c?.phone ?? s.phone ?? '—'}</p>
        <p><strong>Domicilio:</strong> {address || '________________________________'}</p>
      </div>
    </div>
  );

  const itemsTable = (
    <table className="w-full text-xs border-collapse border border-neutral-300 mb-4">
      <thead>
        <tr className="bg-neutral-100">
          <th className="border border-neutral-300 px-2 py-1.5 text-left">Cant.</th>
          <th className="border border-neutral-300 px-2 py-1.5 text-left">Descripción</th>
          <th className="border border-neutral-300 px-2 py-1.5 text-right">Precio</th>
          <th className="border border-neutral-300 px-2 py-1.5 text-right">Importe</th>
        </tr>
      </thead>
      <tbody>
        {s.items.map((item) => (
          <tr key={item.id}>
            <td className="border border-neutral-300 px-2 py-1.5 tabular-nums">{item.qty}</td>
            <td className="border border-neutral-300 px-2 py-1.5">{item.name}</td>
            <td className="border border-neutral-300 px-2 py-1.5 text-right tabular-nums">{mxn(item.unit_price)}</td>
            <td className="border border-neutral-300 px-2 py-1.5 text-right tabular-nums">{mxn(item.qty * item.unit_price)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const totalsBlock = (
    <div className="text-xs space-y-1 text-right mb-6">
      <p>Subtotal: <span className="tabular-nums">{mxn(s.subtotal)}</span></p>
      {s.discount > 0 && <p>Descuento: <span className="tabular-nums">-{mxn(s.discount)}</span></p>}
      <p className="text-sm font-bold">Total: <span className="tabular-nums">{mxn(s.total)}</span></p>
      <p>Enganche / pago inicial: <span className="tabular-nums">{mxn(s.down_payment)}</span></p>
      <p>Pagado a la fecha: <span className="tabular-nums">{mxn(s.paid)}</span></p>
      <p className="font-bold">Saldo pendiente: <span className="tabular-nums">{mxn(s.balance)}</span></p>
    </div>
  );

  const signatureLine = (label: string) => (
    <div className="mt-12 pt-2 border-t border-neutral-400 w-64 text-center text-xs text-neutral-700">
      {label}
    </div>
  );

  const receipt = s.payments.find((p) => `recibo-${p.id}` === doc && !p.voided);

  let body: React.ReactNode = null;
  if (receipt) {
    body = (
      <>
        {header(`Recibo de pago #${receipt.id}`)}
        <div className="text-xs space-y-1.5 mb-6">
          <p><strong>Fecha del pago:</strong> {day(receipt.created_at)}</p>
          <p><strong>Concepto:</strong> {receipt.concept} · <strong>Forma de pago:</strong> {receipt.method}</p>
          <p className="text-sm font-bold pt-2">Monto recibido: {mxn(receipt.amount)}</p>
          <p>Saldo restante de la venta: {mxn(s.balance)}</p>
        </div>
        {signatureLine(`Recibió: ${receipt.user_name ?? 'Tienda'}`)}
      </>
    );
  } else if (doc === 'contrato') {
    body = (
      <>
        {header('Contrato de compraventa a crédito')}
        {itemsTable}
        <div className="text-xs space-y-1 mb-4">
          <p>Precio de contado: <strong>{mxn(s.cash_price ?? s.subtotal)}</strong> · Precio total a crédito: <strong>{mxn(s.total)}</strong></p>
          <p>Enganche: <strong>{mxn(s.down_payment)}</strong> · Plan: <strong>{s.num_payments ?? 0}</strong> pagos ({s.frequency ?? '—'})</p>
          <p>Interés moratorio: {biz.lateInterest}</p>
        </div>
        {s.installments.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] mb-4 p-2.5 border border-neutral-200 rounded">
            {s.installments.map((inst) => (
              <div key={inst.number}>
                Pago {inst.number}: {day(inst.due_date)} · <strong>{mxn(inst.amount)}</strong>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-neutral-700 mb-4">
          El comprador puede liquidar por anticipado. {biz.creditTerms}
        </p>
        <div className="flex flex-wrap gap-10">
          {signatureLine('Firma del comprador')}
          {signatureLine('Firma del vendedor')}
        </div>
      </>
    );
  } else if (doc === 'pagare') {
    const lastDue = s.installments[s.installments.length - 1]?.due_date;
    body = (
      <>
        {header('PAGARÉ')}
        <div className="text-xs space-y-3 leading-relaxed text-neutral-800">
          <p>
            Por este pagaré prometo pagar incondicionalmente a la orden de <strong>{biz.legalName}</strong>, en{' '}
            {biz.city}, la cantidad de <strong>{mxn(s.total - s.down_payment)}</strong>, a más tardar el{' '}
            <strong>{lastDue ? day(lastDue) : '________________'}</strong>.
          </p>
          <p>En caso de mora se causará un interés moratorio de {biz.lateInterest}.</p>
          <p>Lugar y fecha de suscripción: {biz.city}, {day(s.created_at)}.</p>
          <p>
            <strong>Suscriptor:</strong> {c?.name ?? s.customer}<br />
            <strong>Domicilio:</strong> {address || '________________________________'}
          </p>
        </div>
        {signatureLine('Firma del suscriptor')}
      </>
    );
  } else if (doc === 'garantia') {
    body = (
      <>
        {header('Póliza de garantía')}
        {itemsTable}
        <p className="text-xs text-neutral-800 leading-relaxed mb-4">{biz.warranty}</p>
        {signatureLine('Sello y firma de la tienda')}
      </>
    );
  } else if (doc === 'privacidad') {
    body = (
      <>
        {header('Aviso de privacidad')}
        <p className="text-xs text-neutral-800 leading-relaxed mb-4">{biz.privacy}</p>
        {signatureLine('Firma del cliente')}
      </>
    );
  } else {
    body = (
      <>
        {header('Nota de venta')}
        {itemsTable}
        {totalsBlock}
        {signatureLine('Firma de recibido')}
      </>
    );
  }

  return (
    <div className="bg-white text-neutral-900 p-6 rounded-xl border border-neutral-200 print:border-0 print:p-0">
      {body}
    </div>
  );
}

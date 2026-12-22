import { mxn, day } from '../api';
import { BUSINESS } from '../business';

// Los textos legales son BORRADORES: un abogado debe revisarlos antes de usarlos.
export function PrintDocs({ sale: s, doc }) {
  const c = s.customerData;
  const address = [c.address, c.neighborhood, c.city].filter(Boolean).join(', ');
  const header = (title) => (<>
    <h2>{BUSINESS.name}</h2>
    <p>{BUSINESS.address} · {BUSINESS.phone}</p>
    <h3>{title} · Folio {String(s.id).padStart(4, '0')} · {day(s.created_at)}</h3>
    <p>Cliente: {c.name} · Tel. {c.phone}<br />Domicilio: {address || '________________'}</p>
  </>);
  const items = (
    <table><thead><tr><th>Cant.</th><th>Descripción</th><th>Precio</th><th>Importe</th></tr></thead>
      <tbody>{s.items.map((i) => <tr key={i.id}><td>{i.qty}</td><td>{i.name}</td><td>{mxn(i.unit_price)}</td><td>{mxn(i.qty * i.unit_price)}</td></tr>)}</tbody></table>
  );
  const totals = <p>Subtotal: {mxn(s.subtotal)}<br />Descuento: {mxn(s.discount)}<br /><b>Total: {mxn(s.total)}</b><br />
    Enganche o pago inicial: {mxn(s.down_payment)}<br />Pagado a hoy: {mxn(s.paid)}<br /><b>Saldo: {mxn(s.balance)}</b></p>;
  const calendar = s.installments.map((i) => <div key={i.number}>Pago {i.number}: {day(i.due_date)} · {mxn(i.amount)}</div>);
  const sign = (who) => <p style={{ marginTop: 60 }}>______________________________<br />{who}</p>;

  const receipt = s.payments.find((p) => `recibo-${p.id}` === doc && !p.voided);
  if (receipt) {
    return <div className="print">{header(`Recibo de pago ${receipt.id}`)}
      <p>Fecha del pago: {day(receipt.created_at)}<br />Concepto: {receipt.concept} · Forma: {receipt.method}<br />
        <b>Recibido: {mxn(receipt.amount)}</b><br />Saldo actual de la venta: {mxn(s.balance)}</p>
      {sign(`Recibió: ${receipt.user_name}`)}</div>;
  }
  const docs = {
    nota: <>{header('Nota de venta')}{items}{totals}{sign('Firma de recibido')}</>,
    contrato: <>{header('Contrato de compraventa a crédito')}{items}
      <p>Precio de contado: {mxn(s.cash_price)}<br />Precio total a crédito: {mxn(s.total)}<br />
        Enganche: {mxn(s.down_payment)}<br />Número de pagos: {s.num_payments}, frecuencia {s.frequency}<br />
        Interés moratorio: {BUSINESS.lateInterest}</p>
      {calendar}
      <p>El comprador puede liquidar por anticipado. {BUSINESS.creditTerms}</p>
      {sign('Firma del comprador')}{sign('Firma del vendedor')}</>,
    pagare: <>{header('PAGARÉ')}
      <p>Por este pagaré prometo pagar incondicionalmente a la orden de <b>{BUSINESS.legalName}</b>, en {BUSINESS.city},
        la cantidad de <b>{mxn(s.total - s.down_payment)}</b> (______________________________________ pesos M.N.),
        a más tardar el <b>{day(s.installments.at(-1)?.due_date)}</b>.</p>
      <p>En caso de mora se causará un interés moratorio de {BUSINESS.lateInterest}.</p>
      <p>Lugar y fecha de suscripción: {BUSINESS.city}, {day(s.created_at)}.</p>
      <p>Suscriptor: {c.name}<br />Domicilio: {address}</p>{sign('Firma del suscriptor')}</>,
    garantia: <>{header('Póliza de garantía')}{items}<p>{BUSINESS.warranty}</p>{sign('Sello y firma de la tienda')}</>,
    privacidad: <>{header('Aviso de privacidad')}<p>{BUSINESS.privacy}</p>{sign('Firma del cliente')}</>,
  };
  return <div className="print">{docs[doc]}</div>;
}

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, mxn, day } from '../api';
import { useData, Table, Form, ActionButton } from '../ui';
import { PrintDocs } from './print';

const METHODS = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']];

export function Sales() {
  const [q, setQ] = useState('');
  const { data, error } = useData(`/sales?q=${encodeURIComponent(q)}`);
  return (<>
    <h1>Ventas</h1>
    <div className="card">
      <input placeholder="Folio, cliente o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="error">{error}</p>
      <Table rows={data} cols={[['Folio', (s) => <Link to={`/ventas/${s.id}`}>{String(s.id).padStart(4, '0')}</Link>],
        ['Fecha', (s) => day(s.created_at)], ['Cliente', 'customer'], ['Tipo', 'type'], ['Total', (s) => mxn(s.total)],
        ['Saldo', (s) => mxn(s.balance)], ['Atraso', (s) => (s.overdue > 0 ? <b className="error">{mxn(s.overdue)}</b> : '—')],
        ['Estado', 'status']]} />
    </div>
  </>);
}

function Cart({ products, items, setItems }) {
  return (<>
    <Form submit="Agregar" initial={{ qty: 1 }} fields={[['product_id', 'Producto',
      products.map((p) => [p.id, `${p.name} (disp. ${p.available}) ${mxn(p.price_cash)}`])], ['qty', 'Cantidad', 'number']]}
      onSubmit={async (v) => {
        const p = products.find((x) => x.id === Number(v.product_id));
        if (!p || !(Number(v.qty) > 0)) throw new Error('Elige producto y cantidad');
        if (items.some((i) => i.product_id === p.id)) throw new Error('Ese producto ya está en la lista');
        setItems([...items, { ...p, product_id: p.id, qty: Number(v.qty) }]);
      }} />
    <Table rows={items} empty="Agrega productos" cols={[['Producto', 'name'], ['Cantidad', 'qty'],
      ['Contado', (i) => mxn(i.price_cash * i.qty)], ['Crédito', (i) => mxn(i.price_credit * i.qty)],
      ['Nota', (i) => (i.qty > i.available ? 'Sobre pedido' : '')],
      ['', (i) => <button className="sec" onClick={() => setItems(items.filter((x) => x !== i))}>Quitar</button>]]} />
  </>);
}

export function NewSale() {
  const navigate = useNavigate();
  const customers = useData('/customers');
  const products = useData('/products');
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ type: 'contado', method: 'efectivo', discount: '', down_payment: '', num_payments: 12, frequency: 'quincenal' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const credit = form.type === 'credito';
  const sum = (f) => items.reduce((t, i) => t + i[f] * i.qty, 0);
  const total = sum(credit ? 'price_credit' : 'price_cash') - Number(form.discount || 0);
  const rest = total - Number(form.down_payment || 0);
  const select = (k, label, options) => <label>{label}<select value={form[k] ?? ''} onChange={set(k)}>
    <option value="">Elegir…</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const input = (k, label) => <label>{label}<input type="number" min="0" step="any" value={form[k]} onChange={set(k)} /></label>;

  return (<>
    <h1>Nueva venta</h1>
    <div className="card"><h3>1. Productos</h3><Cart products={products.data || []} items={items} setItems={setItems} /></div>
    <div className="card"><h3>2. Cliente y pago</h3>
      <div className="row">
        {select('customer_id', 'Cliente', (customers.data || []).map((c) => [c.id, `${c.name} · ${c.phone}`]))}
        {select('type', 'Tipo', [['contado', 'Contado'], ['credito', 'Crédito']])}
        {input('discount', 'Descuento ($)')}
        {select('method', credit ? 'Forma del enganche' : 'Forma de pago', METHODS)}
        {credit && <>{input('down_payment', 'Enganche')}{input('num_payments', 'Número de pagos')}
          {select('frequency', 'Cada', [['semanal', 'Semana'], ['quincenal', 'Quincena'], ['mensual', 'Mes']])}</>}
      </div>
      <p>Precio de contado: <b>{mxn(sum('price_cash'))}</b> · Total de esta venta: <b>{mxn(total)}</b></p>
      {credit && <p>Cargo por crédito: <b>{mxn(total - (sum('price_cash') - Number(form.discount || 0)))}</b> · Saldo: <b>{mxn(rest)}</b> en {form.num_payments} pagos de aprox. {mxn(rest / (form.num_payments || 1))}</p>}
      <ActionButton onClick={async () => {
        if (!form.customer_id) throw new Error('Elige un cliente');
        if (!confirm(`¿Registrar venta por ${mxn(total)}?`)) return;
        const { id } = await api('/sales', { ...form, items });
        navigate(`/ventas/${id}`);
      }}>Registrar venta</ActionButton>{' '}
      <ActionButton className="sec" onClick={async () => {
        if (!form.customer_id) throw new Error('Elige un cliente');
        await api('/quotes', { customer_id: form.customer_id, items });
        navigate('/cotizaciones');
      }}>Guardar como cotización</ActionButton>
    </div>
  </>);
}

export function Quotes() {
  const { data, error } = useData('/quotes');
  return (<>
    <h1>Cotizaciones</h1>
    <div className="card noprint"><p className="error">{error}</p>
      <Table rows={data} cols={[['#', 'id'], ['Cliente', 'customer'], ['Vendedor', 'seller'],
        ['Productos', (q) => q.items.map((i) => `${i.qty} x ${i.name}`).join(', ')],
        ['Contado', (q) => mxn(q.total_cash)], ['Crédito', (q) => mxn(q.total_credit)], ['Vigente hasta', (q) => day(q.valid_until)]]} />
      <button className="sec" onClick={() => window.print()}>Imprimir lista</button>
    </div>
  </>);
}

export function SaleDetail({ user }) {
  const { id } = useParams();
  const { data: s, error, reload } = useData(`/sales/${id}`);
  const users = useData(['admin', 'vendedor', 'bodega'].includes(user.role) ? '/users' : '/products');
  const [doc, setDoc] = useState('nota');
  if (error) return <p className="error">{error}</p>;
  if (!s) return <p>Cargando…</p>;
  const can = (...roles) => user.role === 'admin' || roles.includes(user.role);
  const pending = s.items.filter((i) => i.delivered_qty < i.qty);
  const delivered = s.items.filter((i) => i.delivered_qty > 0);

  return (<>
    <div className="noprint">
      <h1>Folio {String(s.id).padStart(4, '0')} · {s.status}</h1>
      <div className="kpis">
        <div>Total<b>{mxn(s.total)}</b></div><div>Pagado<b>{mxn(s.paid)}</b></div>
        <div>Saldo<b>{mxn(s.balance)}</b></div><div>Atraso<b className={s.overdue > 0 ? 'error' : ''}>{mxn(s.overdue)}</b></div>
      </div>
      <div className="card"><p>{s.customer} · {s.phone} · vendió {s.seller}{s.discount > 0 && ` · descuento ${mxn(s.discount)}`}</p>
        <Table rows={s.items} cols={[['Producto', 'name'], ['Cantidad', 'qty'], ['Precio', (i) => mxn(i.unit_price)], ['Entregado', 'delivered_qty']]} />
      </div>
      {s.status === 'activa' && can('vendedor', 'cobrador') && <div className="card"><h3>Capturar pago recibido</h3>
        <Form submit="Capturar" initial={{ method: 'efectivo' }} fields={[['amount', 'Monto', 'number'], ['method', 'Forma', METHODS]]}
          onSubmit={async (v) => { await api(`/sales/${id}/payments`, v); reload(); }} />
      </div>}
      {s.installments.length > 0 && <div className="card"><h3>Calendario de pagos</h3>
        <Table rows={s.installments} cols={[['Pago', 'number'], ['Vence', (i) => day(i.due_date)], ['Monto', (i) => mxn(i.amount)], ['Cubierto', (i) => mxn(i.paid)]]} />
      </div>}
      <div className="card"><h3>Pagos recibidos</h3>
        <Table rows={s.payments} cols={[['Recibo', 'id'], ['Fecha', (p) => day(p.created_at)], ['Concepto', 'concept'], ['Forma', 'method'],
          ['Monto', (p) => (p.voided ? <s>{mxn(p.amount)}</s> : mxn(p.amount))], ['Recibió', 'user_name'],
          ['', (p) => (p.voided ? `Anulado: ${p.void_reason}` : can() && <ActionButton className="sec" onClick={async () => {
            const reason = prompt('Motivo de la anulación');
            if (reason) { await api(`/payments/${p.id}/void`, { reason }); reload(); }
          }}>Anular</ActionButton>)]]} />
      </div>
      <div className="card"><h3>Entregas</h3>
        <Table rows={s.deliveries} cols={[['#', 'id'], ['Fecha', (d) => day(d.scheduled_date)], ['Ruta', 'route'], ['Estado', 'status'], ['Recibió', 'received_by']]} />
        {s.status !== 'cancelada' && pending.length > 0 && can('vendedor', 'bodega') && <>
          <h3>Programar entrega</h3>
          <Form submit="Programar" initial={{ stop_order: 1 }} fields={[['scheduled_date', 'Fecha', 'date'],
            ['driver_id', 'Repartidor', (users.data || []).filter((u) => u.role === 'repartidor' && u.active).map((u) => [u.id, u.name])],
            ['route', 'Ruta'], ['stop_order', 'Parada', 'number'],
            ...pending.map((i) => [`i${i.id}`, `${i.name} (faltan ${i.qty - i.delivered_qty})`, 'number'])]}
            onSubmit={async (v) => {
              const items = pending.filter((i) => Number(v[`i${i.id}`]) > 0).map((i) => ({ sale_item_id: i.id, qty: Number(v[`i${i.id}`]) }));
              await api('/deliveries', { ...v, sale_id: s.id, items }); reload();
            }} />
        </>}
      </div>
      {delivered.length > 0 && can('vendedor', 'bodega') && <div className="card"><h3>Reportar garantía</h3>
        <Form submit="Registrar" fields={[['sale_item_id', 'Producto', delivered.map((i) => [i.id, i.name])], ['issue', 'Problema']]}
          onSubmit={async (v) => { await api('/warranties', v); alert('Garantía registrada'); }} />
      </div>}
      <div className="card row">
        <label>Documento<select value={doc} onChange={(e) => setDoc(e.target.value)}>
          <option value="nota">Nota de venta</option>
          {s.type === 'credito' && <><option value="contrato">Contrato de crédito</option><option value="pagare">Pagaré</option></>}
          {s.payments.filter((p) => !p.voided).map((p) => <option key={p.id} value={`recibo-${p.id}`}>Recibo {p.id} · {mxn(p.amount)}</option>)}
          <option value="garantia">Póliza de garantía</option><option value="privacidad">Aviso de privacidad</option>
        </select></label>
        <button onClick={() => window.print()}>Imprimir</button>
        {s.status !== 'cancelada' && can() && <ActionButton className="sec" onClick={async () => {
          const reason = prompt('Motivo de la cancelación');
          if (!reason) return;
          const refund = prompt(`¿Cuánto se devuelve en efectivo? (pagado: ${mxn(s.paid)})`, '0');
          if (refund === null) return;
          await api(`/sales/${id}/cancel`, { reason, refund }); reload();
        }}>Cancelar venta</ActionButton>}
      </div>
    </div>
    <PrintDocs sale={s} doc={doc} />
  </>);
}

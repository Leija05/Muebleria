import { Link } from 'react-router-dom';
import { api, mxn } from '../api';
import { useData, Table, Form, ActionButton } from '../ui';

export function Dashboard() {
  const { data: d, error } = useData('/dashboard');
  if (!d) return <p className="error">{error || 'Cargando…'}</p>;
  return (<>
    <h1>Resumen</h1>
    <div className="kpis">
      {[['Ventas de hoy', d.sales_today], ['Cobrado hoy', d.collected_today], ['Por cobrar', d.receivable], ['Atrasado', d.overdue],
        ['Por pagar a proveedores', d.payable], ['Inventario a costo', d.inventory_value]].map(([t, v]) => <div key={t}>{t}<b>{mxn(v)}</b></div>)}
      <div>Entregas pendientes<b>{d.pending_deliveries}</b></div>
    </div>
    <div className="card"><h3>Existencia baja</h3><Table rows={d.low_stock} cols={[['Clave', 'sku'], ['Producto', 'name'], ['Hay', 'stock'], ['Mínimo', 'min_stock']]} /></div>
    <div className="card"><h3>Ventas y comisiones del mes</h3><Table rows={d.by_seller} cols={[['Vendedor', 'seller'], ['Ventas', 'sales'], ['Total', (x) => mxn(x.total)], ['Comisión', (x) => mxn(x.commission)]]} /></div>
  </>);
}

export function Collections() {
  const { data, error, reload } = useData('/collections');
  const pending = useData('/pending-payments');
  return (<>
    <h1>Pagos por capturar</h1>
    <div className="card"><p className="error">{pending.error}</p>
      <Table rows={pending.data} empty="Sin avisos de repartidores" cols={[['Folio', (x) => <Link to={`/ventas/${x.sale_id}`}>{x.sale_id}</Link>],
        ['Cliente', 'customer'], ['Repartidor', 'driver'], ['Monto avisado', (x) => (x.reported_amount ? mxn(x.reported_amount) : 'No lo anotó')],
        ['', (x) => <span className="row">
          <ActionButton onClick={async () => {
            const amount = prompt('Monto realmente recibido', x.reported_amount || '');
            if (!amount) return;
            const method = prompt('Forma: efectivo, tarjeta o transferencia', 'efectivo');
            if (!method) return;
            await api(`/pending-payments/${x.id}/capture`, { amount, method }); pending.reload(); reload();
          }}>Capturar</ActionButton>
          <ActionButton className="sec" onClick={async () => {
            const reason = prompt('¿Por qué se descarta? (solo administrador)');
            if (reason) { await api(`/pending-payments/${x.id}/dismiss`, { reason }); pending.reload(); }
          }}>Descartar</ActionButton>
        </span>]]} />
    </div>
    <h1>Cobranza atrasada</h1>
    <div className="card"><p className="error">{error}</p>
      <Table rows={data} empty="Nadie tiene atrasos" cols={[['Folio', (s) => <Link to={`/ventas/${s.id}`}>{s.id}</Link>], ['Cliente', 'customer'],
        ['Teléfono', 'phone'], ['Atraso', (s) => mxn(s.overdue)], ['Saldo', (s) => mxn(s.balance)]]} />
    </div>
  </>);
}

export function Cash() {
  const { data: d, error, reload } = useData('/cash');
  if (!d) return <p className="error">{error || 'Cargando…'}</p>;
  return (<>
    <h1>Caja de hoy</h1>
    <div className="kpis"><div>Efectivo que debe haber<b>{mxn(d.expected)}</b></div>
      {d.closing && <div>Corte hecho, diferencia<b>{mxn(d.closing.counted - d.closing.expected)}</b></div>}</div>
    <div className="card"><h3>Ingresos</h3><Table rows={d.income} cols={[['Recibo', 'id'], ['Folio', 'folio'], ['Concepto', 'concept'], ['Forma', 'method'], ['Monto', (x) => mxn(x.amount)], ['Recibió', 'user_name']]} /></div>
    <div className="card"><h3>Gastos y salidas</h3><Table rows={d.expenses} cols={[['Concepto', 'concept'], ['Forma', 'method'], ['Monto', (x) => mxn(x.amount)]]} />
      <Form submit="Registrar gasto" initial={{ method: 'efectivo' }} fields={[['concept', 'Concepto'], ['amount', 'Monto', 'number'],
        ['method', 'Forma', [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta']]]]}
        onSubmit={async (v) => { await api('/expenses', v); reload(); }} /></div>
    {!d.closing && <div className="card"><h3>Corte de caja</h3>
      <Form submit="Cerrar el día" fields={[['counted', 'Efectivo contado', 'number']]} onSubmit={async (v) => { await api('/cash/close', v); reload(); }} /></div>}
  </>);
}

export function Warranties({ user }) {
  const { data, error, reload } = useData('/warranties');
  const canEdit = ['admin', 'bodega'].includes(user.role);
  return (<>
    <h1>Garantías</h1>
    <div className="card"><p className="error">{error}</p>
      <Table rows={data} cols={[['#', 'id'], ['Folio', 'folio'], ['Cliente', 'customer'], ['Producto', 'product'], ['Problema', 'issue'],
        ['Estado', 'status'], ['Solución', 'resolution'],
        ['', (w) => canEdit && <ActionButton className="sec" onClick={async () => {
          const status = prompt('Estado: abierta, en_proveedor, resuelta o rechazada', w.status);
          if (!status) return;
          const resolution = prompt('Solución o nota', w.resolution || '');
          await api(`/warranties/${w.id}`, { status, resolution }, 'PUT'); reload();
        }}>Actualizar</ActionButton>]]} />
    </div>
  </>);
}

export function Users() {
  const { data, reload } = useData('/users');
  return (<>
    <h1>Usuarios</h1>
    <div className="card"><Form fields={[['username', 'Usuario'], ['name', 'Nombre'], ['password', 'Contraseña (8+)', 'password'],
      ['role', 'Puesto', ['admin', 'vendedor', 'cobrador', 'repartidor', 'bodega'].map((r) => [r, r])], ['commission_pct', 'Comisión %', 'number']]}
      onSubmit={async (v) => { await api('/users', v); reload(); }} /></div>
    <div className="card"><Table rows={data} cols={[['Usuario', 'username'], ['Nombre', 'name'], ['Puesto', 'role'], ['Comisión %', 'commission_pct'],
      ['', (u) => <ActionButton className="sec" onClick={async () => { await api(`/users/${u.id}/active`, { active: !u.active }, 'PUT'); reload(); }}>
        {u.active ? 'Desactivar' : 'Activar'}</ActionButton>]]} /></div>
  </>);
}

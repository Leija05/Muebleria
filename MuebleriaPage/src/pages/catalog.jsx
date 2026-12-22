import { useState } from 'react';
import { api, mxn, day } from '../api';
import { useData, Table, Form, ActionButton } from '../ui';

export function Customers({ user }) {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const { data, error, reload } = useData(`/customers?q=${encodeURIComponent(q)}`);
  const admin = user.role === 'admin';
  const canEdit = admin || user.role === 'vendedor';
  const fields = [['name', 'Nombre'], ['phone', 'Teléfono'], ['address', 'Calle y número'], ['neighborhood', 'Colonia'],
    ['city', 'Ciudad'], ['references_text', 'Referencias']];
  return (<>
    <h1>Clientes</h1>
    {canEdit && <div className="card"><h3>{edit ? `Editar: ${edit.name}` : 'Cliente nuevo'}</h3>
      <Form key={edit?.id || 'new'} fields={fields} initial={edit || {}} onSubmit={async (v) => {
        await api(edit ? `/customers/${edit.id}` : '/customers', v, edit ? 'PUT' : 'POST'); setEdit(null); reload();
      }} />
      {edit && admin && <><h3>Crédito</h3>
        <Form key={`c${edit.id}`} initial={edit} submit="Guardar crédito" fields={[['id_checked', 'Identificación revisada', 'checkbox'],
          ['credit_approved', 'Crédito aprobado', 'checkbox'], ['credit_limit', 'Límite', 'number']]}
          onSubmit={async (v) => { await api(`/customers/${edit.id}/credit`, v, 'PUT'); setEdit(null); reload(); }} /></>}
    </div>}
    <div className="card">
      <input placeholder="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="error">{error}</p>
      <Table rows={data} cols={[['Nombre', 'name'], ['Teléfono', 'phone'], ['Colonia', 'neighborhood'],
        ['Crédito', (c) => (c.credit_approved ? mxn(c.credit_limit) : 'No aprobado')],
        ['', (c) => canEdit && <button className="sec" onClick={() => setEdit(c)}>Editar</button>]]} />
    </div>
  </>);
}

export function Products({ user }) {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const { data, error, reload } = useData(`/products?q=${encodeURIComponent(q)}`);
  const admin = user.role === 'admin';
  const fields = [['sku', 'Clave'], ['name', 'Nombre'], ['model', 'Modelo'], ['color', 'Color'], ['size', 'Medida'],
    ['cost', 'Costo', 'number'], ['price_cash', 'Precio contado', 'number'], ['price_credit', 'Precio crédito', 'number'],
    ['min_stock', 'Existencia mínima', 'number']];
  return (<>
    <h1>Inventario</h1>
    {admin && <div className="card"><h3>{edit ? `Editar ${edit.sku}` : 'Producto nuevo'}</h3>
      <Form key={edit?.id || 'new'} fields={fields} initial={edit || {}} onSubmit={async (v) => {
        await api(edit ? `/products/${edit.id}` : '/products', v, edit ? 'PUT' : 'POST'); setEdit(null); reload();
      }} />
    </div>}
    {(admin || user.role === 'bodega') && data && <div className="card"><h3>Ajuste por conteo, merma o carga inicial</h3>
      <Form submit="Ajustar" fields={[['id', 'Producto', data.map((p) => [p.id, `${p.sku} ${p.name}`])],
        ['qty', 'Cantidad (+ o −)', 'number'], ['reason', 'Motivo']]}
        onSubmit={async (v) => { await api(`/products/${v.id}/adjust`, v); reload(); }} />
    </div>}
    <div className="card">
      <input placeholder="Buscar por clave o nombre" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="error">{error}</p>
      <Table rows={data} cols={[['Clave', 'sku'], ['Producto', (p) => [p.name, p.model, p.color, p.size].filter(Boolean).join(' · ')],
        ['Contado', (p) => mxn(p.price_cash)], ['Crédito', (p) => mxn(p.price_credit)], ['Existencia', 'stock'],
        ['Apartado', 'reserved'], ['Disponible', 'available'],
        ['', (p) => admin && <button className="sec" onClick={() => setEdit(p)}>Editar</button>]]} />
    </div>
  </>);
}

export function Purchases({ user }) {
  const purchases = useData('/purchases');
  const suppliers = useData('/suppliers');
  const products = useData('/products');
  const [items, setItems] = useState([]);
  const admin = user.role === 'admin';
  return (<>
    <h1>Compras y proveedores</h1>
    {admin && <>
      <div className="card"><h3>Proveedor nuevo</h3>
        <Form fields={[['name', 'Nombre'], ['phone', 'Teléfono'], ['contact', 'Contacto']]}
          onSubmit={async (v) => { await api('/suppliers', v); suppliers.reload(); }} />
      </div>
      <div className="card"><h3>Pedido nuevo</h3>
        <Form submit="Agregar producto" fields={[['product_id', 'Producto', (products.data || []).map((p) => [p.id, p.name])],
          ['qty', 'Cantidad', 'number'], ['cost', 'Costo unitario', 'number']]}
          onSubmit={async (v) => {
            if (!v.product_id || !(v.qty > 0) || !(v.cost >= 0)) throw new Error('Completa los datos');
            setItems([...items, v]);
          }} />
        <Table rows={items} empty="Sin productos en el pedido" cols={[
          ['Producto', (i) => products.data.find((p) => p.id === Number(i.product_id))?.name], ['Cantidad', 'qty'], ['Costo', (i) => mxn(i.cost)],
          ['', (i) => <button className="sec" onClick={() => setItems(items.filter((x) => x !== i))}>Quitar</button>]]} />
        <Form submit="Guardar pedido" fields={[['supplier_id', 'Proveedor', (suppliers.data || []).map((s) => [s.id, s.name])],
          ['expected_date', 'Llega el', 'date']]}
          onSubmit={async (v) => { await api('/purchases', { ...v, items }); setItems([]); purchases.reload(); }} />
      </div>
    </>}
    <div className="card">
      <Table rows={purchases.data} cols={[['#', 'id'], ['Proveedor', 'supplier'], ['Productos', 'detail'],
        ['Llega', (c) => day(c.expected_date)], ['Total', (c) => mxn(c.total)], ['Se debe', (c) => mxn(c.total - c.paid)],
        ['Estado', 'status'],
        ['', (c) => <span className="row">
          {c.status === 'pedida' && <ActionButton onClick={async () => { await api(`/purchases/${c.id}/receive`, {}); purchases.reload(); }}>Recibir</ActionButton>}
          {admin && c.paid < c.total && <ActionButton className="sec" onClick={async () => {
            const amount = prompt('¿Cuánto se le paga (transferencia)?');
            if (amount) { await api(`/purchases/${c.id}/pay`, { amount }); purchases.reload(); }
          }}>Pagar</ActionButton>}
        </span>]]} />
    </div>
  </>);
}

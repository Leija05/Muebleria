import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, day } from '../api';
import { useData, Table, ActionButton } from '../ui';

export function Deliveries({ user }) {
  const [date, setDate] = useState('');
  const { data, error, reload } = useData(`/deliveries?date=${date}`);
  const move = async (d, status) => {
    const body = { status };
    if (status === 'entregada') body.received_by = prompt('¿Quién recibe?');
    if (status === 'fallida') body.notes = prompt('¿Por qué no se entregó?');
    if (body.received_by === null || body.notes === null) return;
    if (status === 'entregada') body.paid = confirm('¿El cliente pagó? Aceptar = sí, Cancelar = no. El saldo no cambia hasta capturarlo en Cobranza.');
    await api(`/deliveries/${d.id}/status`, body); reload();
  };
  const open = (d) => ['programada', 'en_ruta'].includes(d.status) && ['admin', 'bodega', 'repartidor'].includes(user.role);
  return (<>
    <h1>Entregas y rutas</h1>
    <div className="card">
      <label className="noprint">Fecha (vacío = todas las pendientes)<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <p className="error">{error}</p>
      <Table rows={data} cols={[['Fecha', (d) => day(d.scheduled_date)], ['Ruta', 'route'], ['Parada', 'stop_order'], ['Repartidor', 'driver'],
        ['Folio', (d) => (user.role === 'repartidor' ? d.sale_id : <Link to={`/ventas/${d.sale_id}`}>{d.sale_id}</Link>)],
        ['Cliente', 'customer'], ['Teléfono', 'phone'],
        ['Dirección', (d) => <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`}>{d.address}</a>],
        ['Lleva', 'detail'], ['Estado', 'status'],
        ['', (d) => open(d) && <span className="row noprint">
          {d.status === 'programada' && <ActionButton className="sec" onClick={() => move(d, 'en_ruta')}>En ruta</ActionButton>}
          <ActionButton onClick={() => move(d, 'entregada')}>Entregada</ActionButton>
          <ActionButton className="sec" onClick={() => move(d, 'fallida')}>No se pudo</ActionButton>
        </span>]]} />
      <button className="sec noprint" onClick={() => window.print()}>Imprimir hoja de ruta</button>
    </div>
  </>);
}

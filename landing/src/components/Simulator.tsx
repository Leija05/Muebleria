import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { brand, formatMoney, simPlans, simProducts } from '../config';

export function Simulator() {
  const [cart, setCart] = useState<Record<number, number>>({ 1: 1, 2: 1 });
  const [planId, setPlanId] = useState<(typeof simPlans)[number]['id']>('mensual');

  const units = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const total = simProducts.reduce((sum, item) => sum + (cart[item.id] ?? 0) * item.price, 0);
  const plan = simPlans.find((item) => item.id === planId) ?? simPlans[0];
  const installment = Math.round(total / plan.payments);

  function updateQty(id: number, delta: number) {
    setCart((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + delta) }));
  }

  return (
    <div className="note" aria-label="Simulador de nota de venta">
      <div className="note-head">
        <img src={brand.logo} alt="" width={32} height={32} />
        <div className="note-head-text">
          <strong>NOTA DE VENTA</strong>
          <span className="mono">Folio 0184 · Mobiko</span>
        </div>
        <span className="mono note-head-right">Ejemplo</span>
      </div>

      <div className="sim-items">
        {simProducts.map((item) => {
          const qty = cart[item.id] ?? 0;
          return (
            <div className={`sim-item${qty > 0 ? ' selected' : ''}`} key={item.id}>
              <div>
                <div className="sim-item-name">{item.name}</div>
                <div className="sim-item-price">{formatMoney(item.price)}</div>
              </div>
              <div className="sim-stepper">
                <button
                  type="button"
                  className="sim-step-btn"
                  onClick={() => updateQty(item.id, -1)}
                  aria-label={`Quitar ${item.name}`}
                >
                  <Minus size={12} />
                </button>
                <span className="sim-qty" aria-live="polite">{qty}</span>
                <button
                  type="button"
                  className="sim-step-btn"
                  onClick={() => updateQty(item.id, 1)}
                  aria-label={`Agregar ${item.name}`}
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sim-plans" role="group" aria-label="Frecuencia de abono">
        {simPlans.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`sim-plan${item.id === planId ? ' active' : ''}`}
            aria-pressed={item.id === planId}
            onClick={() => setPlanId(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="sim-metrics" aria-live="polite">
        <div>
          <div className="mono sim-metric-label">Total nota · {units} pzas</div>
          <div className="sim-metric-value">{formatMoney(total)}</div>
        </div>
        <div>
          <div className="mono sim-metric-label">Abono {plan.label.toLowerCase()}</div>
          <div className="sim-metric-value">{formatMoney(installment)}</div>
        </div>
      </div>

      <div className="note-foot">
        <div>
          <span className="note-status">{total > 0 ? 'Al corriente' : 'Agrega un mueble'}</span>
          <span className="note-subnote">Crédito sin intereses ordinarios</span>
        </div>
        <div className={`seal${total === 0 ? ' seal-muted' : ''}`} aria-hidden="true">
          {total > 0 ? (
            <>
              AL
              <br />
              DÍA
            </>
          ) : (
            <>
              COTIZA
              <br />
              HOY
            </>
          )}
        </div>
      </div>
    </div>
  );
}

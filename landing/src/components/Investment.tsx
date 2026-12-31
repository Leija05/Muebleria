import { ArrowRight } from 'lucide-react';
import { basePrices, conditions, formatMoney, plans } from '../config';
import { Reveal } from './Reveal';

export function Investment() {
  return (
    <section className="invest" id="inversion">
      <div className="wrap">
        <Reveal>
          <div className="section-head">
            <h2>Inversión clara</h2>
            <span className="mono">Precios base y plazos con descuento</span>
          </div>
          <div className="base-strip">
            {basePrices.map((item) => (
              <div className="base-item" key={item.label}>
                <div className="mono">{item.label}</div>
                <div className="base-value">{formatMoney(item.value)}</div>
                <div className="base-detail">{item.detail}</div>
              </div>
            ))}
          </div>
        </Reveal>

        <div className="plans">
          {plans.map((plan) => (
            <article className={`plan${plan.featured ? ' featured' : ''}`} key={plan.id}>
              {plan.saving > 0 && (
                <span className="plan-badge">
                  <span className="spark" aria-hidden="true" />
                  Ahorras {formatMoney(plan.saving)}
                </span>
              )}
              <h3 className="plan-name">{plan.name}</h3>
              <div className="plan-total">{formatMoney(plan.total)}</div>
              <div className="plan-includes">{plan.includes}</div>
              <p className="plan-detail">{plan.detail}</p>
              <a className={`btn${plan.featured ? ' btn-gold' : ' btn-secondary'}`} href="#contacto">
                Solicitar licencia
                <ArrowRight size={15} />
              </a>
            </article>
          ))}
        </div>

        <Reveal delay={60}>
          <ul className="conditions">
            {conditions.map((condition) => (
              <li key={condition}>
                <span className="spark" aria-hidden="true" />
                <span>{condition}</span>
              </li>
            ))}
          </ul>
          <p className="invest-note">
            Precios en pesos mexicanos. El IVA se define en la cotización y el contrato.
            Cada licencia se activa con el código único de tu computadora y permite 2 usos: web/escritorio y app móvil.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

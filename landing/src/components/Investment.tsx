import { ArrowRight, CheckCircle2, Cloud, Laptop, Minus, Plus, ShieldCheck } from 'lucide-react';
import { basePrices, conditions, extraComputerPrice, formatMoney, implementation, implementationIncludes, plans } from '../config';
import { Reveal } from './Reveal';

interface InvestmentProps {
  computers: number;
  onChangeComputers: (count: number) => void;
  onSelectPlan: (planId: string) => void;
}

export function Investment({ computers, onChangeComputers, onSelectPlan }: InvestmentProps) {
  const extraCount = Math.max(0, computers - 1);
  const extraCost = extraCount * extraComputerPrice;

  return (
    <section className="invest" id="inversion">
      <div className="wrap">
        <Reveal>
          <div className="section-head">
            <h2>Inversión clara</h2>
            <span className="mono">Precios base, equipo adicional y plazos con descuento</span>
          </div>
          <div className="base-strip">
            {basePrices.map((item) => (
              <div className="base-item" key={item.label}>
                <div className="mono">{item.label}</div>
                <div className="base-value">{formatMoney(item.value)}</div>
                <div className="base-detail">{item.detail}</div>
              </div>
            ))}
            <div className="base-item computers-card">
              <div className="mono">Computadoras</div>
              <div className="computers-controls">
                <button
                  type="button"
                  className="sim-step-btn"
                  onClick={() => onChangeComputers(Math.max(1, computers - 1))}
                  aria-label="Restar computadora"
                >
                  <Minus size={14} />
                </button>
                <span className="computers-qty" aria-live="polite">
                  <Laptop size={18} />
                  {computers}
                </span>
                <button
                  type="button"
                  className="sim-step-btn"
                  onClick={() => onChangeComputers(Math.min(50, computers + 1))}
                  aria-label="Agregar computadora"
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className="base-detail">
                {extraCount === 0
                  ? `1ª PC incluida · +${formatMoney(extraComputerPrice)} c/adicional`
                  : `+${extraCount} adicional(es): +${formatMoney(extraCost)}`}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={40}>
          <div className="impl-box">
            <div className="impl-head">
              <div>
                <span className="mono">¿Qué incluye la implementación ({formatMoney(implementation)})?</span>
                <h3>Dejamos el sistema operando para tu mueblería desde el día uno</h3>
              </div>
              <span className="impl-tag">2 meses de soporte y cambios gratis</span>
            </div>
            <div className="impl-grid">
              {implementationIncludes.map((item) => (
                <div className="impl-item" key={item.title}>
                  <CheckCircle2 size={18} className="impl-icon" aria-hidden="true" />
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="cloud-banner">
              <div className="cloud-banner-left">
                <span className="cloud-icon-pill" aria-hidden="true">
                  <Cloud size={18} />
                </span>
                <div>
                  <strong>Infraestructura en la nube incluida en tu renta</strong>
                  <p>
                    Backend dedicado y base de datos respaldada incluidos: sincronización en tiempo real entre sucursales, tienda web, escritorio y app móvil sin comprar servidores.
                  </p>
                </div>
              </div>
              <span className="cloud-badge mono">
                <ShieldCheck size={14} aria-hidden="true" />
                Respaldo automático 24/7
              </span>
            </div>
          </div>
        </Reveal>

        <div className="plans">
          {plans.map((plan) => {
            const finalTotal = plan.total + extraCost;
            return (
              <article className={`plan${plan.featured ? ' featured' : ''}`} key={plan.id}>
                {plan.saving > 0 && (
                  <span className="plan-badge">
                    <span className="spark" aria-hidden="true" />
                    Ahorras {formatMoney(plan.saving)}
                  </span>
                )}
                <h3 className="plan-name">{plan.name}</h3>
                <div className="plan-total">{formatMoney(finalTotal)}</div>
                <div className="plan-includes">
                  {plan.includes} · {computers} computadora{computers === 1 ? '' : 's'}
                </div>
                <p className="plan-detail">{plan.detail}</p>
                {extraCost > 0 && (
                  <p className="plan-extra-note mono">
                    Plan {formatMoney(plan.total)} + {extraCount} PC adicional ({formatMoney(extraCost)})
                  </p>
                )}
                <a
                  className={`btn${plan.featured ? ' btn-gold' : ' btn-secondary'}`}
                  href="#contacto"
                  onClick={() => onSelectPlan(plan.id)}
                >
                  Solicitar licencia
                  <ArrowRight size={15} />
                </a>
              </article>
            );
          })}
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
            Cada licencia incluye 1 computadora base (2 usos: web/escritorio y app móvil) y puedes sumar computadoras adicionales por +{formatMoney(extraComputerPrice)} c/u.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

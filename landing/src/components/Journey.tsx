import { journey } from '../config';
import { Reveal } from './Reveal';

export function Journey() {
  return (
    <section className="journey" id="recorrido">
      <div className="wrap">
        <Reveal>
          <div className="section-head">
            <h2>Tu venta, de principio a fin</h2>
            <span className="mono">Un mismo folio para todo el equipo</span>
          </div>
        </Reveal>
        <Reveal delay={60}>
          <div className="journey-rail">
            {journey.map((step) => (
              <div className="journey-step" key={step.number}>
                <div className="journey-dot">{step.number}</div>
                <span className="mono journey-role">{step.role}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

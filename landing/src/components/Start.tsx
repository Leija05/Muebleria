import { startSteps } from '../config';
import { Reveal } from './Reveal';

export function Start() {
  return (
    <section className="start" id="arranque">
      <div className="wrap">
        <Reveal>
          <div className="section-head">
            <h2>Cómo arrancamos</h2>
            <span className="mono">De la primera reunión a tu operación</span>
          </div>
        </Reveal>
        <Reveal delay={60}>
          <div className="start-grid">
            {startSteps.map((step, index) => (
              <div className="start-item" key={step.title}>
                <div className="start-num">0{index + 1}</div>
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

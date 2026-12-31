import { ArrowRight } from 'lucide-react';
import { Simulator } from './Simulator';

export function Hero() {
  return (
    <section className="hero" id="inicio">
      <img className="hero-photo" src="/images/hero.jpg" alt="" fetchPriority="high" />
      <div className="hero-scrim" aria-hidden="true" />
      <div className="wrap hero-grid">
        <div>
          <div className="mono eyebrow">
            <span className="spark" aria-hidden="true" />
            Software para mueblerías · Mobiko
          </div>
          <h1>Vende más muebles. Cobra con orden.</h1>
          <p className="hero-sub">
            Ventas a crédito, cobranza, entregas con evidencia, showroom 3D e IA en un solo sistema.
          </p>
          <div className="hero-actions">
            <a className="btn btn-gold" href="#inversion">
              Ver inversión
              <ArrowRight size={16} />
            </a>
            <a className="btn btn-ghost-light" href="#por-que">
              Ver por qué Mobiko
            </a>
          </div>
          <div className="mono hero-caption">
            <span className="spark" aria-hidden="true" />
            Web · Celular · Escritorio
          </div>
        </div>

        <Simulator />
      </div>
      <a className="mono scroll-cue" href="#por-que" aria-label="Desplazarse al contenido">
        <span className="scroll-cue-line" aria-hidden="true" />
        Descubre Mobiko
      </a>
    </section>
  );
}

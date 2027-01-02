import { ArrowRight, Cloud } from 'lucide-react';
import { images } from '../config';
import { Simulator } from './Simulator';

export function Hero() {
  return (
    <section className="hero" id="inicio">
      <img className="hero-photo" src={images.hero} alt="" fetchPriority="high" />
      <div className="hero-scrim" aria-hidden="true" />
      <div className="wrap hero-grid">
        <div>
          <div className="mono eyebrow">
            <span className="spark" aria-hidden="true" />
            Software para mueblerías · Mobiko
          </div>
          <h1>Vende más muebles. Cobra con orden.</h1>
          <p className="hero-sub">
            Ventas a crédito, cobranza, entregas con GPS y evidencia, comparador y showroom 3D e IA con backend y base de datos en la nube incluidos.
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
          <div className="hero-pills">
            <span className="hero-pill mono">
              <Cloud size={14} aria-hidden="true" />
              Backend y BD en la nube incluidos
            </span>
            <span className="hero-pill mono">
              <span className="spark" aria-hidden="true" />
              Web · Celular · Escritorio
            </span>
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

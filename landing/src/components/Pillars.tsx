import { extras, pillars } from '../config';
import { Reveal } from './Reveal';

export function Pillars() {
  return (
    <div id="por-que">
      {pillars.map((pillar) => (
        <section className={`pillar ${pillar.className}`} key={pillar.title}>
          <div className="pillar-media">
            <img src={pillar.image} alt={pillar.alt} loading="lazy" />
            <div className="pillar-chip">
              <span className="spark" aria-hidden="true" />
              {pillar.chip}
            </div>
          </div>
          <Reveal className="reveal-fill">
            <div className="pillar-copy">
              <div className="mono">
                <span className="spark" aria-hidden="true" />
                {pillar.eyebrow}
              </div>
              <h2>{pillar.title}</h2>
              <p>{pillar.text}</p>
            </div>
          </Reveal>
        </section>
      ))}

      <section className="extras">
        <div className="wrap">
          <Reveal>
            <div className="extra-grid">
              {extras.map((extra, index) => (
                <div className="extra" key={extra.title}>
                  <span className="extra-num">0{index + 1}</span>
                  <h3>{extra.title}</h3>
                  <p>{extra.text}</p>
                </div>
              ))}
            </div>
            <div className="platform-ribbon">
              <span>
                <strong>Mobiko</strong> reúne ventas, crédito, cobranza, bodega, entregas y 3D en un solo lugar.
              </span>
              <span className="mono">Web · Celular · Escritorio</span>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

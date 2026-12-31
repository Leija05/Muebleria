import { images, screens } from '../config';
import { Reveal } from './Reveal';

const tags = ['Foto a modelo 3D', 'Almacén por zonas', 'Simulador de espacios', 'Asistente de IA', 'Fichas por WhatsApp'];

export function Screens() {
  return (
    <>
      <section className="screens" id="plataformas">
        <div className="wrap">
          <Reveal>
            <div className="section-head">
              <h2>Mobiko en cada pantalla</h2>
              <span className="mono">La misma información para todos</span>
            </div>
          </Reveal>
          <div className="screen-grid">
            {screens.map((screen, index) => (
              <Reveal key={screen.name} delay={index * 50}>
                <article className="screen-card">
                  <span className="mono screen-num">0{index + 1}</span>
                  <h3>{screen.name}</h3>
                  <span className="mono screen-where">{screen.where}</span>
                  <p>{screen.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="spotlight">
        <div className="spotlight-media">
          <img src={images.showroom} alt="Sala con sofá curvo y acabados de madera" loading="lazy" />
        </div>
        <Reveal>
          <div className="spotlight-copy">
            <div className="mono">
              <span className="spark" aria-hidden="true" />
              Showroom 3D e IA
            </div>
            <h2>Muestra el mueble antes de venderlo.</h2>
            <p>
              Toma una foto, obtén el modelo 3D con medidas y acabados, arma el espacio con tu cliente
              y genera la cotización desde el mismo lugar.
            </p>
            <div className="spotlight-tags">
              {tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

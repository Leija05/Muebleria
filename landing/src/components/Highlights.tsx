import { highlights } from '../config';

export function Highlights() {
  return (
    <section className="highlights" aria-label="Puntos clave">
      <div className="wrap highlight-grid">
        {highlights.map((item) => (
          <div className="highlight" key={item.label}>
            <span className="highlight-value">{item.value}</span>
            <span className="highlight-label">{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

import { brand, contactEmail, contactPhone, navLinks, proposalDate } from '../config';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <img src={brand.logo} alt="" width={28} height={28} />
          <span className="mono">Propuesta del {proposalDate}</span>
        </div>
        <div className="footer-links mono">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
          <a href="#contacto">Contacto</a>
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
          <a href={`tel:${contactPhone}`}>{contactPhone}</a>
        </div>
      </div>
    </footer>
  );
}

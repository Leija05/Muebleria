import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { brand, navLinks } from '../config';

type NavbarProps = { activeSection: string };

export function Navbar({ activeSection }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;';
    document.body.prepend(sentinel);
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
      sentinel.remove();
    };
  }, []);

  return (
    <header className={`nav${scrolled ? ' scrolled' : ''}`}>
      <div className="wrap nav-inner">
        <a href="#inicio" className="brand">
          <img className="brand-logo" src={brand.logo} alt="" width={36} height={36} />
          <span className="brand-wordmark">
            <strong>{brand.name}</strong>
            <span>{brand.subtitle}</span>
          </span>
        </a>
        <nav className="nav-links" aria-label="Principal">
          {navLinks.map((link) => {
            const id = link.href.slice(1);
            return (
              <a
                key={link.href}
                href={link.href}
                className={activeSection === id ? 'active' : undefined}
                aria-current={activeSection === id ? 'true' : undefined}
              >
                {link.label}
              </a>
            );
          })}
        </nav>
        <a className="btn btn-gold btn-sm" href="#contacto">
          Agendar demo
          <ArrowRight size={14} />
        </a>
      </div>
    </header>
  );
}

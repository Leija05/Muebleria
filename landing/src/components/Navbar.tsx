import { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { brand, navLinks } from '../config';

type NavbarProps = { activeSection: string };

export function Navbar({ activeSection }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header className={`nav${scrolled ? ' scrolled' : ''}`}>
      <div className="wrap nav-inner">
        <a href="#inicio" className="brand" onClick={() => setMenuOpen(false)}>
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
        <div className="nav-actions">
          <a className="btn btn-gold btn-sm nav-cta" href="#contacto">
            Agendar demo
            <ArrowRight size={14} />
          </a>
          <button
            type="button"
            className="nav-toggle"
            aria-label={menuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="nav-drawer" aria-label="Navegación móvil">
          <div className="wrap nav-drawer-inner">
            {navLinks.map((link) => {
              const id = link.href.slice(1);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={activeSection === id ? 'active' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </a>
              );
            })}
            <a className="btn btn-gold btn-sm" href="#contacto" onClick={() => setMenuOpen(false)}>
              Agendar demo
              <ArrowRight size={14} />
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}

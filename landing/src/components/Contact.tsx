import { useState, type FormEvent } from 'react';
import { ArrowRight, Mail, Phone } from 'lucide-react';
import { brand, contactEmail, contactPhone, contactWhatsApp, images, plans } from '../config';
import { Reveal } from './Reveal';

export function Contact() {
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [contact, setContact] = useState('');
  const [planId, setPlanId] = useState<string>(plans[2].id);
  const [deviceCode, setDeviceCode] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];

  function buildMessage() {
    return [
      `Hola, me interesa comprar la licencia "${selectedPlan.name}" (${selectedPlan.includes}).`,
      `Nombre: ${name.trim() || '—'}`,
      `Negocio: ${business.trim() || '—'}`,
      `Contacto: ${contact.trim() || '—'}`,
      deviceCode.trim() ? `Código de computadora: ${deviceCode.trim().toUpperCase()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !contact.trim()) {
      setError('Completa tu nombre y un medio de contacto.');
      return;
    }
    setError('');
    setReady(true);
    const subject = encodeURIComponent(`Licencia ${selectedPlan.name} · ${brand.name}`);
    const body = encodeURIComponent(buildMessage());
    window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
  }

  function handleWhatsApp() {
    window.open(`https://wa.me/${contactWhatsApp}?text=${encodeURIComponent(buildMessage())}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <section className="contact" id="contacto">
      <img className="contact-photo" src={images.showroom} alt="" loading="lazy" />
      <div className="contact-scrim" aria-hidden="true" />
      <div className="wrap contact-grid">
        <Reveal>
          <div className="contact-copy">
            <div className="contact-brand">
              <img src={brand.logo} alt="" width={44} height={44} />
              <strong>{brand.name}</strong>
            </div>
            <h2>Menos papel. Más ventas cerradas.</h2>
            <p>
              Solicita tu licencia o agenda una demostración con datos de ejemplo y conoce el sistema en acción.
              Al abrir el sistema por primera vez verás el código único de tu computadora; envíalo junto con el plan elegido.
            </p>
            <div className="contact-direct" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20 }}>
              <a href={`mailto:${contactEmail}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Mail size={15} /> {contactEmail}
              </a>
              <a href={`tel:${contactPhone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Phone size={15} /> {contactPhone}
              </a>
            </div>
          </div>
        </Reveal>
        <Reveal delay={60}>
          <form className="contact-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="mono" htmlFor="name">Tu nombre</label>
              <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label className="mono" htmlFor="business">Nombre de tu mueblería</label>
              <input id="business" type="text" autoComplete="organization" value={business} onChange={(e) => setBusiness(e.target.value)} />
            </div>
            <div className="field">
              <label className="mono" htmlFor="contact">Correo o teléfono</label>
              <input id="contact" type="text" autoComplete="email" value={contact} onChange={(e) => setContact(e.target.value)} />
            </div>
            <div className="field">
              <label className="mono" htmlFor="plan">Licencia de interés</label>
              <select id="plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · ${plan.total.toLocaleString('es-MX')} MXN
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="mono" htmlFor="device-code">Código de computadora (si ya lo tienes)</label>
              <input id="device-code" type="text" value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} placeholder="NF-XXXX-XXXX-XXXX-XXXX" />
            </div>
            <div className="form-foot">
              <button className="btn btn-accent" type="submit">
                Enviar por correo
                <ArrowRight size={15} />
              </button>
              <button className="btn btn-secondary" type="button" onClick={handleWhatsApp}>
                WhatsApp {contactPhone}
              </button>
              {error && <p className="form-error" role="alert">{error}</p>}
              {ready && <p className="form-status" role="status">Tu mensaje está listo en el correo.</p>}
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

import { useState, type FormEvent } from 'react';
import { ArrowRight, Mail, Phone } from 'lucide-react';
import { brand, contactEmail, contactPhone, contactWhatsApp, extraComputerPrice, formatMoney, images, plans } from '../config';
import { Reveal } from './Reveal';

interface ContactProps {
  computers: number;
  onChangeComputers: (count: number) => void;
  selectedPlanId: string;
  onChangePlanId: (planId: string) => void;
}

export function Contact({ computers, onChangeComputers, selectedPlanId, onChangePlanId }: ContactProps) {
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [contact, setContact] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const extraCount = Math.max(0, computers - 1);
  const extraCost = extraCount * extraComputerPrice;
  const totalWithComputers = selectedPlan.total + extraCost;

  function buildMessage() {
    return [
      `Hola, me interesa comprar la licencia "${selectedPlan.name}" (${selectedPlan.includes}).`,
      `Computadoras a instalar: ${computers}${extraCount > 0 ? ` (+${extraCount} adicional(es))` : ''}`,
      `Total estimado: ${formatMoney(totalWithComputers)}`,
      `Nombre: ${name.trim() || '—'}`,
      `Negocio: ${business.trim() || '—'}`,
      `Contacto: ${contact.trim() || '—'}`,
      deviceCode.trim() ? `Código de computadora: ${deviceCode.trim().toUpperCase()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  function formatDeviceInput(raw: string) {
    const pure = raw.toUpperCase().trim().replace(/^NF[-\s]*/, '').replace(/[^0-9A-F]/g, '').slice(0, 16);
    if (!pure) return '';
    const groups = pure.match(/.{1,4}/g) ?? [];
    return `NF-${groups.join('-')}`;
  }

  function sendLeadToBackend() {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const base = metaEnv?.VITE_API_URL ?? '';
    if (!base) return;
    void fetch(`${base.replace(/\/$/, '')}/api/public/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        business: business.trim() || undefined,
        contact: contact.trim(),
        plan_id: selectedPlan.id,
        computers_count: computers,
        device_code: deviceCode.trim() || undefined,
        estimated_total: totalWithComputers,
      }),
    }).catch(() => undefined);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !contact.trim()) {
      setError('Completa tu nombre y un medio de contacto.');
      return;
    }
    const codeDigits = deviceCode.replace(/[^0-9A-Fa-f]/g, '');
    if (deviceCode.trim() && codeDigits.length !== 16) {
      setError('Si ingresas el código de computadora, verifica que tenga los 16 caracteres (NF-XXXX-XXXX-XXXX-XXXX).');
      return;
    }
    setError('');
    setReady(true);
    sendLeadToBackend();
    const subject = encodeURIComponent(`Licencia ${selectedPlan.name} (${computers} PC) · ${brand.name}`);
    const body = encodeURIComponent(buildMessage());
    window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
  }

  function handleWhatsApp() {
    if (!name.trim() || !contact.trim()) {
      setError('Completa tu nombre y un medio de contacto antes de abrir WhatsApp.');
      setReady(false);
      return;
    }
    const codeDigits = deviceCode.replace(/[^0-9A-Fa-f]/g, '');
    if (deviceCode.trim() && codeDigits.length !== 16) {
      setError('Si ingresas el código de computadora, verifica que tenga los 16 caracteres (NF-XXXX-XXXX-XXXX-XXXX).');
      return;
    }
    setError('');
    setReady(true);
    sendLeadToBackend();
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
              Al abrir el sistema por primera vez verás el código único de tu computadora; envíalo junto con el plan elegido y el total de equipos.
            </p>
            <div className="contact-direct">
              <a href={`mailto:${contactEmail}`}>
                <Mail size={15} /> {contactEmail}
              </a>
              <a href={`tel:${contactPhone}`}>
                <Phone size={15} /> {contactPhone}
              </a>
            </div>
          </div>
        </Reveal>
        <Reveal delay={60}>
          <form className="contact-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="mono" htmlFor="name">Tu nombre</label>
              <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setError(''); setReady(false); }} />
            </div>
            <div className="field">
              <label className="mono" htmlFor="business">Nombre de tu mueblería</label>
              <input id="business" type="text" autoComplete="organization" value={business} onChange={(e) => { setBusiness(e.target.value); setReady(false); }} />
            </div>
            <div className="field">
              <label className="mono" htmlFor="contact">Correo o teléfono</label>
              <input id="contact" type="text" autoComplete="off" inputMode="text" placeholder="Ej. correo@muebleria.mx o 867..." value={contact} onChange={(e) => { setContact(e.target.value); setError(''); setReady(false); }} />
            </div>
            <div className="contact-row-2">
              <div className="field">
                <label className="mono" htmlFor="plan">Licencia de interés</label>
                <select id="plan" value={selectedPlanId} onChange={(e) => onChangePlanId(e.target.value)}>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · ${(plan.total + extraCost).toLocaleString('es-MX')} MXN
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="mono" htmlFor="computers-count">Computadoras</label>
                <input
                  id="computers-count"
                  type="number"
                  min={1}
                  max={50}
                  value={computers}
                  onChange={(e) => onChangeComputers(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                />
              </div>
            </div>
            <div className="contact-total-pill mono">
              Total con {computers} PC{computers === 1 ? '' : 's'}: <strong>{formatMoney(totalWithComputers)}</strong>
            </div>
            <p className="contact-reassure mono">
              Incluye implementación, logotipo, catálogo 3D, capacitación y backend + base de datos en la nube.
            </p>
            <div className="field">
              <label className="mono" htmlFor="device-code">Código de computadora (si ya lo tienes)</label>
              <input
                id="device-code"
                type="text"
                value={deviceCode}
                onChange={(e) => {
                  setDeviceCode(formatDeviceInput(e.target.value));
                  setError('');
                  setReady(false);
                }}
                placeholder="NF-XXXX-XXXX-XXXX-XXXX"
              />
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
              {ready && <p className="form-status" role="status">Preparamos tu mensaje para enviar con tu aplicación seleccionada.</p>}
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

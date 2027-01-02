import { useState } from 'react';
import { Box, CheckCircle2, Globe, Laptop, MapPin, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { images, screens } from '../config';
import { Reveal } from './Reveal';

const tags = ['Foto a modelo 3D', 'Comparador 3D de muebles', 'Simulador de espacios', 'Asistente de IA', 'Fichas por WhatsApp'];
const icons = [Globe, Smartphone, Laptop];

const previewTabs = [
  {
    id: 'web',
    label: 'Tienda Web',
    icon: Globe,
    badge: 'Operación en sucursal',
    title: 'Ventas a contado o crédito con score y cortes diarios',
    bullets: [
      'Cálculo automático de enganche, abonos y 20% máximo en venta de contado',
      'Expediente 360° del cliente y Solicitud de Crédito lista en 1 página PDF',
      'Caja diaria protegida al cerrar el corte de turno',
    ],
    stats: [
      { label: 'Descuento contado', value: 'Hasta 20%' },
      { label: 'Frecuencias', value: 'Sem · Quin · Men' },
      { label: 'PDF original', value: 'Carta / Ticket' },
    ],
  },
  {
    id: 'mobile',
    label: 'App Móvil Reparto',
    icon: Smartphone,
    badge: 'En la calle y entregas',
    title: 'Rutas optimizadas con GPS en vivo, checklist y firma táctil',
    bullets: [
      'Inicio de ruta con ubicación en vivo hasta el regreso a sucursal',
      'Firma de recibido dentro del recuadro sin desbordes ni pérdida de saldo',
      'Aviso directo de cobro contra entrega para captura segura en oficina',
    ],
    stats: [
      { label: 'Activación móvil', value: 'Solo token NF1' },
      { label: 'Evidencia', value: 'GPS + Firma' },
      { label: 'Roles', value: 'Reparto · Cobro' },
    ],
  },
  {
    id: 'desktop',
    label: 'Escritorio Windows',
    icon: Laptop,
    badge: 'Instalador .exe dedicado',
    title: 'Rendimiento nativo con actualizaciones automáticas en tienda',
    bullets: [
      'Código único persistente por computadora vinculado a tu licencia NF-',
      'Aviso discreto de nueva versión con opción de instalar al momento',
      'Etiquetas de precios editables con tu logotipo y exportación PDF limpia',
    ],
    stats: [
      { label: 'Plataforma', value: 'Windows (.exe)' },
      { label: 'Código PC', value: 'NF-XXXX estable' },
      { label: 'Sincronización', value: 'Nube en vivo' },
    ],
  },
  {
    id: 'showroom',
    label: 'Showroom 3D / Foto a 3D',
    icon: Box,
    badge: 'Venta consultiva visual',
    title: 'De fotografía real a modelo 3D con medidas y acabados',
    bullets: [
      'Toma foto al mueble, genera el modelo 3D y gira o inspecciona medidas',
      'Compara dos modelos lado a lado con acabados roble, nogal o tela',
      'Genera descripción comercial lista para enviar al cliente por WhatsApp',
    ],
    stats: [
      { label: 'Motor 3D', value: 'Tiempo real + Móvil' },
      { label: 'Cotas', value: 'Ancho · Alto · Prof' },
      { label: 'WhatsApp', value: 'Ficha al cliente' },
    ],
  },
] as const;

interface ScreensProps {
  onTryDemo?: () => void;
}

export function Screens({ onTryDemo }: ScreensProps) {
  const [activeTab, setActiveTab] = useState<(typeof previewTabs)[number]['id']>('web');
  const currentPreview = previewTabs.find((tab) => tab.id === activeTab) ?? previewTabs[0];
  const PreviewIcon = currentPreview.icon;

  return (
    <>
      <section className="screens" id="plataformas">
        <div className="wrap">
          <Reveal>
            <div className="section-head">
              <h2>Mobiko en cada pantalla</h2>
              <span className="mono">La misma información en la nube para todos</span>
            </div>
          </Reveal>

          <div className="screen-grid">
            {screens.map((screen, index) => {
              const Icon = icons[index] ?? Globe;
              const linkedTab = previewTabs[index]?.id ?? 'web';
              return (
                <Reveal key={screen.name} delay={index * 50} className="reveal-fill">
                  <button
                    type="button"
                    className={`screen-card${activeTab === linkedTab ? ' is-selected' : ''}`}
                    onClick={() => setActiveTab(linkedTab)}
                  >
                    <div className="screen-card-top">
                      <span className="mono screen-num">0{index + 1}</span>
                      <span className="screen-icon-box" aria-hidden="true">
                        <Icon size={17} />
                      </span>
                    </div>
                    <h3>{screen.name}</h3>
                    <span className="mono screen-where">{screen.where}</span>
                    <p>{screen.text}</p>
                  </button>
                </Reveal>
              );
            })}
          </div>

          <Reveal delay={90}>
            <div className="showcase-panel">
              <div className="showcase-tabs" role="tablist" aria-label="Vistas interactivas del sistema">
                {previewTabs.map((tab) => {
                  const TabIcon = tab.icon;
                  const isActive = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`showcase-tab${isActive ? ' active' : ''}`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      <TabIcon size={15} aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="showcase-body" role="tabpanel">
                <div className="showcase-copy">
                  <span className="mono showcase-badge">
                    <Sparkles size={13} aria-hidden="true" />
                    {currentPreview.badge}
                  </span>
                  <h3>{currentPreview.title}</h3>
                  <ul className="showcase-list">
                    {currentPreview.bullets.map((bullet) => (
                      <li key={bullet}>
                        <CheckCircle2 size={16} className="showcase-check" aria-hidden="true" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="showcase-stats">
                    {currentPreview.stats.map((stat) => (
                      <div className="showcase-stat" key={stat.label}>
                        <span className="mono">{stat.label}</span>
                        <strong>{stat.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="showcase-mockup" aria-hidden="true">
                  <div className="mockup-bar">
                    <span className="mockup-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="mono">
                      <PreviewIcon size={12} /> {currentPreview.label} · Nova Furniture
                    </span>
                  </div>
                  <div className="mockup-canvas">
                    <div className="mockup-row-head">
                      <strong>{currentPreview.badge}</strong>
                      <span className="mockup-pill">
                        <ShieldCheck size={12} /> En línea
                      </span>
                    </div>
                    <div className="mockup-cards">
                      {currentPreview.stats.map((stat) => (
                        <div className="mockup-tile" key={stat.label}>
                          <span>{stat.label}</span>
                          <b>{stat.value}</b>
                        </div>
                      ))}
                    </div>
                    <div className="mockup-footer">
                      <span>
                        <MapPin size={13} /> America/Matamoros · MXN
                      </span>
                      <a
                        className="mockup-chip"
                        href="#contacto"
                        onClick={() => onTryDemo?.()}
                      >
                        Probar demo 7 días →
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="spotlight">
        <div className="spotlight-media">
          <img src={images.showroom} alt="Sala con sofá curvo y acabados de madera" loading="lazy" />
        </div>
        <Reveal className="reveal-fill">
          <div className="spotlight-copy">
            <div className="mono">
              <span className="spark" aria-hidden="true" />
              Showroom 3D e IA
            </div>
            <h2>Muestra y compara el mueble antes de venderlo.</h2>
            <p>
              Toma una foto, obtén el modelo 3D con medidas exactas, compara dos modelos lado a lado
              con distintos acabados y genera la cotización desde el mismo lugar.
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

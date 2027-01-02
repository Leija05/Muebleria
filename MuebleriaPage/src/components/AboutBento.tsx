import { Compass, Eye, HeartHandshake, ShieldCheck, Truck } from 'lucide-react';

interface AboutBentoProps {
  storeName: string;
  storeCity: string;
}

const PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Calidad garantizada',
    desc: 'Maderas tratadas, herrajes reforzados y tapices seleccionados para uso diario.',
  },
  {
    icon: HeartHandshake,
    title: 'Trato directo y claro',
    desc: 'Crédito propio sin intereses ordinarios ni letras pequeñas en cada abono.',
  },
  {
    icon: Truck,
    title: 'Entrega cuidadosa',
    desc: 'Coordinamos tu envío hasta tu domicilio con revisión completa de piezas.',
  },
];

export function AboutBento({ storeName, storeCity }: AboutBentoProps) {
  return (
    <section id="nosotros" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 rounded-3xl bg-[#231d18] text-[#f6efe7] p-7 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#d4a662]">Nuestra esencia</span>
            <h2 className="font-display text-3xl font-bold leading-tight">
              Más que muebles, creamos hogares cómodos en {storeCity}.
            </h2>
            <p className="text-sm text-stone-300 leading-relaxed">
              En <strong>{storeName}</strong> acompañamos a cada familia desde que elige su sala o recámara hasta que
              queda instalada en su casa, con asesoría honesta y crédito directo accesible.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
              Crédito propio
            </span>
            <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
              Precios en MXN
            </span>
            <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
              Atención personalizada
            </span>
          </div>
        </div>

        <div id="mision-vision" className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-7 space-y-3">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#b4532a]/10 text-[#b4532a]">
              <Compass className="h-5 w-5" />
            </div>
            <h3 className="text-xl font-extrabold">Nuestra Misión</h3>
            <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              Ofrecer muebles funcionales, duraderos y con gran diseño a precios justos, brindando crédito directo sin
              intereses y un servicio cercano desde la tienda hasta la entrega en tu hogar.
            </p>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-7 space-y-3">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#d4a662]/15 text-[#b4532a] dark:text-[#d4a662]">
              <Eye className="h-5 w-5" />
            </div>
            <h3 className="text-xl font-extrabold">Nuestra Visión</h3>
            <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              Consolidarnos como la mueblería más confiable de Nuevo Laredo y la región, destacando por la calidad de
              nuestro catálogo, transparencia financiera y puntualidad en cada entrega.
            </p>
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-white/90 dark:bg-[#241e1a]/90 border border-stone-200/80 dark:border-stone-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-extrabold text-xs">
                    <Icon className="h-4 w-4 text-[#b4532a] shrink-0" /> {pillar.title}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">{pillar.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

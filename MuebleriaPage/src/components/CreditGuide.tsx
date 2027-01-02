import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: '¿El crédito tiene intereses o comisiones escondidas?',
    a: 'No. Nuestro crédito directo es sin intereses ordinarios base: pagas el precio de crédito dividido en abonos fijos semanales, quincenales o mensuales.',
  },
  {
    q: '¿Qué documentos necesito para solicitar crédito en sucursal?',
    a: 'Solo INE vigente del solicitante, comprobante de domicilio reciente (máximo 3 meses) y comprobante de ingresos.',
  },
  {
    q: '¿Puedo obtener descuento si pago de contado?',
    a: 'Sí. En pagos de contado en sucursal aplicamos precios preferenciales de hasta 20% respecto al precio de crédito según el modelo.',
  },
  {
    q: '¿Hacen entregas a domicilio y armado?',
    a: 'Sí. Coordinamos rutas de entrega en Nuevo Laredo y revisamos contigo las piezas al llegar a tu domicilio.',
  },
];

export function CreditGuide() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      id="credito"
      className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-8 space-y-8"
    >
      <div>
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">Crédito directo</span>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">¿Cómo tramitar tu crédito en 3 pasos?</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">
            1
          </span>
          <h3 className="font-extrabold text-sm">Elige tu mueble</h3>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Revisa medidas, material y calcula si prefieres pagos semanales, quincenales o mensuales.
          </p>
        </div>
        <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">
            2
          </span>
          <h3 className="font-extrabold text-sm">Requisitos sencillos</h3>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Presenta INE vigente, comprobante de domicilio reciente (máximo 3 meses) y comprobante de ingresos en sucursal.
          </p>
        </div>
        <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">
            3
          </span>
          <h3 className="font-extrabold text-sm">Recibe en casa</h3>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Programamos la ruta de entrega hasta tu domicilio con revisión y garantía directa de mueblería.
          </p>
        </div>
      </div>

      <div className="pt-4 border-t border-stone-200/80 dark:border-stone-800 space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-stone-500">Preguntas frecuentes</h3>
        <div className="divide-y divide-stone-200/80 dark:divide-stone-800 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="bg-[#f8f5f0]/50 dark:bg-[#191512]/50">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-stone-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <p className="px-4 pb-4 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { ArrowUpRight, MessageCircle, Sofa, Sparkles } from 'lucide-react';
import { formatMxn } from '../api';
import type { ProductItem } from '../types';

interface HeroProps {
  storeName: string;
  storeCity: string;
  productCount: number;
  featured: ProductItem | null;
  loading: boolean;
  waGeneral: string | null;
  formatDims: (p: ProductItem) => string;
  onInspectFeatured: (p: ProductItem) => void;
}

export function Hero({
  storeName,
  storeCity,
  productCount,
  featured,
  loading,
  waGeneral,
  formatDims,
  onInspectFeatured,
}: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-stone-200/80 dark:border-stone-800 bg-gradient-to-b from-[#fffdf9] via-[#faf6f0] to-[#f8f5f0] dark:from-[#221c17] dark:via-[#1c1713] dark:to-[#191512]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6 nova-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b4532a]/25 bg-[#b4532a]/10 text-[#b4532a] dark:text-[#d4a662] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5" /> Mueblería de confianza en {storeCity}
          </span>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.06]">
            Diseño cálido y durable para tu hogar,{' '}
            <span className="text-[#b4532a] dark:text-[#d4a662]">con crédito sin intereses.</span>
          </h1>

          <p className="text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed max-w-2xl">
            En <strong>{storeName}</strong> seleccionamos salas, recámaras, comedores y mobiliario de alta resistencia.
            Compra de contado con descuento preferencial o estrena hoy con abonos claros a tu medida.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#catalogo"
              className="inline-flex items-center gap-2 rounded-xl bg-[#b4532a] hover:bg-[#933e23] text-white font-bold text-sm px-6 py-3.5 shadow-sm transition-all hover:-translate-y-0.5"
            >
              Explorar catálogo en vivo <ArrowUpRight className="h-4 w-4" />
            </a>
            {waGeneral && (
              <a
                href={waGeneral}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#241e1a] hover:border-[#b4532a] px-5 py-3.5 text-sm font-bold transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" /> Hablar con un asesor
              </a>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-stone-200/80 dark:border-stone-800 max-w-xl">
            <div>
              <p className="text-xl sm:text-2xl font-black text-[#b4532a] dark:text-[#d4a662]">0%</p>
              <p className="text-[11px] font-semibold text-stone-500">Interés ordinario</p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400">20%</p>
              <p className="text-[11px] font-semibold text-stone-500">Ahorro al contado</p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-black">{productCount || '—'}</p>
              <p className="text-[11px] font-semibold text-stone-500">Modelos en línea</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 nova-fade-up">
          <div className="rounded-3xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#241e1a] p-5 shadow-xl shadow-stone-900/5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#b4532a]">
                <Sparkles className="h-3.5 w-3.5" /> Pieza destacada
              </span>
              <span className="rounded-full bg-[#f8f5f0] dark:bg-[#191512] px-2.5 py-0.5 text-[11px] font-bold text-stone-600 dark:text-stone-300">
                {featured?.sku || 'Nova Furniture'}
              </span>
            </div>

            {featured ? (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-700">
                  {featured.image_url ? (
                    <img src={featured.image_url} alt={featured.name} className="w-full h-64 object-cover" />
                  ) : (
                    <div className="w-full h-64 bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] flex flex-col items-center justify-center gap-2">
                      <Sofa className="h-14 w-14 text-[#b4532a]" />
                      <span className="text-xs font-bold text-stone-500">{featured.category || 'Colección Nova'}</span>
                    </div>
                  )}
                  <div className="absolute bottom-3 left-3 rounded-xl bg-white/95 dark:bg-[#191512]/95 backdrop-blur px-3 py-1.5 shadow-sm">
                    <p className="text-[10px] font-bold uppercase text-stone-400">Contado</p>
                    <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight">
                      {formatMxn(featured.price_cash)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold truncate">{featured.name}</h2>
                    <p className="text-xs text-stone-500 truncate">{formatDims(featured)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectFeatured(featured)}
                    className="shrink-0 rounded-xl bg-[#231d18] dark:bg-[#f6efe7] text-white dark:text-[#231d18] text-xs font-bold px-4 py-2.5 hover:opacity-90 transition-opacity"
                  >
                    Calcular abonos
                  </button>
                </div>
              </>
            ) : (
              <div className="py-20 text-center text-sm text-stone-500">
                {loading ? 'Cargando pieza destacada...' : 'Explora nuestro catálogo abajo.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

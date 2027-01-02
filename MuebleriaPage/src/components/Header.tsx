import { ArrowLeft, MessageCircle, Moon, Sun } from 'lucide-react';
import { NovaLogo } from './NovaLogo';

interface HeaderProps {
  storeName: string;
  storeCity: string;
  storePhone: string;
  isProductDetail: boolean;
  dark: boolean;
  waGeneral: string | null;
  onToggleDark: () => void;
  onGoHome: () => void;
}

export function Header({
  storeName,
  storeCity,
  storePhone,
  isProductDetail,
  dark,
  waGeneral,
  onToggleDark,
  onGoHome,
}: HeaderProps) {
  return (
    <>
      <div className="bg-[#231d18] text-[#f6efe7] text-[11px] font-semibold py-2 px-4 text-center tracking-wide">
        Crédito directo sin intereses · Hasta <span className="text-[#d4a662] font-extrabold">20% de ahorro</span> al
        contado · Entregas en {storeCity}
      </div>

      <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-stone-800 bg-[#fffdf9]/90 dark:bg-[#191512]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={onGoHome} className="flex items-center gap-3 text-left group">
            <NovaLogo className="h-10 w-auto text-[#231d18] dark:text-[#f6efe7] transition-transform group-hover:scale-105" />
            <div>
              <p className="text-sm font-extrabold tracking-tight">{storeName}</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {storeCity} · Tel. {storePhone}
              </p>
            </div>
          </button>

          {!isProductDetail && (
            <nav className="hidden md:flex items-center gap-7 text-xs font-bold text-stone-600 dark:text-stone-300">
              <a href="#nosotros" className="hover:text-[#b4532a] transition-colors">Nosotros</a>
              <a href="#mision-vision" className="hover:text-[#b4532a] transition-colors">Misión y Visión</a>
              <a href="#catalogo" className="hover:text-[#b4532a] transition-colors">Catálogo</a>
              <a href="#credito" className="hover:text-[#b4532a] transition-colors">Crédito</a>
              <a href="#sucursal" className="hover:text-[#b4532a] transition-colors">Sucursal</a>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {isProductDetail && (
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-bold hover:border-[#b4532a] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Ver tienda completa
              </button>
            )}
            <button
              type="button"
              aria-label="Cambiar tema claro u oscuro"
              onClick={onToggleDark}
              className="rounded-xl border border-stone-300 dark:border-stone-700 p-2 hover:border-[#b4532a] transition-colors"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {waGeneral && (
              <a
                href={waGeneral}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 shadow-sm transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

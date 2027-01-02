import { NovaLogo } from './NovaLogo';

interface SplashScreenProps {
  visible: boolean;
  statusText?: string;
}

export function SplashScreen({ visible, statusText = 'Preparando showroom y catálogo...' }: SplashScreenProps) {
  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#191512] text-[#f6efe7] transition-all duration-500 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none scale-[1.02]'
      }`}
    >
      <div className="relative flex flex-col items-center gap-6 px-6 text-center">
        <div className="nova-glow absolute -inset-12 rounded-full bg-gradient-to-tr from-[#b4532a]/25 via-[#d4a662]/15 to-transparent blur-2xl pointer-events-none" />
        <div className="relative rounded-3xl border border-[#d4a662]/25 bg-[#231d18]/90 px-8 py-6 shadow-2xl">
          <NovaLogo className="nova-draw-logo h-24 sm:h-28 w-auto text-[#f6efe7]" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-[#d4a662]">
            Nova Furniture
          </p>
          <p className="text-xs text-stone-400">{statusText}</p>
          <div className="mx-auto h-1 w-44 overflow-hidden rounded-full bg-stone-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#b4532a] to-[#d4a662]" />
          </div>
        </div>
      </div>
    </div>
  );
}

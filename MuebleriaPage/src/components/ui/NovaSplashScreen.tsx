import { useEffect, useState, type ReactNode } from 'react';
import { getApiBaseUrl } from '@lib/api';

interface NovaSplashScreenProps {
  children: ReactNode;
}

const MIN_DRAW_MS = 3000;

const BOOT_PHASES = [
  { id: 'brand', label: 'Identidad Nova' },
  { id: 'cloud', label: 'Backend & Base de datos' },
  { id: 'sync', label: 'Catálogo & Licencias' },
] as const;

export function NovaSplashScreen({ children }: NovaSplashScreenProps) {
  const [drawn, setDrawn] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [ready, setReady] = useState(() => import.meta.env.MODE === 'test');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    const startedAt = Date.now();

    const drawTimer = window.setTimeout(() => {
      if (!cancelled) setDrawn(true);
    }, 1950);

    const secTimer = window.setInterval(() => {
      if (!cancelled) {
        setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }
    }, 500);

    const base = getApiBaseUrl();
    const healthUrl = `${base}/api/health`;

    const wakeServer = async () => {
      const maxDeadline = startedAt + 65000;
      while (!cancelled && Date.now() < maxDeadline) {
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 5000);
          const res = await fetch(healthUrl, { signal: controller.signal, cache: 'no-store' });
          window.clearTimeout(timer);
          if (res.ok) {
            if (!cancelled) setServerReady(true);
            break;
          }
        } catch {
          // Backend despertando o iniciando
        }
        await new Promise((r) => window.setTimeout(r, 1500));
      }
      const remaining = Math.max(0, MIN_DRAW_MS - (Date.now() - startedAt));
      if (remaining > 0) {
        await new Promise((r) => window.setTimeout(r, remaining));
      }
      if (!cancelled) setReady(true);
    };

    void wakeServer();

    return () => {
      cancelled = true;
      window.clearTimeout(drawTimer);
      window.clearInterval(secTimer);
    };
  }, [ready]);

  if (ready) {
    return <>{children}</>;
  }

  const activeStage = serverReady ? 2 : drawn ? 1 : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-transparent backdrop-blur-2xl select-none px-6 overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(58,31,19,0.52)_0%,rgba(20,15,12,0.88)_65%,rgba(12,9,7,0.95)_100%)]" />

      {/* Partículas cálidas flotantes */}
      <div className="pointer-events-none absolute inset-0">
        {[
          { left: '18%', top: '28%', delay: '0s', size: 'h-2 w-2' },
          { left: '78%', top: '22%', delay: '0.6s', size: 'h-1.5 w-1.5' },
          { left: '24%', top: '72%', delay: '1.1s', size: 'h-2 w-2' },
          { left: '82%', top: '68%', delay: '0.3s', size: 'h-2.5 w-2.5' },
          { left: '52%', top: '16%', delay: '1.5s', size: 'h-1.5 w-1.5' },
        ].map((p, idx) => (
          <span
            key={idx}
            style={{ left: p.left, top: p.top, animationDelay: p.delay }}
            className={`absolute rounded-full bg-amber-300/70 blur-[0.5px] animate-[novaMoteFloat_3.2s_ease-in-out_infinite] ${p.size}`}
          />
        ))}
      </div>

      <div className="relative z-10 flex flex-col items-center text-center max-w-lg w-full">
        <div
          className={`relative rounded-[2rem] px-8 py-6 transition-all duration-700 flex items-center justify-center ${
            drawn ? 'nova-logo-glow scale-[1.03]' : ''
          }`}
        >
          {/* Anillos orbitales geométricos */}
          <div className="pointer-events-none absolute h-52 w-52 sm:h-60 sm:w-60 rounded-full border border-amber-300/15 animate-[novaOrbitSlow_18s_linear_infinite]">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-amber-300/75 shadow-[0_0_10px_#f6ad55]" />
          </div>
          <div className="pointer-events-none absolute h-40 w-40 sm:h-48 sm:w-48 rounded-full border border-dashed border-orange-400/20 animate-[novaOrbitReverse_13s_linear_infinite]" />

          {drawn && (
            <div className="pointer-events-none absolute -inset-6 rounded-full bg-gradient-to-tr from-[#b4532a]/25 via-amber-400/20 to-orange-300/15 blur-3xl animate-pulse" />
          )}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 500"
            role="img"
            aria-label="Nova Furniture"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="relative w-72 sm:w-96 h-auto text-white bg-transparent"
          >
            <g strokeWidth={5} className="nova-draw-strokes nova-draw-sparkles">
              <path d="M235 90 Q235 112 257 112 Q235 112 235 134 Q235 112 213 112 Q235 112 235 90 Z" />
              <path d="M335 118 Q335 140 357 140 Q335 140 335 162 Q335 140 313 140 Q335 140 335 118 Z" />
              <path d="M235 332 Q235 352 255 352 Q235 352 235 372 Q235 352 215 352 Q235 352 235 332 Z" />
            </g>
            <g strokeWidth={6} className="nova-draw-strokes nova-draw-sofa">
              <path d="M122 228 L122 208 C122 193 135 186 155 186 L315 186 C335 186 348 193 348 208 L348 228" />
              <path d="M122 222 C102 222 92 238 95 262 C98 286 112 300 135 300 L335 300 C358 300 372 286 375 262 C378 238 368 222 348 222" />
              <path d="M122 222 C132 232 135 250 138 265 C140 275 146 280 158 280 L312 280 C324 280 330 275 332 265 C335 250 338 232 348 222" />
              <path d="M137 254 L333 254" />
              <path d="M134 236 C165 230 205 230 235 236 C265 230 305 230 336 236" />
              <path d="M135 300 L118 320 L165 300" />
              <path d="M335 300 L352 320 L305 300" />
            </g>
            <g strokeWidth={14} className="nova-draw-strokes nova-draw-nova">
              <path d="M472 260 L472 180 C472 162 490 158 502 170 L578 250 C590 262 608 258 608 240 L608 160" />
              <rect x="642" y="160" width="128" height="100" rx="50" />
              <path d="M798 160 L852 246 C860 258 876 258 884 246 L938 160" />
              <path d="M948 260 L1002 174 C1010 162 1026 162 1034 174 L1088 260" />
              <path d="M998 226 L1068 226" />
            </g>
            <g strokeWidth={7} className="nova-draw-strokes nova-draw-furniture">
              <path d="M472 322 L472 302 C472 292 480 288 490 288 L528 288" />
              <path d="M472 305 L518 305" />
              <path d="M548 288 L548 308 C548 318 556 322 566 322 L592 322 C602 322 610 318 610 308 L610 288" />
              <path d="M632 322 L632 288 L672 288 C682 288 688 294 688 300 C688 306 682 310 672 310 L632 310" />
              <path d="M668 310 L688 322" />
              <path d="M710 322 L710 293 C710 287 716 286 721 290 L755 320 C760 324 766 323 766 317 L766 288" />
              <path d="M788 288 L788 322" />
              <path d="M810 288 L866 288" />
              <path d="M838 288 L838 322" />
              <path d="M888 288 L888 308 C888 318 896 322 906 322 L932 322 C942 322 950 318 950 308 L950 288" />
              <path d="M972 322 L972 288 L1012 288 C1022 288 1028 294 1028 300 C1028 306 1022 310 1012 310 L972 310" />
              <path d="M1008 310 L1028 322" />
              <path d="M1098 288 L1062 288 C1052 288 1048 295 1048 305 C1048 315 1052 322 1062 322 L1098 322" />
              <path d="M1048 305 L1092 305" />
            </g>
          </svg>
        </div>

        <div
          className={`mt-6 space-y-4 w-full max-w-sm transition-all duration-500 ${
            drawn ? 'opacity-100 translate-y-0' : 'opacity-80 translate-y-1'
          }`}
        >
          <div className="space-y-1">
            <p className="text-base sm:text-lg font-extrabold tracking-[0.16em] uppercase text-white">
              {serverReady ? 'Sistema conectado' : drawn ? 'Iniciando sistema...' : 'Preparando espacio...'}
            </p>
            <p className="text-xs text-neutral-300">
              {elapsedSec >= 4 && !serverReady
                ? `Activando servicios en la nube (${elapsedSec}s), un momento...`
                : 'Cargando módulos, catálogo 3D y licencias'}
            </p>
          </div>

          <div className="mx-auto h-1.5 w-60 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b4532a] via-[#f6ad55] to-[#ffe5ae] transition-all duration-500"
              style={{ width: serverReady ? '100%' : drawn ? '72%' : '36%' }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {BOOT_PHASES.map((phase, idx) => {
              const done = idx < activeStage || (idx === 2 && serverReady);
              const active = idx === activeStage && !done;
              return (
                <span
                  key={phase.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide transition-all duration-300 border ${
                    done
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : active
                        ? 'bg-amber-400/15 border-amber-300/40 text-amber-100'
                        : 'bg-white/5 border-white/10 text-neutral-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      done ? 'bg-emerald-400' : active ? 'bg-amber-300 animate-ping' : 'bg-neutral-500'
                    }`}
                  />
                  {phase.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

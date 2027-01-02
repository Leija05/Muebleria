import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { getApiBaseUrl } from '@lib/api';

interface NovaSplashScreenProps {
  children: ReactNode;
}

const DRAW_COMPLETE_MS = 1780;
const MIN_DISPLAY_MS = 2350;
const EXIT_FADE_MS = 280;

const strokeTiming = (delaySec: number, durSec: number): CSSProperties =>
  ({
    '--draw-delay': `${delaySec}s`,
    '--draw-dur': `${durSec}s`,
  }) as CSSProperties;

function NovaLogoGeometry({
  animated = false,
  strokeOverride,
  sparklesAnimated = false,
}: {
  animated?: boolean;
  strokeOverride?: string;
  sparklesAnimated?: boolean;
}) {
  const pathProps = (delaySec: number, durSec: number) =>
    animated
      ? { pathLength: 100, style: strokeTiming(delaySec, durSec) }
      : {};

  return (
    <>
      <g
        stroke={strokeOverride ?? 'url(#novaLogoTraceGrad)'}
        strokeWidth={6}
        className={animated ? 'nova-draw-strokes' : undefined}
      >
        <path d="M122 228 L122 208 C122 193 135 186 155 186 L315 186 C335 186 348 193 348 208 L348 228" {...pathProps(0.05, 0.58)} />
        <path d="M122 222 C102 222 92 238 95 262 C98 286 112 300 135 300 L335 300 C358 300 372 286 375 262 C378 238 368 222 348 222" {...pathProps(0.14, 0.68)} />
        <path d="M122 222 C132 232 135 250 138 265 C140 275 146 280 158 280 L312 280 C324 280 330 275 332 265 C335 250 338 232 348 222" {...pathProps(0.24, 0.62)} />
        <path d="M137 254 L333 254" {...pathProps(0.36, 0.42)} />
        <path d="M134 236 C165 230 205 230 235 236 C265 230 305 230 336 236" {...pathProps(0.42, 0.48)} />
        <path d="M135 300 L118 320 L165 300" {...pathProps(0.54, 0.34)} />
        <path d="M335 300 L352 320 L305 300" {...pathProps(0.58, 0.34)} />
      </g>

      <g
        stroke={strokeOverride ?? 'url(#novaLogoTraceGrad)'}
        strokeWidth={14}
        className={animated ? 'nova-draw-strokes' : undefined}
      >
        <path d="M472 260 L472 180 C472 162 490 158 502 170 L578 250 C590 262 608 258 608 240 L608 160" {...pathProps(0.34, 0.62)} />
        <rect x="642" y="160" width="128" height="100" rx="50" {...pathProps(0.48, 0.60)} />
        <path d="M798 160 L852 246 C860 258 876 258 884 246 L938 160" {...pathProps(0.62, 0.56)} />
        <path d="M948 260 L1002 174 C1010 162 1026 162 1034 174 L1088 260" {...pathProps(0.74, 0.56)} />
        <path d="M998 226 L1068 226" {...pathProps(0.92, 0.32)} />
      </g>

      <g
        stroke={strokeOverride ?? 'url(#novaLogoTraceGrad)'}
        strokeWidth={7}
        className={animated ? 'nova-draw-strokes' : undefined}
      >
        {/* F */}
        <path d="M472 322 L472 302 C472 292 480 288 490 288 L528 288" {...pathProps(0.72, 0.34)} />
        <path d="M472 305 L518 305" {...pathProps(0.80, 0.28)} />
        {/* U */}
        <path d="M548 288 L548 308 C548 318 556 322 566 322 L592 322 C602 322 610 318 610 308 L610 288" {...pathProps(0.80, 0.36)} />
        {/* R */}
        <path d="M632 322 L632 288 L672 288 C682 288 688 294 688 300 C688 306 682 310 672 310 L632 310" {...pathProps(0.88, 0.36)} />
        <path d="M668 310 L688 322" {...pathProps(0.96, 0.26)} />
        {/* N */}
        <path d="M710 322 L710 293 C710 287 716 286 721 290 L755 320 C760 324 766 323 766 317 L766 288" {...pathProps(0.96, 0.36)} />
        {/* I */}
        <path d="M788 288 L788 322" {...pathProps(1.04, 0.28)} />
        {/* T */}
        <path d="M810 288 L866 288" {...pathProps(1.10, 0.28)} />
        <path d="M838 288 L838 322" {...pathProps(1.16, 0.28)} />
        {/* U */}
        <path d="M888 288 L888 308 C888 318 896 322 906 322 L932 322 C942 322 950 318 950 308 L950 288" {...pathProps(1.18, 0.36)} />
        {/* R */}
        <path d="M972 322 L972 288 L1012 288 C1022 288 1028 294 1028 300 C1028 306 1022 310 1012 310 L972 310" {...pathProps(1.26, 0.36)} />
        <path d="M1008 310 L1028 322" {...pathProps(1.34, 0.26)} />
        {/* E */}
        <path d="M1098 288 L1062 288 C1052 288 1048 295 1048 305 C1048 315 1052 322 1062 322 L1098 322" {...pathProps(1.34, 0.38)} />
        <path d="M1048 305 L1092 305" {...pathProps(1.42, 0.28)} />
      </g>

      <g
        stroke={strokeOverride ?? 'url(#novaLogoTraceGrad)'}
        strokeWidth={5}
        className={animated ? 'nova-draw-strokes' : undefined}
      >
        <path
          className={sparklesAnimated ? 'nova-sparkle-item' : undefined}
          style={
            animated
              ? ({ ...strokeTiming(1.22, 0.44), '--twinkle-delay': '0s' } as CSSProperties)
              : sparklesAnimated
                ? ({ '--twinkle-delay': '0s' } as CSSProperties)
                : undefined
          }
          pathLength={animated ? 100 : undefined}
          d="M235 90 Q235 112 257 112 Q235 112 235 134 Q235 112 213 112 Q235 112 235 90 Z"
        />
        <path
          className={sparklesAnimated ? 'nova-sparkle-item' : undefined}
          style={
            animated
              ? ({ ...strokeTiming(1.34, 0.44), '--twinkle-delay': '0.45s' } as CSSProperties)
              : sparklesAnimated
                ? ({ '--twinkle-delay': '0.45s' } as CSSProperties)
                : undefined
          }
          pathLength={animated ? 100 : undefined}
          d="M335 118 Q335 140 357 140 Q335 140 335 162 Q335 140 313 140 Q335 140 335 118 Z"
        />
        <path
          className={sparklesAnimated ? 'nova-sparkle-item' : undefined}
          style={
            animated
              ? ({ ...strokeTiming(1.44, 0.42), '--twinkle-delay': '0.9s' } as CSSProperties)
              : sparklesAnimated
                ? ({ '--twinkle-delay': '0.9s' } as CSSProperties)
                : undefined
          }
          pathLength={animated ? 100 : undefined}
          d="M235 332 Q235 352 255 352 Q235 352 235 372 Q235 352 215 352 Q235 352 235 332 Z"
        />
      </g>
    </>
  );
}

export function NovaSplashScreen({ children }: NovaSplashScreenProps) {
  const [drawn, setDrawn] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [ready, setReady] = useState(() => import.meta.env.MODE === 'test');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    const startedAt = Date.now();

    const drawTimer = window.setTimeout(() => {
      if (!cancelled) setDrawn(true);
    }, DRAW_COMPLETE_MS);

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
      const remaining = Math.max(0, MIN_DISPLAY_MS - (Date.now() - startedAt));
      if (remaining > 0) {
        await new Promise((r) => window.setTimeout(r, remaining));
      }
      if (!cancelled) {
        setDrawn(true);
        setExiting(true);
        await new Promise((r) => window.setTimeout(r, EXIT_FADE_MS));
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

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-transparent backdrop-blur-2xl select-none px-6 overflow-hidden transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.02]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Fondo cálido minimalista con profundidad centrada en el emblema */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(78,38,20,0.42)_0%,rgba(20,14,11,0.90)_56%,rgba(9,7,6,0.97)_100%)]" />

      <div className="relative z-10 flex flex-col items-center text-center w-full max-w-2xl">
        <div
          className={`relative px-4 sm:px-6 py-4 transition-transform duration-1000 ease-out flex items-center justify-center ${
            drawn ? 'nova-logo-glow scale-[1.03]' : 'scale-100'
          }`}
        >
          {/* Halo dorado-terracota expansivo detrás del logotipo */}
          <div
            className={`pointer-events-none absolute -inset-12 rounded-full transition-all duration-1000 blur-3xl ${
              drawn ? 'opacity-100 scale-110' : 'opacity-25 scale-90'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(246,173,85,0.34) 0%, rgba(180,83,42,0.22) 48%, transparent 74%)',
            }}
          />

          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 500"
            role="img"
            aria-label="Nova Furniture"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="relative w-[min(520px,88vw)] h-auto bg-transparent"
          >
            <defs>
              <linearGradient
                id="novaLogoTraceGrad"
                gradientUnits="userSpaceOnUse"
                x1="95"
                y1="120"
                x2="1100"
                y2="360"
              >
                <stop offset="0%" stopColor="#fffbf5" />
                <stop offset="48%" stopColor="#ffe1b0" />
                <stop offset="100%" stopColor="#e89448" />
              </linearGradient>

              <linearGradient
                id="novaLogoShimmerGrad"
                gradientUnits="userSpaceOnUse"
                x1="-280"
                y1="110"
                x2="40"
                y2="350"
              >
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
                <stop offset="42%" stopColor="#fff8ea" stopOpacity="0.25" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="58%" stopColor="#ffe4b5" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                <animateTransform
                  attributeName="gradientTransform"
                  type="translate"
                  from="0 0"
                  to="1580 0"
                  dur="2.3s"
                  begin="1.65s"
                  repeatCount="indefinite"
                />
              </linearGradient>
            </defs>

            {/* Plano guía arquitectónico tenue previo al trazado */}
            <g opacity={0.09}>
              <NovaLogoGeometry strokeOverride="#f6ad55" />
            </g>

            {/* Trazado principal letra por letra y elemento por elemento */}
            <NovaLogoGeometry animated sparklesAnimated />

            {/* Destello metálico continuo sobre el logo completo */}
            <g
              className={`transition-opacity duration-700 ${drawn ? 'opacity-90' : 'opacity-0'}`}
              style={{ mixBlendMode: 'screen' }}
            >
              <NovaLogoGeometry strokeOverride="url(#novaLogoShimmerGrad)" />
            </g>
          </svg>
        </div>

        <div className={`mt-3 space-y-2.5 transition-all duration-700 ${drawn ? 'opacity-100 translate-y-0' : 'opacity-80 translate-y-1'}`}>
          <p className="text-xs sm:text-sm font-bold tracking-[0.28em] uppercase text-amber-100/90">
            {serverReady ? 'Bienvenido' : drawn ? 'Iniciando sistema' : 'Nova Furniture'}
          </p>
          <div className="mx-auto h-[2px] w-40 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b4532a] via-[#f6ad55] to-[#fff0cc] transition-all duration-500"
              style={{ width: serverReady ? '100%' : drawn ? '78%' : '42%' }}
            />
          </div>
          {elapsedSec >= 5 && !serverReady && (
            <p className="text-[11px] text-neutral-300/80">
              Conectando servicios en la nube...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

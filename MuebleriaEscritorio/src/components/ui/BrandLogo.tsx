import type { CSSProperties } from 'react';
import { cn } from '@lib/utils/cn';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'custom';
  showText?: boolean;
  subtitle?: string;
  animated?: boolean;
  thick?: boolean;
  tone?: 'auto' | 'dark' | 'light';
  className?: string;
  svgClassName?: string;
  svgStyle?: CSSProperties;
  titleClassName?: string;
}

const WIDTH_MAP = {
  xs: 'w-14',
  sm: 'w-20',
  md: 'w-36',
  lg: 'w-48',
  xl: 'w-72',
  custom: '',
};

export function BrandLogo({
  size = 'md',
  showText = false,
  subtitle = 'Gestión Mueblera',
  animated = false,
  thick = false,
  tone = 'auto',
  className,
  svgClassName,
  svgStyle,
  titleClassName,
}: BrandLogoProps) {
  const toneClass =
    tone === 'light'
      ? 'text-white'
      : tone === 'dark'
        ? 'text-neutral-950'
        : 'text-neutral-950 dark:text-neutral-50';
  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0 select-none', className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1200 500"
        role="img"
        aria-label="Nova Furniture"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={svgStyle}
        className={cn(
          'relative shrink-0 aspect-[12/5]',
          size !== 'custom' && 'w-auto',
          toneClass,
          WIDTH_MAP[size],
          animated && 'nova-float',
          svgClassName
        )}
      >
        <g strokeWidth={thick ? 8 : 5}>
          <path d="M235 90 Q235 112 257 112 Q235 112 235 134 Q235 112 213 112 Q235 112 235 90 Z" />
          <path d="M335 118 Q335 140 357 140 Q335 140 335 162 Q335 140 313 140 Q335 140 335 118 Z" />
          <path d="M235 332 Q235 352 255 352 Q235 352 235 372 Q235 352 215 352 Q235 352 235 332 Z" />
        </g>
        <g strokeWidth={thick ? 9 : 6}>
          <path d="M122 228 L122 208 C122 193 135 186 155 186 L315 186 C335 186 348 193 348 208 L348 228" />
          <path d="M122 222 C102 222 92 238 95 262 C98 286 112 300 135 300 L335 300 C358 300 372 286 375 262 C378 238 368 222 348 222" />
          <path d="M122 222 C132 232 135 250 138 265 C140 275 146 280 158 280 L312 280 C324 280 330 275 332 265 C335 250 338 232 348 222" />
          <path d="M137 254 L333 254" />
          <path d="M134 236 C165 230 205 230 235 236 C265 230 305 230 336 236" />
          <path d="M135 300 L118 320 L165 300" />
          <path d="M335 300 L352 320 L305 300" />
        </g>
        <g strokeWidth={14}>
          <path d="M472 260 L472 180 C472 162 490 158 502 170 L578 250 C590 262 608 258 608 240 L608 160" />
          <rect x="642" y="160" width="128" height="100" rx="50" />
          <path d="M798 160 L852 246 C860 258 876 258 884 246 L938 160" />
          <path d="M948 260 L1002 174 C1010 162 1026 162 1034 174 L1088 260" />
          <path d="M998 226 L1068 226" />
        </g>
        <g strokeWidth={7}>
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
      {showText && (
        <div className="min-w-0">
          <p className={cn('font-extrabold tracking-tight truncate', titleClassName)}>Nova Furniture</p>
          {subtitle && <p className="text-[11px] text-neutral-400 truncate">{subtitle}</p>}
        </div>
      )}
    </div>
  );
}

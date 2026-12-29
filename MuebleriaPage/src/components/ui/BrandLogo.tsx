import { cn } from '@lib/utils/cn';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  animated?: boolean;
  className?: string;
  titleClassName?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-10 w-10 rounded-[14px]',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-16 w-16 rounded-[20px]',
};

export function BrandLogo({
  size = 'md',
  showText = false,
  subtitle = 'Gestión Mueblera',
  animated = false,
  className,
  titleClassName,
}: BrandLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0 select-none', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center overflow-hidden shadow-md shadow-primary-950/25 ring-1 ring-white/20 shrink-0',
          SIZE_MAP[size],
          animated && 'nova-float'
        )}
      >
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="nfBgGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d96738" />
              <stop offset="60%" stopColor="#b4532a" />
              <stop offset="100%" stopColor="#6e2a13" />
            </linearGradient>
            <linearGradient id="nfGoldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffe5ae" />
              <stop offset="100%" stopColor="#e6af62" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="14" fill="url(#nfBgGrad)" />
          <rect x="3" y="3" width="58" height="28" rx="11" fill="#ffffff" fillOpacity="0.1" />
          {/* Backrest */}
          <rect x="16" y="19" width="32" height="16" rx="4.5" fill="#fffaf4" />
          <line x1="27" y1="22" x2="27" y2="31" stroke="#dfc6b2" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="37" y1="22" x2="37" y2="31" stroke="#dfc6b2" strokeWidth="1.6" strokeLinecap="round" />
          {/* Seat */}
          <rect x="13" y="32" width="38" height="11" rx="3.5" fill="#ffffff" />
          {/* Armrests */}
          <rect x="10" y="27" width="7" height="18" rx="3" fill="#f3e2d3" />
          <rect x="47" y="27" width="7" height="18" rx="3" fill="#f3e2d3" />
          {/* Gold Legs */}
          <rect x="15" y="45" width="4" height="6" rx="1.5" fill="url(#nfGoldGrad)" />
          <rect x="45" y="45" width="4" height="6" rx="1.5" fill="url(#nfGoldGrad)" />
          {/* Nova AI Spark */}
          <path
            d="M49 10 L50.4 13.6 L54 15 L50.4 16.4 L49 20 L47.6 16.4 L44 15 L47.6 13.6 Z"
            fill="url(#nfGoldGrad)"
          />
        </svg>
      </div>
      {showText && (
        <div className="min-w-0">
          <p className={cn('font-extrabold tracking-tight truncate', titleClassName)}>Nova Furniture</p>
          {subtitle && <p className="text-[11px] text-neutral-400 truncate">{subtitle}</p>}
        </div>
      )}
    </div>
  );
}

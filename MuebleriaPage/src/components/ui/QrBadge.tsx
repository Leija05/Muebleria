import { useMemo } from 'react';
import { encodeQrMatrix } from '@lib/utils/qrMatrix';

interface QrBadgeProps {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}

export function QrBadge({ value, size = 56, label, className }: QrBadgeProps) {
  const matrix = useMemo(() => encodeQrMatrix(value || 'NF'), [value]);
  const n = matrix.length;
  return (
    <div className={className ?? 'inline-flex flex-col items-center gap-1 p-1.5 rounded-lg border border-neutral-200 bg-white text-neutral-900'}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${n + 2} ${n + 2}`}
        role="img"
        aria-label={label ? `Código QR ${label}` : 'Código QR'}
        shapeRendering="crispEdges"
      >
        <rect width={n + 2} height={n + 2} fill="#ffffff" />
        {matrix.map((row, r) =>
          row.map((cell, c) =>
            cell ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#111827" /> : null
          )
        )}
      </svg>
      {label && <span className="text-[9px] font-mono tracking-wider text-neutral-500 uppercase">{label}</span>}
    </div>
  );
}

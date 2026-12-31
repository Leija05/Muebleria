import { useEffect, useRef } from 'react';
import { Check, Lock, ShieldCheck } from 'lucide-react';
import { mxn } from '@lib/utils/format';

interface CashCloseAnimationProps {
  amount: number;
  difference: number;
  closedBy?: string;
  onDone: () => void;
}

const BILLS = [
  { delay: '0.15s', x: '-24px', rotate: '-16deg', label: '$500' },
  { delay: '0.48s', x: '18px', rotate: '12deg', label: '$200' },
  { delay: '0.82s', x: '-6px', rotate: '-7deg', label: '$100' },
];

export function CashCloseAnimation({ amount, difference, closedBy, onDone }: CashCloseAnimationProps) {
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);
  useEffect(() => {
    const timer = window.setTimeout(() => onDoneRef.current(), 3400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="cash-close-backdrop" role="status" aria-live="polite">
      <div className="cash-close-card">
        <div className="cash-close-stage" aria-hidden="true">
          <div className="cash-close-spark cash-close-spark-1" />
          <div className="cash-close-spark cash-close-spark-2" />
          <div className="cash-close-spark cash-close-spark-3" />
          <div className="cash-close-bills">
            {BILLS.map((bill) => (
              <div
                key={bill.label}
                className="cash-close-bill"
                style={{ animationDelay: bill.delay, ['--bill-x' as string]: bill.x, ['--bill-rotate' as string]: bill.rotate }}
              >
                <span className="cash-close-bill-seal">$</span>
                <span className="cash-close-bill-value">{bill.label}</span>
                <span className="cash-close-bill-line" />
              </div>
            ))}
          </div>
          <div className="cash-close-box">
            <div className="cash-close-slot">
              <div className="cash-close-slot-glow" />
            </div>
            <div className="cash-close-box-face">
              <div className="cash-close-box-lock"><Lock className="h-5 w-5" /></div>
              <span className="cash-close-box-label">CAJA · NOVA FURNITURE</span>
            </div>
          </div>
          <div className="cash-close-check"><Check className="h-8 w-8" strokeWidth={3} /></div>
        </div>
        <div className="cash-close-copy">
          <p className="cash-close-eyebrow"><ShieldCheck className="h-3.5 w-3.5" /> Corte de caja sellado</p>
          <h2 className="cash-close-title">¡Caja cerrada con seguridad!</h2>
          <p className="cash-close-amount">{mxn(amount)}</p>
          <p className="cash-close-detail">
            {difference === 0
              ? 'Coincidencia exacta con el efectivo esperado'
              : `Diferencia registrada: ${mxn(difference)}`}
            {closedBy ? ` · Cerró ${closedBy}` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}

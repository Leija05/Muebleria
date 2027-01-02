import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';

interface SuccessCelebrationProps {
  title: string;
  detail?: string;
  amount?: string;
  onDone: () => void;
}

const PARTICLES = [0, 1, 2, 3, 4, 5, 6, 7];

export function SuccessCelebration({ title, detail, amount, onDone }: SuccessCelebrationProps) {
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);
  useEffect(() => {
    const timer = window.setTimeout(() => onDoneRef.current(), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="success-celebration-backdrop" role="status" aria-live="polite">
      <div className="success-celebration-card">
        <div className="success-celebration-art" aria-hidden="true">
          {PARTICLES.map((particle) => <span className="success-celebration-particle" key={particle} />)}
          <div className="success-celebration-check"><Check className="h-9 w-9" strokeWidth={3} /></div>
        </div>
        <h2 className="success-celebration-title">{title}</h2>
        {detail && <p className="success-celebration-detail">{detail}</p>}
        {amount && <p className="success-celebration-amount">{amount}</p>}
      </div>
    </div>
  );
}

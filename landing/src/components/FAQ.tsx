import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { faqs } from '../config';
import { Reveal } from './Reveal';

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="faq" id="preguntas">
      <div className="wrap">
        <Reveal>
          <div className="section-head">
            <h2>Preguntas frecuentes</h2>
            <span className="mono">Lo que conviene saber antes de empezar</span>
          </div>
        </Reveal>
        <Reveal delay={60}>
          <div className="faq-list">
            {faqs.map((item, index) => {
              const isOpen = open === index;
              return (
                <div className="faq-item" key={item.q}>
                  <button
                    type="button"
                    className="faq-btn"
                    aria-expanded={isOpen}
                    aria-controls={`faq-${index}`}
                    onClick={() => setOpen(isOpen ? null : index)}
                  >
                    <span>{item.q}</span>
                    {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                  </button>
                  {isOpen && (
                    <div className="faq-ans" id={`faq-${index}`}>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

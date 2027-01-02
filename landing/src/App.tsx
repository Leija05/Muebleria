import { useEffect, useState } from 'react';
import { Contact } from './components/Contact';
import { FAQ } from './components/FAQ';
import { Footer } from './components/Footer';
import { Hero } from './components/Hero';
import { Highlights } from './components/Highlights';
import { Investment } from './components/Investment';
import { Journey } from './components/Journey';
import { Navbar } from './components/Navbar';
import { Pillars } from './components/Pillars';
import { Screens } from './components/Screens';
import { Start } from './components/Start';

const sectionIds = ['inicio', 'por-que', 'recorrido', 'plataformas', 'arranque', 'inversion', 'preguntas', 'contacto'];

export function App() {
  const [activeSection, setActiveSection] = useState('inicio');
  const [computers, setComputers] = useState(1);
  const [mobileUses, setMobileUses] = useState(1);
  const [selectedPlanId, setSelectedPlanId] = useState('anio');
  const [includeImplementation, setIncludeImplementation] = useState(true);

  useEffect(() => {
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (sections.length === 0 || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -55% 0px', threshold: [0.1, 0.35, 0.6] },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="page">
      <Navbar activeSection={activeSection} />
      <main>
        <Hero />
        <Highlights />
        <Pillars />
        <Journey />
        <Screens
          onTryDemo={() => {
            setIncludeImplementation(true);
            setSelectedPlanId('trial');
          }}
        />
        <Start />
        <Investment
          computers={computers}
          onChangeComputers={setComputers}
          mobileUses={mobileUses}
          onChangeMobileUses={setMobileUses}
          includeImplementation={includeImplementation}
          onChangeIncludeImplementation={setIncludeImplementation}
          onSelectPlan={(planId) => setSelectedPlanId(planId)}
        />
        <FAQ />
        <Contact
          computers={computers}
          onChangeComputers={setComputers}
          mobileUses={mobileUses}
          onChangeMobileUses={setMobileUses}
          includeImplementation={includeImplementation}
          onChangeIncludeImplementation={setIncludeImplementation}
          selectedPlanId={selectedPlanId}
          onChangePlanId={setSelectedPlanId}
        />
      </main>
      <Footer />
    </div>
  );
}

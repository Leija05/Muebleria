import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Breadcrumb } from './Breadcrumb';
import { generateBreadcrumbs } from './breadcrumbUtils';
import { CommandPalette } from '@components/command/CommandPalette';
import { FirstRunTutorial } from '@components/tutorial/FirstRunTutorial';
import { BUSINESS } from '../../business';

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const breadcrumbs = generateBreadcrumbs(location.pathname);

  const handleMobileClose = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f4f0] text-neutral-900 dark:bg-neutral-950 dark:text-neutral-50 flex">
      <Sidebar mobileOpen={mobileMenuOpen} onMobileClose={handleMobileClose} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          breadcrumbs={breadcrumbs}
        />

        <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6 sm:py-7 xl:px-10">
          <Breadcrumb items={breadcrumbs} className="mb-5 md:hidden print-hidden" />
          <Outlet />
        </main>

        <footer className="px-6 py-4 border-t border-neutral-200/80 bg-white/50 dark:bg-neutral-950/70 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2 print-hidden">
          <span>{BUSINESS.name} · Sistema de gestión mueblera</span>
          <span>v2.0 &copy; {new Date().getFullYear()}</span>
        </footer>
      </div>

      <CommandPalette isOpen={commandOpen} onOpenChange={setCommandOpen} />
      <FirstRunTutorial />
    </div>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#faf8f5] dark:bg-neutral-950 flex flex-col">
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Breadcrumb } from './Breadcrumb';
import { generateBreadcrumbs } from './breadcrumbUtils';
import { CommandPalette } from '@components/command/CommandPalette';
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
    <div className="min-h-screen bg-[#faf8f5] dark:bg-neutral-950 flex">
      <Sidebar mobileOpen={mobileMenuOpen} onMobileClose={handleMobileClose} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          breadcrumbs={breadcrumbs}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Breadcrumb items={breadcrumbs} className="mb-4 md:hidden" />
          <Outlet />
        </main>

        <footer className="px-6 py-3 border-t border-neutral-200/80 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2 print-hidden">
          <span>{BUSINESS.name} · Sistema de gestión mueblera</span>
          <span>v2.0 &copy; {new Date().getFullYear()}</span>
        </footer>
      </div>

      <CommandPalette isOpen={commandOpen} onOpenChange={setCommandOpen} />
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

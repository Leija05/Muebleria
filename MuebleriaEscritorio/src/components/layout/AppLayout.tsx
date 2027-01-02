import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Breadcrumb } from './Breadcrumb';
import { generateBreadcrumbs } from './breadcrumbUtils';
import { CommandPalette } from '@components/command/CommandPalette';
import { FirstRunTutorial } from '@components/tutorial/FirstRunTutorial';
import { UpdateModal, type DesktopUpdatePayload } from '@components/updates/UpdateModal';
import { CURRENT_APP_VERSION, GITHUB_REPO, compareVersions } from '@lib/utils/version';
import { BUSINESS } from '../../business';

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [startupUpdate, setStartupUpdate] = useState<DesktopUpdatePayload | null>(null);
  const [showStartupUpdate, setShowStartupUpdate] = useState(false);
  const location = useLocation();
  const breadcrumbs = generateBreadcrumbs(location.pathname);

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    if (sessionStorage.getItem('nova:update-deferred') === '1') return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    if (window.novaDesktop) {
      unsubscribe = window.novaDesktop.onUpdateEvent((payload) => {
        if (!cancelled && (payload.status === 'available' || payload.status === 'downloaded')) {
          setStartupUpdate(payload);
          setShowStartupUpdate(true);
        }
      });
    }

    const checkOnStartup = async () => {
      try {
        if (window.novaDesktop) {
          const info = await window.novaDesktop.getAppInfo();
          const currentVer = info?.version || CURRENT_APP_VERSION;
          const res = await window.novaDesktop.checkUpdates();
          if (!res?.delegatedToWeb) return;
          const gh = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (!gh.ok || cancelled) return;
          const data = (await gh.json()) as { tag_name?: string; name?: string; body?: string; html_url?: string };
          const latest = String(data.tag_name ?? currentVer).replace(/^v/i, '');
          if (compareVersions(latest, currentVer) > 0 && !cancelled) {
            setStartupUpdate({
              status: 'available',
              version: latest,
              releaseName: data.name ?? `Nova Furniture v${latest}`,
              releaseNotes: data.body ?? 'Mejoras de sistema y nuevas funciones disponibles.',
              releaseUrl: data.html_url,
            });
            setShowStartupUpdate(true);
          }
        } else {
          const gh = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (!gh.ok || cancelled) return;
          const data = (await gh.json()) as { tag_name?: string; name?: string; body?: string; html_url?: string };
          const latest = String(data.tag_name ?? CURRENT_APP_VERSION).replace(/^v/i, '');
          if (compareVersions(latest, CURRENT_APP_VERSION) > 0 && !cancelled) {
            setStartupUpdate({
              status: 'available',
              version: latest,
              releaseName: data.name ?? `Nova Furniture v${latest}`,
              releaseNotes: data.body ?? 'Mejoras de sistema y nuevas funciones disponibles.',
              releaseUrl: data.html_url,
            });
            setShowStartupUpdate(true);
          }
        }
      } catch {
        // Silenciar errores de red en verificación silenciosa de inicio
      }
    };

    const timer = window.setTimeout(() => {
      void checkOnStartup();
    }, 1400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe?.();
    };
  }, []);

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

        <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6 sm:py-7 xl:px-10 print:!p-0 print:!m-0 print:!max-w-none print:!w-full">
          <Breadcrumb items={breadcrumbs} className="mb-5 md:hidden print-hidden" />
          <Outlet />
        </main>

        <footer className="px-6 py-4 border-t border-neutral-200/80 bg-white/50 dark:bg-neutral-950/70 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2 print-hidden">
          <span>{BUSINESS.name} · Sistema de gestión mueblera</span>
          <span>v{CURRENT_APP_VERSION} &copy; {new Date().getFullYear()}</span>
        </footer>
      </div>

      <CommandPalette isOpen={commandOpen} onOpenChange={setCommandOpen} />
      <FirstRunTutorial />
      <UpdateModal
        isOpen={showStartupUpdate}
        initialUpdate={startupUpdate}
        onClose={() => {
          sessionStorage.setItem('nova:update-deferred', '1');
          setShowStartupUpdate(false);
        }}
      />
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

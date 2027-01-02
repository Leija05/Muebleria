import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster, NovaSplashScreen } from './components/ui';
import { ThemeProvider } from './components/theme';
import { AuthProvider } from './lib/auth';
import { LicenseGate } from './components/license/LicenseGate';
import { App } from './App';
import { queryClient } from './lib/queryClient';
import './design/globals.css';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <NovaSplashScreen>
            <LicenseGate slot="web">
              {children}
            </LicenseGate>
          </NovaSplashScreen>
          <Toaster />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:';
const RouterImpl = isFileProtocol ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterImpl>
      <Providers>
        <App />
      </Providers>
    </RouterImpl>
  </React.StrictMode>
);

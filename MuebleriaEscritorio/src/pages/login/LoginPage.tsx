import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@lib/auth';
import { getKeepSession } from '@lib/api';
import { getDefaultRouteForRole } from '@lib/auth/permissions';
import { Card, Button, Input, BrandLogo } from '@components/ui';
import { ThemeToggleSimple } from '@components/theme';
import { Eye, EyeOff, Lock, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { BUSINESS } from '../../business';
import type { Role } from '@lib/utils/constants';

export function LoginPage() {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSession, setKeepSession] = useState(() => getKeepSession());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) {
    return <Navigate to={getDefaultRouteForRole((user.role as Role) ?? 'vendedor')} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password, keepSession);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#faf8f5] dark:bg-neutral-950">
      {/* Panel editorial izquierdo */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#231f1d] text-white relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 20% 20%, #b4532a 0%, transparent 55%), radial-gradient(circle at 85% 80%, #e96034 0%, transparent 50%)',
          }}
        />
        <div className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-2">
          {/* Logo bajado + resplandor */}
          <div className="relative shrink-0 translate-y-3">
            <div className="pointer-events-none absolute -inset-4 rounded-full bg-orange-500/15 blur-xl" />
            <BrandLogo
              size="custom"
              animated
              tone="light"
              className="relative"
              svgClassName="h-14 w-auto sm:h-16"
            />
          </div>

          {/* Separador vertical */}
          <span className="hidden h-10 w-px bg-white/15 sm:inline-block" />

          {/* Textos */}
          <div className="flex flex-col justify-center leading-tight">
            <span className="text-sm font-medium text-neutral-200 whitespace-nowrap">
              Plataforma integral de mueblería
            </span>
            <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-neutral-400">
              Gestión · Crédito · Entregas
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Control total de ventas, crédito, entregas e inventario en un solo lugar.
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed">
            Diseñado para la operación diaria en tienda, bodega, reparto y cobranza con cálculo automático de planes y documentos imprimibles.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: ShieldCheck, title: 'Crédito y contratos al instante', desc: 'Tablas de amortización, pagarés y notas listas para imprimir.' },
              { icon: Truck, title: 'Logística de entregas y apartados', desc: 'Control exacto de stock disponible y confirmación en ruta.' },
              { icon: Wallet, title: 'Cobranza y corte de caja diario', desc: 'Conciliación de avisos de repartidores y flujo de efectivo.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                <item.icon className="h-5 w-5 text-primary-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-neutral-400">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-neutral-500">
          {BUSINESS.address} · Tel. {BUSINESS.phone}
        </p>
      </div>

      {/* Panel derecho de acceso */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <BrandLogo size="sm" />
            <span className="font-bold text-neutral-900 dark:text-neutral-100">{BUSINESS.name}</span>
          </div>
          <div className="ml-auto">
            <ThemeToggleSimple />
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <Card padding="lg" className="shadow-xl border-neutral-200/80 dark:border-neutral-800">
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary-50 dark:bg-primary-900/25 text-primary-700 dark:text-primary-300 text-xs font-medium mb-3">
                <Lock className="h-3.5 w-3.5" />
                Acceso al sistema
              </div>
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">Iniciar sesión</h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Ingresa tus credenciales para continuar a tu espacio de trabajo.
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <div className="p-3 text-sm text-error-dark dark:text-error-light bg-error-bg dark:bg-error-bgDark border border-error-border dark:border-error-borderDark rounded-lg" role="alert">
                  {error}
                </div>
              )}

              <Input
                label="Usuario"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej. admin"
                required
                autoComplete="username"
              />

              <div className="relative">
                <Input
                  label="Contraseña"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  required
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2.5 top-[34px] p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 px-3 py-2.5 select-none">
                <input
                  id="keep-session-toggle"
                  type="checkbox"
                  checked={keepSession}
                  onChange={(e) => setKeepSession(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-primary-700 focus:ring-primary-500 cursor-pointer"
                />
                <label htmlFor="keep-session-toggle" className="text-xs leading-snug cursor-pointer">
                  <span className="block font-semibold text-neutral-800 dark:text-neutral-100">
                    Mantener sesión activa
                  </span>
                  <span className="block text-neutral-500 dark:text-neutral-400">
                    Si no se activa, la sesión se cerrará automáticamente al salir de la aplicación.
                  </span>
                </label>
              </div>

              <Button type="submit" fullWidth size="lg" loading={loading}>
                Entrar al sistema
              </Button>
            </form>
          </Card>
        </div>

        <p className="text-center text-xs text-neutral-400">
          {BUSINESS.name} &copy; {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}

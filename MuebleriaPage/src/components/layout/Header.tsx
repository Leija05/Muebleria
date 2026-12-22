import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Search, User, LogOut, Menu, Plus, ShieldCheck, Bell, KeyRound, AlertTriangle, Truck, Package, DollarSign } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@components/ui/Button';
import { Avatar } from '@components/ui/Avatar';
import { Modal } from '@components/ui/Modal';
import { FormField } from '@components/ui/FormField';
import { toastHelpers } from '@components/ui/toastHelpers';
import { Dropdown, type DropdownItem } from '@components/ui/Dropdown';
import { ThemeToggle } from '@components/theme/ThemeToggle';
import { Breadcrumb, type BreadcrumbItem } from './Breadcrumb';
import { useAuth } from '@lib/auth';
import { canAccessPage, getRoleLabel } from '@lib/auth/permissions';
import { useAlerts, useChangePassword } from '@hooks/useApi';
import type { Role } from '@lib/utils/constants';

interface HeaderProps {
  onMenuClick: () => void;
  onOpenCommandPalette: () => void;
  breadcrumbs?: BreadcrumbItem[];
}

export function Header({ onMenuClick, onOpenCommandPalette, breadcrumbs }: HeaderProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const canCreateSale = canAccessPage(userRole, '/nueva-venta');

  const { data: alerts } = useAlerts(Boolean(user));
  const changePassword = useChangePassword();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const passwordForm = useForm<{ current_password: string; new_password: string; confirm_password: string }>();

  const totalAlerts =
    (alerts?.low_stock_count ?? 0) +
    (alerts?.pending_payments_count ?? 0) +
    (alerts?.overdue_count ?? 0) +
    (alerts?.pending_deliveries_count ?? 0);

  const alertItems: DropdownItem[] = [
    ...(alerts?.pending_payments_count
      ? [{ label: `${alerts.pending_payments_count} avisos de pago por capturar`, value: '/cobranza', icon: <DollarSign className="h-4 w-4 text-warning-DEFAULT" /> }]
      : []),
    ...(alerts?.overdue_count
      ? [{ label: `${alerts.overdue_count} cuentas con saldo atrasado`, value: '/cobranza', icon: <AlertTriangle className="h-4 w-4 text-error-DEFAULT" />, danger: true }]
      : []),
    ...(alerts?.low_stock_count
      ? [{ label: `${alerts.low_stock_count} muebles con stock bajo`, value: '/productos', icon: <Package className="h-4 w-4 text-warning-DEFAULT" /> }]
      : []),
    ...(alerts?.pending_deliveries_count
      ? [{ label: `${alerts.pending_deliveries_count} entregas pendientes`, value: '/entregas', icon: <Truck className="h-4 w-4 text-info-DEFAULT" /> }]
      : []),
    ...(totalAlerts === 0
      ? [{ label: 'Todo al día: sin alertas pendientes', value: 'none', disabled: true }]
      : []),
  ];

  const userMenuItems: DropdownItem[] = [
    { label: `${user?.name ?? 'Usuario'} (${getRoleLabel(userRole)})`, value: 'role', icon: <ShieldCheck className="h-4 w-4" />, disabled: true },
    { label: 'Cambiar contraseña', value: 'password', icon: <KeyRound className="h-4 w-4" /> },
    ...(canAccessPage(userRole, '/usuarios')
      ? [{ label: 'Gestión de usuarios', value: 'users', icon: <User className="h-4 w-4" /> }]
      : []),
    { label: 'Cerrar sesión', value: 'logout', icon: <LogOut className="h-4 w-4" />, danger: true },
  ];

  const handleUserSelect = (value: string) => {
    if (value === 'logout') logout();
    if (value === 'users') navigate('/usuarios');
    if (value === 'password') {
      passwordForm.reset();
      setShowPasswordModal(true);
    }
  };

  const handlePasswordSubmit = passwordForm.handleSubmit(async (values) => {
    if (values.new_password !== values.confirm_password) {
      toastHelpers.error('Las contraseñas nuevas no coinciden');
      return;
    }
    try {
      await changePassword.mutateAsync({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      toastHelpers.success('Contraseña actualizada correctamente');
      setShowPasswordModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña');
    }
  });

  return (
    <>
      <header className="sticky top-0 z-20 bg-white/85 dark:bg-neutral-950/85 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 print-hidden">
        <div className="flex items-center justify-between h-16 px-4 lg:px-6 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onMenuClick}
              aria-label="Abrir menú de navegación"
              className="lg:hidden px-2"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {breadcrumbs && breadcrumbs.length > 0 && (
              <Breadcrumb items={breadcrumbs} className="hidden md:flex truncate" />
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Abrir paleta de comandos y búsqueda"
              className="flex items-center gap-2.5 px-3 py-1.5 text-sm text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg transition-colors"
            >
              <Search className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline text-xs">Ir a módulo o acción...</span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded text-neutral-500">
                ⌘K
              </kbd>
            </button>

            {canCreateSale && (
              <Button
                type="button"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => navigate('/nueva-venta')}
                className="hidden sm:inline-flex rounded-lg"
              >
                Nueva venta
              </Button>
            )}

            <Dropdown
              trigger={({ isOpen, ref, onClick }) => (
                <Button
                  ref={ref}
                  onClick={onClick}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Alertas operativas"
                  aria-expanded={isOpen}
                  className="relative px-2"
                >
                  <Bell className="h-4 w-4" />
                  {totalAlerts > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-error-DEFAULT text-white text-[10px] font-bold flex items-center justify-center">
                      {totalAlerts > 99 ? '99+' : totalAlerts}
                    </span>
                  )}
                </Button>
              )}
              items={alertItems}
              onSelect={(path) => {
                if (path !== 'none') navigate(path);
              }}
              align="right"
            />

            <ThemeToggle />

            <Dropdown
              trigger={({ isOpen, ref, onClick }) => (
                <Button
                  ref={ref}
                  onClick={onClick}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Menú de usuario"
                  aria-expanded={isOpen}
                  className="gap-2 px-2"
                >
                  <Avatar name={user?.name ?? 'U'} size="sm" />
                  <span className="hidden sm:block text-xs font-medium text-neutral-700 dark:text-neutral-200 max-w-[120px] truncate">
                    {user?.name}
                  </span>
                </Button>
              )}
              items={userMenuItems}
              onSelect={handleUserSelect}
              align="right"
            />
          </div>
        </div>
      </header>

      <Modal isOpen={showPasswordModal} onClose={() => setShowPasswordModal(false)} title="Cambiar mi contraseña" size="sm">
        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
          <FormField control={passwordForm.control} name="current_password" label="Contraseña actual" type="password" required />
          <FormField control={passwordForm.control} name="new_password" label="Nueva contraseña (mín. 8 caracteres)" type="password" required />
          <FormField control={passwordForm.control} name="confirm_password" label="Confirmar nueva contraseña" type="password" required />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowPasswordModal(false)}>Cancelar</Button>
            <Button type="submit" loading={changePassword.isPending}>Actualizar</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

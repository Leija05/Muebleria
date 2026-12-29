import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout/PageHeader';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  FormField,
  SearchFilterBar,
  toastHelpers,
  type Column,
} from '@components/ui';
import { useCreateUser, useToggleUserActive, useUsers } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import type { UserRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { Plus, UserCheck, UserX } from 'lucide-react';
import { FirstRunTutorial } from '@components/tutorial/FirstRunTutorial';

const ROLE_COLORS: Record<Role, 'success' | 'warning' | 'info' | 'neutral' | 'error'> = {
  admin: 'error',
  vendedor: 'success',
  cobrador: 'info',
  repartidor: 'warning',
  bodega: 'neutral',
};

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  vendedor: 'Vendedor',
  cobrador: 'Cobrador',
  repartidor: 'Repartidor',
  bodega: 'Bodega',
};

const CREATABLE_ROLES = [
  { value: 'admin', label: 'Administrador' },
  { value: 'vendedor', label: 'Vendedor' },
  { value: 'repartidor', label: 'Repartidor' },
] as const;

interface CreateUserValues {
  username: string;
  name: string;
  password: string;
  role: 'admin' | 'vendedor' | 'repartidor';
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { data: users = [], isLoading } = useUsers();
  const createUser = useCreateUser();
  const toggleActive = useToggleUserActive();

  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [previewRole, setPreviewRole] = useState<'admin' | 'vendedor' | 'repartidor' | null>(null);

  const form = useForm<CreateUserValues>({
    defaultValues: { role: 'vendedor' },
  });

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.role.includes(q);
  });

  const handleCreate = form.handleSubmit(async (values) => {
    try {
      await createUser.mutateAsync({
        username: values.username,
        name: values.name,
        password: values.password,
        role: values.role,
        commission_pct: 0,
      });
      toastHelpers.success(`Usuario "${values.username}" creado. Revisa su guía de capacitación.`);
      form.reset({ role: 'vendedor' });
      setShowCreateModal(false);
      setPreviewRole(values.role);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo crear el usuario');
    }
  });

  const handleToggle = async (target: UserRecord) => {
    try {
      await toggleActive.mutateAsync({ id: target.id, active: !target.active });
      toastHelpers.success(target.active ? `Usuario ${target.username} desactivado` : `Usuario ${target.username} activado`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo cambiar el estado');
    }
  };

  const columns: Column<UserRecord>[] = [
    { key: 'username', header: 'Usuario', sortable: true, cell: (r) => <span className="font-mono font-medium">{r.username}</span> },
    { key: 'name', header: 'Nombre', sortable: true, cell: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'role',
      header: 'Puesto',
      cell: (r) => (
        <Badge variant={ROLE_COLORS[r.role] ?? 'neutral'} size="sm">
          {ROLE_LABELS[r.role] ?? r.role}
        </Badge>
      ),
    },
    { key: 'commission_pct', header: 'Comisión', align: 'right', cell: (r) => <span className="tabular-nums">{r.commission_pct}%</span> },
    {
      key: 'active',
      header: 'Estado',
      cell: (r) => (r.active ? <Badge variant="success" size="sm" dot>Activo</Badge> : <Badge variant="error" size="sm" dot>Inactivo</Badge>),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => {
        const isSelf = Number(currentUser?.id) === r.id;
        return (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSelf || toggleActive.isPending}
            title={isSelf ? 'No puedes desactivar tu propio usuario' : r.active ? 'Desactivar' : 'Activar'}
            className={r.active ? 'text-error-DEFAULT' : 'text-success-dark dark:text-success-light'}
            onClick={() => void handleToggle(r)}
          >
            {r.active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios y puestos"
        description="Control de cuentas de acceso, roles operativos y comisiones"
        actions={
          <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowCreateModal(true)}>
            Nuevo usuario
          </Button>
        }
      />

      <Card>
        <CardContent>
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Buscar por usuario, nombre o puesto..."
            resultCount={filtered.length}
          />

          <Table
            columns={columns}
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            emptyMessage="Sin usuarios registrados"
          />
        </CardContent>
      </Card>

      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Crear nuevo usuario" size="md">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <p className="rounded-xl border border-primary-200 bg-primary-50 px-3 py-2 text-xs text-primary-900 dark:border-primary-900 dark:bg-primary-950/40 dark:text-primary-200">
            Crea cuentas de administrador, vendedor o repartidor. El administrador también puede registrar ventas; cada cuenta nueva recibirá su guía al iniciar sesión.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField name="username" label="Usuario" control={form.control} required />
            <FormField name="name" label="Nombre completo" control={form.control} required />
          </div>
          <FormField name="password" label="Contraseña (mín. 8)" type="password" control={form.control} required />
          <FormField
            name="role"
            label="Puesto"
            type="select"
            options={CREATABLE_ROLES.map((role) => ({ ...role }))}
            control={form.control}
            required
          />
          <div className="flex justify-end gap-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <Button variant="secondary" type="button" onClick={() => setShowCreateModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={createUser.isPending}>
              Guardar usuario
            </Button>
          </div>
        </form>
      </Modal>
      <FirstRunTutorial previewRole={previewRole} onPreviewClose={() => setPreviewRole(null)} />
    </div>
  );
}

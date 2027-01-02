import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@lib/auth';
import { getDefaultRouteForRole } from '@lib/auth/permissions';
import { Suspense } from 'react';
import { SkeletonCard } from '@components/ui/Loading';
import type { Role } from '@lib/utils/constants';
import { ROLES } from '@lib/utils/constants';

function isValidRole(role: string): role is Role {
  return ROLES.some((r) => r.value === role);
}

function PageLoadingFallback() {
  return (
    <div className="space-y-6 animate-in">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
        <div className="h-4 w-72 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}

export function PageWrapper({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <div key={location.pathname} className="page-transition">
      <Suspense fallback={<PageLoadingFallback />}>{children}</Suspense>
    </div>
  );
}

export function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: Role[];
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <PageLoadingFallback />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const userRole: Role = isValidRole(user.role) ? user.role : 'vendedor';

  if (allowedRoles && allowedRoles.length > 0 && userRole !== 'admin' && !allowedRoles.includes(userRole)) {
    return <Navigate to={getDefaultRouteForRole(userRole)} replace />;
  }

  return <>{children}</>;
}

export function RoleIndexRedirect() {
  const { user } = useAuth();
  const userRole: Role = user && isValidRole(user.role) ? user.role : 'vendedor';
  return <Navigate to={getDefaultRouteForRole(userRole)} replace />;
}

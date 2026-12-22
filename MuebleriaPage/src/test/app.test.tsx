import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, ThemeToggle } from '@components/theme';
import { Dropdown } from '@components/ui/Dropdown';
import { canAccessPage, getDefaultRouteForRole } from '@lib/auth/permissions';
import { generateBreadcrumbs } from '@components/layout/breadcrumbUtils';
import { inferShape3D, resolveDimensionsCm } from '@components/three/furnitureBuilder';
import { buildWhatsAppUrl, formatProductWhatsApp } from '@lib/utils/whatsapp';

describe('ThemeProvider y ThemeToggle', () => {
  beforeEach(() => {
    vi.spyOn(window.localStorage, 'getItem').mockReturnValue(null);
  });

  it('renderiza ThemeToggle inmediatamente dentro de ThemeProvider sin lanzar error', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: /Tema actual/i })).toBeInTheDocument();
  });

  it('abre el menú de tema al hacer clic y actualiza la clase del documento', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    const setItemSpy = vi.spyOn(window.localStorage, 'setItem');
    const trigger = screen.getByRole('button', { name: /Tema actual/i });
    fireEvent.click(trigger);

    const darkOption = screen.getByRole('button', { name: 'Oscuro' });
    fireEvent.click(darkOption);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(setItemSpy).toHaveBeenCalledWith('muebleria:theme', 'dark');
  });
});

describe('Dropdown', () => {
  it('abre el menú y ejecuta onSelect al elegir una opción', () => {
    const onSelect = vi.fn();
    render(
      <Dropdown
        trigger="Acciones"
        items={[
          { label: 'Editar', value: 'edit' },
          { label: 'Deshabilitado', value: 'disabled', disabled: true },
        ]}
        onSelect={onSelect}
      />
    );

    fireEvent.click(screen.getByText('Acciones'));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(onSelect).toHaveBeenCalledWith('edit');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('Permisos y navegación por rol', () => {
  it('asigna rutas iniciales y permisos acordes al backend', () => {
    expect(getDefaultRouteForRole('admin')).toBe('/inicio');
    expect(getDefaultRouteForRole('vendedor')).toBe('/nueva-venta');
    expect(getDefaultRouteForRole('cobrador')).toBe('/cobranza');
    expect(getDefaultRouteForRole('repartidor')).toBe('/entregas');
    expect(getDefaultRouteForRole('bodega')).toBe('/productos');

    expect(canAccessPage('vendedor', '/caja')).toBe(false);
    expect(canAccessPage('vendedor', '/usuarios')).toBe(false);
    expect(canAccessPage('vendedor', '/ventas/42')).toBe(true);
    expect(canAccessPage('admin', '/usuarios')).toBe(true);
  });

  it('genera breadcrumbs legibles en español', () => {
    expect(generateBreadcrumbs('/inicio')).toEqual([{ label: 'Dashboard', current: true }]);
    expect(generateBreadcrumbs('/ventas/12')).toEqual([
      { label: 'Inicio', href: '/inicio' },
      { label: 'Ventas', href: '/ventas', current: false },
      { label: 'Venta #0012', href: undefined, current: true },
    ]);
  });
});

describe('Motor 3D y utilidades comerciales', () => {
  it('infiere la geometría 3D y dimensiones por defecto según el tipo de mueble', () => {
    expect(inferShape3D({ name: 'Sofá Modular Verona' })).toBe('sofa');
    expect(inferShape3D({ name: 'Cama Matrimonial' })).toBe('cama');
    expect(inferShape3D({ name: 'Comedor 6 sillas' })).toBe('mesa');

    const custom = resolveDimensionsCm({ width_cm: 240, height_cm: 90, depth_cm: 100 }, 'sofa');
    expect(custom).toEqual({ widthCm: 240, heightCm: 90, depthCm: 100 });

    const fallback = resolveDimensionsCm({}, 'cama');
    expect(fallback.widthCm).toBeGreaterThan(0);
    expect(fallback.heightCm).toBeGreaterThan(0);
    expect(fallback.depthCm).toBeGreaterThan(0);
  });

  it('genera enlaces de WhatsApp normalizados y fichas de producto', () => {
    const url = buildWhatsAppUrl('867-123-4567', 'Hola prueba', '52');
    expect(url).toContain('https://wa.me/528671234567?text=');

    const msg = formatProductWhatsApp(
      {
        id: 1,
        sku: 'SOF-1',
        name: 'Sofá Aurora',
        price_cash: 12000,
        price_credit: 14000,
        width_cm: 230,
        height_cm: 85,
        depth_cm: 95,
        min_stock: 2,
        stock: 5,
        reserved: 1,
        available: 4,
        active: true,
      },
      'Nova Furniture'
    );
    expect(msg).toContain('230 × 85 × 95 cm');
    expect(msg).toContain('Nova Furniture');
  });

  it('controla acceso a showroom 3D, reportes y configuración según rol', () => {
    expect(canAccessPage('vendedor', '/inventario-3d')).toBe(true);
    expect(canAccessPage('vendedor', '/reportes')).toBe(false);
    expect(canAccessPage('vendedor', '/configuracion')).toBe(false);
    expect(canAccessPage('admin', '/reportes')).toBe(true);
    expect(canAccessPage('admin', '/configuracion')).toBe(true);
  });
});

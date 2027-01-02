import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DeliveryRoutesPanel } from '@pages/deliveries/DeliveryRoutesPanel';
import { DeliveryChecklistModal } from '@components/deliveries/DeliveryChecklistModal';
import { CashCloseAnimation } from '@components/ui/CashCloseAnimation';
import { CashPage } from '@pages/cash/CashPage';
import { AuthContext } from '@lib/auth/AuthContext';
import type { DeliveryChecklistResponse, DeliveryRoutesResponse } from '@lib/types';

const mutateAsync = vi.fn();

function mockQuery(resolver: (key: readonly unknown[]) => unknown) {
  vi.mocked(useQuery).mockImplementation((options) => ({
    data: resolver(options.queryKey),
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    status: 'success' as const,
    fetchStatus: 'idle' as const,
    isSuccess: true,
    isPending: false,
    isFetching: false,
    isRefetching: false,
    isStale: false,
    dataUpdatedAt: 0,
    errorUpdatedAt: 0,
    failureCount: 0,
    failureReason: null,
    isLoadingError: false,
    isRefetchError: false,
    isPlaceholderData: false,
    promise: Promise.resolve(undefined),
  }) as unknown as ReturnType<typeof useQuery>);
  vi.mocked(useMutation).mockReturnValue({
    mutateAsync,
    mutate: vi.fn(),
    isPending: false,
    isIdle: true,
    isSuccess: false,
    isError: false,
    status: 'idle' as const,
    data: undefined,
    error: null,
    reset: vi.fn(),
    variables: undefined,
    failureCount: 0,
    failureReason: null,
    isPaused: false,
    context: undefined,
    submittedAt: 0,
  } as unknown as ReturnType<typeof useMutation>);
  vi.mocked(useQueryClient).mockReturnValue({
    invalidateQueries: vi.fn(),
    setQueriesData: vi.fn(),
    setQueryData: vi.fn(),
  } as unknown as ReturnType<typeof useQueryClient>);
}

const routes: DeliveryRoutesResponse = {
  branch: { lat: 27.4858, lng: -99.5075, address: 'Sucursal Centro' },
  max_stops: 2,
  total_stops: 2,
  total_distance_km: 4.7,
  total_minutes: 24.8,
  priorities: [],
  unlocated: [],
  trips: [
    {
      trip_no: 1,
      total_distance_km: 4.7,
      total_minutes: 24.8,
      ready_count: 1,
      all_ready: false,
      all_checklists_ok: false,
      stops: [
        {
          id: 10,
          sale_id: 589,
          customer: 'Ana Pérez',
          address: 'Calle 1 #100',
          phone: '8671112222',
          scheduled_date: '2026-12-30',
          status: 'programada',
          ready: false,
          checklist_ok: false,
          detail: '2 x Recámara Colombia',
          lat: 27.49,
          lng: -99.51,
          sequence: 1,
          distance_from_branch_km: 1.2,
          distance_from_prev_km: 1.2,
          estimated_minutes: 12.4,
          travel_min: 12.4,
          cumulative_min: 12.4,
          priority: 1,
        },
        {
          id: 11,
          sale_id: 590,
          customer: 'Luis García',
          address: 'Calle 2 #200',
          status: 'programada',
          ready: true,
          checklist_ok: true,
          detail: '1 x Sofá Nube',
          lat: 27.52,
          lng: -99.54,
          sequence: 2,
          distance_from_branch_km: 3.5,
          distance_from_prev_km: 3.5,
          estimated_minutes: 12.4,
          travel_min: 12.4,
          cumulative_min: 24.8,
          priority: 2,
        },
      ],
    },
  ],
};

const checklist: DeliveryChecklistResponse = {
  delivery_id: 10,
  sale_id: 589,
  ready: true,
  confirmed: false,
  all_ok: false,
  confirmed_at: null,
  confirmed_by: null,
  notes: null,
  can_start_route: false,
  items: [
    { key: '1:Piecera', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Piecera', qty_expected: 1, qty_checked: 0 },
    { key: '1:Buros', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Buros', qty_expected: 2, qty_checked: 0 },
    { key: '1:Respaldo', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Respaldo', qty_expected: 1, qty_checked: 0 },
    { key: '1:Vanity', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Vanity', qty_expected: 1, qty_checked: 0 },
    { key: '1:Espejo grande', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Espejo grande', qty_expected: 1, qty_checked: 0 },
    { key: '1:Cajonera', sale_item_id: 1, product_id: 1, product: 'Recámara Colombia', part_name: 'Cajonera', qty_expected: 1, qty_checked: 0 },
  ],
};

describe('Rutas optimizadas y checklist de piezas', () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue({ ok: true, all_ok: true, confirmed: true, can_start_route: true });
    mockQuery((key) => {
      if (key.includes('routes')) return routes;
      if (key.includes('checklist')) return checklist;
      return undefined;
    });
  });

  it('muestra prioridad, distancias, tiempos y vueltas configurables', () => {
    render(<DeliveryRoutesPanel date="2026-12-30" canOperate deliveries={[]} onOpenChecklist={vi.fn()} />);
    expect(screen.getByText('Optimización de rutas y prioridades')).toBeInTheDocument();
    expect(screen.getByLabelText('Entregas por vuelta')).toHaveValue(5);
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getAllByText(/Prioridad 1/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1.2 km desde sucursal/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vuelta 1' })).toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
  });

  it('permite marcar entregas listas y abrir el checklist de piezas', async () => {
    const onOpenChecklist = vi.fn();
    render(<DeliveryRoutesPanel date="2026-12-30" canOperate deliveries={[]} onOpenChecklist={onOpenChecklist} />);
    fireEvent.click(screen.getByRole('button', { name: /Checklist/ }));
    expect(onOpenChecklist).toHaveBeenCalledWith(expect.objectContaining({ id: 10, sale_id: 589 }));
    fireEvent.click(screen.getByRole('button', { name: /Marcar lista/ }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: 10, ready: true }));
  });

  it('desglosa una recámara por piezas y exige confirmación completa antes de salir a ruta', async () => {
    render(
      <DeliveryChecklistModal
        delivery={{ id: 10, sale_id: 589, scheduled_date: '2026-12-30', stop_order: 1, status: 'programada', detail: '2 x Recámara Colombia' }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText('Recámara Colombia')).toBeInTheDocument();
    expect(screen.getByText('Piecera')).toBeInTheDocument();
    expect(screen.getByText('Buros')).toBeInTheDocument();
    expect(screen.getByText('Espejo grande')).toBeInTheDocument();
    expect(screen.getByText('Cajonera')).toBeInTheDocument();
    const confirmButton = screen.getByRole('button', { name: /Confirmar checklist y marcar lista/ });
    expect(confirmButton).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Marcar todas las piezas como verificadas/ }));
    expect(confirmButton).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(confirmButton).toBeEnabled();
    fireEvent.click(confirmButton);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ id: 10, confirmed: true })));
  });
});

describe('Animación de confirmación de corte de caja', () => {
  it('muestra el dinero entrando a la caja y el monto cerrado', () => {
    render(<CashCloseAnimation amount={12500} difference={0} closedBy="Administrador" onDone={vi.fn()} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('¡Caja cerrada con seguridad!')).toBeInTheDocument();
    expect(screen.getByText('$12,500.00')).toBeInTheDocument();
    expect(screen.getByText(/Coincidencia exacta/)).toBeInTheDocument();
    expect(document.querySelectorAll('.cash-close-bill')).toHaveLength(3);
    expect(document.querySelector('.cash-close-box')).toBeInTheDocument();
  });
});

describe('Corte de caja seguro en dos pasos', () => {
  const cash = {
    day: '2026-12-30',
    income: [{ id: 1, folio: 100, concept: 'Enganche', method: 'efectivo', amount: 5000, user_name: 'Admin' }],
    expenses: [],
    expected: 5000,
    closing: null,
  };

  it('exige conteo, confirmación doble y aceptación antes de sellar', async () => {
    mutateAsync.mockReset().mockResolvedValue({
      expected: 5000,
      counted: 5000,
      difference: 0,
      day: '2026-12-30',
      closed_by_name: 'Administrador',
    });
    mockQuery((key) => (key.includes('cash') ? cash : undefined));
    render(
      <AuthContext.Provider
        value={{
          user: { id: 1, username: 'admin', name: 'Administrador', role: 'admin' },
          isLoading: false,
          isAuthenticated: true,
          login: vi.fn(),
          logout: vi.fn(),
          refreshUser: vi.fn(),
        }}
      >
        <CashPage />
      </AuthContext.Provider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Cerrar el día/ }));
    fireEvent.change(screen.getByLabelText('Billetes o monedas de 1000'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Usar \$5,000.00 como contado/ }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar a confirmación/ }));
    const seal = screen.getByRole('button', { name: /Sellar y cerrar caja/ });
    expect(seal).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.change(screen.getByLabelText(/Vuelve a capturar el efectivo contado/), { target: { value: '5000' } });
    expect(seal).toBeEnabled();
    fireEvent.click(seal);
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        counted: 5000,
        confirm_counted: 5000,
        expected_confirm: 5000,
        difference_ack: undefined,
        notes: undefined,
      })
    );
    expect(await screen.findByText('¡Caja cerrada con seguridad!')).toBeInTheDocument();
  });
});

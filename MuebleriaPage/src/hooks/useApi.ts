import type { UseQueryOptions } from '@tanstack/react-query';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ApiError } from '../lib/api';
import { resolveClientDeviceCode } from '../lib/licenses';
import { queryKeys } from '../lib/queryClient';
import type {
  AlertsSummary,
  NotificationsFeed,
  AIPart3D,
  AuditLogRecord,
  BranchRecord,
  BusinessSettings,
  FurnitureSpec3D,
  CashDayResponse,
  LicenseStatusResponse,
  CustomerRecord,
  BitacoraResponse,
  CustomerSummaryResponse,
  DashboardResponse,
  DeliveryChecklistResponse,
  DeliveryRecord,
  DeliveryRoutesResponse,
  DriverLocationsResponse,
  LeadRecord,
  PendingPaymentRecord,
  PriceChangeRecord,
  ProductRecord,
  PurchaseRecord,
  QuoteRecord,
  ReportsResponse,
  RoomDesignRecord,
  SaleDetail,
  SaleSummary,
  StockMovement,
  SupplierRecord,
  UserRecord,
  WarrantyRecord,
} from '../lib/types';

function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.sales.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.deliveries.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.cash.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.warranties.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.purchases.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
  };
}

export function useApiQuery<T>(
  key: readonly unknown[],
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
  options?: Omit<UseQueryOptions<T, ApiError>, 'queryKey' | 'queryFn'>
) {
  return useQuery<T, ApiError>({
    queryKey: [...key, params],
    queryFn: () => api.get<T>(path, params),
    ...options,
  });
}

// ---------- Dashboard, Reports & Alerts ----------
export function useDashboardStats(enabled = true) {
  return useApiQuery<DashboardResponse>(queryKeys.dashboard.stats(), '/dashboard', undefined, { enabled });
}

export function useReports(
  params?: { start_day?: string; end_day?: string } | boolean,
  enabledArg = true
) {
  const filterParams = typeof params === 'object' ? params : undefined;
  const enabled = typeof params === 'boolean' ? params : enabledArg;
  return useApiQuery<ReportsResponse>(
    [...queryKeys.reports.all, filterParams?.start_day ?? '', filterParams?.end_day ?? ''],
    '/reports',
    filterParams,
    { enabled }
  );
}

export function useAlerts(enabled = true) {
  return useApiQuery<AlertsSummary>(queryKeys.alerts.all, '/alerts', undefined, {
    enabled,
    refetchInterval: 10000,
  });
}

export function useNotifications(enabled = true) {
  return useApiQuery<NotificationsFeed>(queryKeys.notifications.all, '/notifications', undefined, {
    enabled,
    refetchInterval: 10000,
    refetchIntervalInBackground: true,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, number>({
    mutationFn: (id) => api.put(`/notifications/${id}/read`),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all }); },
  });
}

// ---------- Business Settings & Auth ----------
export function useSettings(enabled = true) {
  return useApiQuery<BusinessSettings>(queryKeys.settings.all, '/settings', undefined, {
    enabled,
    refetchInterval: false,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAll();
  return useMutation<BusinessSettings, ApiError, Partial<BusinessSettings>>({
    mutationFn: (payload) => api.put<BusinessSettings>('/settings', payload),
    onSuccess: (updated) => {
      queryClient.setQueriesData({ queryKey: queryKeys.settings.all }, updated);
      invalidate();
    },
  });
}

export function useSeedDemo() {
  const invalidate = useInvalidateAll();
  return useMutation<{ products_created: number; customers_created: number }, ApiError, void>({
    mutationFn: () => api.post('/settings/seed-demo', {}),
    onSuccess: invalidate,
  });
}

export function useChangePassword() {
  return useMutation<{ ok: boolean }, ApiError, { current_password: string; new_password: string }>({
    mutationFn: (payload) => api.put('/auth/password', payload),
  });
}

// ---------- Sales & Quotes ----------
export function useSales(q?: string) {
  return useApiQuery<SaleSummary[]>(queryKeys.sales.list(q), '/sales', q ? { q } : undefined);
}

export function useSale(id: string | undefined) {
  return useApiQuery<SaleDetail>(
    queryKeys.sales.detail(id ?? ''),
    id ? `/sales/${id}` : '',
    undefined,
    { enabled: Boolean(id) }
  );
}

export function useCreateSale() {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number }, ApiError, Record<string, unknown>>({
    mutationFn: (payload) => api.post<{ id: number }>('/sales', payload),
    onSuccess: invalidate,
  });
}

export function useCaptureSalePayment(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number; balance: number }, ApiError, { amount: number; method: string }>({
    mutationFn: (payload) => api.post(`/sales/${saleId}/payments`, payload),
    onSuccess: invalidate,
  });
}

export function useVoidPayment() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { paymentId: number; reason: string }>({
    mutationFn: ({ paymentId, reason }) => api.post(`/payments/${paymentId}/void`, { reason }),
    onSuccess: invalidate,
  });
}

export function useCancelSale(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { reason: string; refund: number; method: string }>({
    mutationFn: (payload) => api.post(`/sales/${saleId}/cancel`, payload),
    onSuccess: invalidate,
  });
}

export function useBitacora(
  startDate?: string | null,
  endDate?: string | null,
  initialBalance = 0
) {
  return useApiQuery<BitacoraResponse>(
    ['bitacora', startDate ?? '', endDate ?? '', initialBalance],
    '/bitacora',
    {
      start_date: startDate ?? undefined,
      end_date: endDate ?? undefined,
      initial_balance: initialBalance || undefined,
    }
  );
}

export function useReturnSaleItems(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; returned_qty: number; condition: string; total: number; balance: number; refund: number; movement_id: number },
    ApiError,
    {
      sale_item_id: number;
      qty: number;
      reason: string;
      condition: 'vendible' | 'dañada';
      proof_photo: string;
      refund?: number;
      method?: string;
    }
  >({
    mutationFn: (payload) => api.post(`/sales/${saleId}/return`, payload),
    onSuccess: invalidate,
  });
}

export function useQuotes() {
  return useApiQuery<QuoteRecord[]>(queryKeys.sales.quotes(), '/quotes');
}

export function useCreateQuote() {
  const invalidate = useInvalidateAll();
  return useMutation<QuoteRecord, ApiError, { customer_id: number; tutorial_session_id?: string; items: { product_id: number; qty: number }[] }>({
    mutationFn: (payload) => api.post('/quotes', payload),
    onSuccess: invalidate,
  });
}

export function useAddCollectionNote(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { note: string; promised_date?: string; promised_amount?: number }>({
    mutationFn: (payload) => api.post(`/sales/${saleId}/collection-note`, payload),
    onSuccess: invalidate,
  });
}

export function useCondoneLateFee(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean }, ApiError, { reason?: string }>({
    mutationFn: (payload) => api.post(`/sales/${saleId}/condone-late-fee`, payload),
    onSuccess: invalidate,
  });
}

export function useConvertApartado(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; type: string; status: string; total: number; balance: number },
    ApiError,
    { type: 'contado' | 'credito'; num_payments?: number; frequency?: string }
  >({
    mutationFn: (payload) => api.post(`/sales/${saleId}/convert-apartado`, payload),
    onSuccess: invalidate,
  });
}

export function useRestructureSale(saleId: string) {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; balance: number },
    ApiError,
    { num_payments: number; frequency: string; start_date?: string; condone_late_fee?: boolean; note?: string }
  >({
    mutationFn: (payload) => api.post(`/sales/${saleId}/restructure`, payload),
    onSuccess: invalidate,
  });
}

// ---------- Customers ----------
export function useCustomers(q?: string) {
  return useApiQuery<CustomerRecord[]>(queryKeys.customers.list(q), '/customers', q ? { q } : undefined);
}

export function useCustomerSummary(id: number | null) {
  return useApiQuery<CustomerSummaryResponse>(
    queryKeys.customers.summary(id ?? ''),
    id ? `/customers/${id}/summary` : '',
    undefined,
    { enabled: Boolean(id) }
  );
}

export function useCreateCustomer() {
  const invalidate = useInvalidateAll();
  return useMutation<CustomerRecord, ApiError, Partial<CustomerRecord> & { tutorial_session_id?: string }>({
    mutationFn: (payload) => api.post('/customers', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateCustomer() {
  const invalidate = useInvalidateAll();
  return useMutation<CustomerRecord, ApiError, { id: number } & Partial<CustomerRecord>>({
    mutationFn: ({ id, ...payload }) => api.put(`/customers/${id}`, payload),
    onSuccess: invalidate,
  });
}

export function useUpdateCustomerCredit() {
  const invalidate = useInvalidateAll();
  return useMutation<
    unknown,
    ApiError,
    { id: number; id_checked: boolean; credit_approved: boolean; credit_limit: number } & Partial<CustomerRecord>
  >({
    mutationFn: ({ id, ...payload }) => api.put(`/customers/${id}/credit`, payload),
    onSuccess: invalidate,
  });
}

// ---------- Products & Inventory ----------
export function useProducts(q?: string) {
  return useApiQuery<ProductRecord[]>(queryKeys.products.list(q), '/products', q ? { q } : undefined);
}

export function useMovements(enabled = true) {
  return useApiQuery<StockMovement[]>(queryKeys.products.movements(), '/movements', undefined, { enabled });
}

export function useCreateProduct() {
  const invalidate = useInvalidateAll();
  return useMutation<ProductRecord, ApiError, Partial<ProductRecord>>({
    mutationFn: (payload) => api.post('/products', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateProduct() {
  const invalidate = useInvalidateAll();
  return useMutation<ProductRecord, ApiError, { id: number } & Partial<ProductRecord>>({
    mutationFn: ({ id, ...payload }) => api.put(`/products/${id}`, payload),
    onSuccess: invalidate,
  });
}

export function useUpdateProductPrice() {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; previous_price_cash: number; previous_price_credit: number; new_price_cash: number; new_price_credit: number },
    ApiError,
    { product_id: number; price_cash?: number; price_credit?: number }
  >({
    mutationFn: ({ product_id, ...payload }) => api.patch(`/products/${product_id}/price`, payload),
    onSuccess: invalidate,
  });
}

export function useUpdateManyProductPrices() {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; updated: number },
    ApiError,
    { updates: { product_id: number; price_cash?: number; price_credit?: number }[] }
  >({
    mutationFn: (payload) => api.patch('/products/prices', payload),
    onSuccess: invalidate,
  });
}

export function usePriceHistory() {
  return useApiQuery<PriceChangeRecord[]>(['price-history'], '/products/price-history');
}

export function useAdjustStock() {
  const invalidate = useInvalidateAll();
  return useMutation<{ stock: number }, ApiError, { id: number; qty: number; reason: string }>({
    mutationFn: ({ id, qty, reason }) => api.post(`/products/${id}/adjust`, { qty, reason }),
    onSuccess: invalidate,
  });
}

export function useBranches() {
  return useQuery<BranchRecord[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });
}

export function useCreateBranch() {
  const invalidate = useInvalidateAll();
  return useMutation<BranchRecord, ApiError, { name: string; address?: string; phone?: string }>({
    mutationFn: (payload) => api.post('/branches', payload),
    onSuccess: invalidate,
  });
}

export function useTransferStock() {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; stock_by_branch: Record<string, number> },
    ApiError,
    { id: number; from_branch_id: number; to_branch_id: number; qty: number; notes?: string }
  >({
    mutationFn: ({ id, ...body }) => api.post(`/products/${id}/transfer`, body),
    onSuccess: invalidate,
  });
}

// ---------- Deliveries ----------
export function useDeliveries(date?: string) {
  return useApiQuery<DeliveryRecord[]>(queryKeys.deliveries.list(date), '/deliveries', date ? { date } : undefined);
}

export function useCreateDelivery() {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number }, ApiError, Record<string, unknown>>({
    mutationFn: (payload) => api.post('/deliveries', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateDeliveryStatus() {
  const invalidate = useInvalidateAll();
  return useMutation<
    unknown,
    ApiError,
    {
      id: number;
      status: 'en_ruta' | 'entregada' | 'fallida';
      received_by?: string;
      signature?: string;
      notes?: string;
      paid?: boolean;
      paid_method?: string;
      paid_amount?: number;
    }
  >({
    mutationFn: ({ id, ...payload }) => api.post(`/deliveries/${id}/status`, payload),
    onSuccess: invalidate,
  });
}

export function useDeliveryRoutes(date?: string, readyOnly = false, maxStops = 5, enabled = true) {
  return useApiQuery<DeliveryRoutesResponse>(
    queryKeys.deliveries.routes(date, readyOnly, maxStops),
    '/delivery-routes',
    { date, ready_only: readyOnly, max_stops: maxStops },
    { enabled }
  );
}

export function useSetDeliveryReady() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean; ready: boolean }, ApiError, { id: number; ready: boolean }>({
    mutationFn: ({ id, ...payload }) => api.post(`/deliveries/${id}/ready`, payload),
    onSuccess: invalidate,
  });
}

export function useUpdateDeliveryLocation() {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number; lat: number; lng: number; saved: boolean }, ApiError, { id: number; lat: number; lng: number }>({
    mutationFn: ({ id, lat, lng }) => api.put(`/deliveries/${id}/location`, { lat, lng }),
    onSuccess: invalidate,
  });
}

export function useAssignDeliveryTrip() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean; trip_no: number; updated: number }, ApiError, { delivery_ids: number[]; trip_no: number }>({
    mutationFn: (payload) => api.post('/deliveries/assign-trip', payload),
    onSuccess: invalidate,
  });
}

export function useDeliveryChecklist(deliveryId: number | null, enabled = true) {
  return useApiQuery<DeliveryChecklistResponse>(
    queryKeys.deliveries.checklist(deliveryId ?? 0),
    deliveryId ? `/deliveries/${deliveryId}/checklist` : '/deliveries/0/checklist',
    undefined,
    { enabled: enabled && deliveryId !== null }
  );
}

export function useSaveDeliveryChecklist() {
  const invalidate = useInvalidateAll();
  return useMutation<
    DeliveryChecklistResponse,
    ApiError,
    { id: number; items: { key: string; qty_checked: number }[]; confirmed?: boolean; notes?: string; pre_load_photos?: string[] }
  >({
    mutationFn: ({ id, ...payload }) => api.post(`/deliveries/${id}/checklist`, payload),
    onSuccess: invalidate,
  });
}

export function useReassignDelivery() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean; driver_id: number; driver_name?: string }, ApiError, { deliveryId: number; driver_id: number; scheduled_date?: string }>({
    mutationFn: ({ deliveryId, ...body }) => api.post(`/deliveries/${deliveryId}/assign`, body),
    onSuccess: invalidate,
  });
}

export function useCancelDelivery() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean }, ApiError, { deliveryId: number; reason: string }>({
    mutationFn: ({ deliveryId, reason }) => api.post(`/deliveries/${deliveryId}/cancel`, { reason }),
    onSuccess: invalidate,
  });
}

// ---------- Collections ----------
export function usePendingPayments() {
  return useApiQuery<PendingPaymentRecord[]>(queryKeys.collections.pending(), '/pending-payments');
}

export function useOverduePayments(filter: 'overdue' | 'promises_today' | 'all' = 'overdue') {
  return useApiQuery<SaleSummary[]>(
    [...queryKeys.collections.overdue(), filter],
    '/collections',
    filter === 'overdue' ? undefined : { filter }
  );
}

export function useCapturePendingPayment() {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number | null; balance: number; reconciled?: boolean }, ApiError, { id: number; amount: number; method: string }>({
    mutationFn: ({ id, ...payload }) => api.post(`/pending-payments/${id}/capture`, payload),
    onSuccess: invalidate,
  });
}

export function useDismissPendingPayment() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { id: number; reason: string }>({
    mutationFn: ({ id, reason }) => api.post(`/pending-payments/${id}/dismiss`, { reason }),
    onSuccess: invalidate,
  });
}

// ---------- Cash ----------
export function useCashToday(date?: string) {
  return useApiQuery<CashDayResponse>(queryKeys.cash.day(date), '/cash', date ? { date } : undefined);
}

export function useCreateExpense() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { concept: string; category?: string; amount: number; method: string }>({
    mutationFn: (payload) => api.post('/expenses', payload),
    onSuccess: invalidate,
  });
}

export function useSetCashOpening() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean; day: string; opening_float: number }, ApiError, { amount: number }>({
    mutationFn: (payload) => api.post('/cash/opening', payload),
    onSuccess: invalidate,
  });
}

export function useCloseCash() {
  const invalidate = useInvalidateAll();
  return useMutation<
    { expected: number; counted: number; difference: number; day: string; closed_by_name: string },
    ApiError,
    {
      counted: number;
      confirm_counted: number;
      expected_confirm: number;
      card_counted?: number;
      transfer_counted?: number;
      difference_ack?: boolean;
      notes?: string;
    }
  >({
    mutationFn: (payload) => api.post('/cash/close', payload),
    onSuccess: invalidate,
  });
}

export function useAuditLogs(enabled = true) {
  return useApiQuery<AuditLogRecord[]>(['audit-logs'], '/audit-logs', undefined, { enabled });
}

// ---------- Warranties ----------
export function useWarranties() {
  return useApiQuery<WarrantyRecord[]>(queryKeys.warranties.list(), '/warranties');
}

export function useCreateWarranty() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { sale_item_id: number; issue: string }>({
    mutationFn: (payload) => api.post('/warranties', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateWarranty() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { id: number; status: string; resolution: string }>({
    mutationFn: ({ id, ...payload }) => api.put(`/warranties/${id}`, payload),
    onSuccess: invalidate,
  });
}

// ---------- Purchases & Suppliers ----------
export function usePurchases() {
  return useApiQuery<PurchaseRecord[]>(queryKeys.purchases.list(), '/purchases');
}

export function useSuppliers() {
  return useApiQuery<SupplierRecord[]>(queryKeys.purchases.suppliers(), '/suppliers');
}

export function useCreateSupplier() {
  const invalidate = useInvalidateAll();
  return useMutation<
    SupplierRecord,
    ApiError,
    { name: string; phone?: string; contact?: string; rfc?: string; credit_days?: number; category?: string; bank_info?: string; tutorial_session_id?: string }
  >({
    mutationFn: (payload) => api.post('/suppliers', payload),
    onSuccess: invalidate,
  });
}

export function useCreatePurchase() {
  const invalidate = useInvalidateAll();
  return useMutation<
    PurchaseRecord,
    ApiError,
    {
      supplier_id: number;
      expected_date?: string;
      due_date?: string;
      notes?: string;
      tutorial_session_id?: string;
      items: { product_id: number; qty: number; cost: number }[];
    }
  >({
    mutationFn: (payload) => api.post('/purchases', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateSupplier() {
  const invalidate = useInvalidateAll();
  return useMutation<
    SupplierRecord,
    ApiError,
    { id: number; name?: string; phone?: string; contact?: string; rfc?: string; credit_days?: number; category?: string; bank_info?: string }
  >({
    mutationFn: ({ id, ...payload }) => api.put(`/suppliers/${id}`, payload),
    onSuccess: invalidate,
  });
}

export function useReceivePurchase() {
  const invalidate = useInvalidateAll();
  return useMutation<
    { ok: boolean; status?: string },
    ApiError,
    number | { id: number; items?: { product_id: number; qty: number }[] }
  >({
    mutationFn: (arg) => {
      if (typeof arg === 'number') return api.post(`/purchases/${arg}/receive`, {});
      return api.post(`/purchases/${arg.id}/receive`, arg.items ? { items: arg.items } : {});
    },
    onSuccess: invalidate,
  });
}

export function usePaySupplier() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { id: number; amount: number; method: string; reference?: string }>({
    mutationFn: ({ id, amount, method, reference }) => api.post(`/purchases/${id}/pay`, { amount, method, reference }),
    onSuccess: invalidate,
  });
}

// ---------- Users ----------
export function useUsers(enabled = true) {
  return useApiQuery<UserRecord[]>(queryKeys.users.list(), '/users', undefined, { enabled });
}

export function useCreateUser() {
  const invalidate = useInvalidateAll();
  return useMutation<{ id: number }, ApiError, { username: string; name: string; password: string; role: string; commission_pct: number }>({
    mutationFn: (payload) => api.post('/users', payload),
    onSuccess: invalidate,
  });
}

export function useUpdateUser() {
  const invalidate = useInvalidateAll();
  return useMutation<
    UserRecord,
    ApiError,
    { id: number; name?: string; role?: string; commission_pct?: number; password?: string }
  >({
    mutationFn: ({ id, ...payload }) => api.put(`/users/${id}`, payload),
    onSuccess: invalidate,
  });
}

export function useLeads(enabled = true) {
  return useApiQuery<LeadRecord[]>(['leads'], '/leads', undefined, { enabled });
}

export function useUpdateLead() {
  const invalidate = useInvalidateAll();
  return useMutation<LeadRecord, ApiError, { id: number; status?: string; notes?: string }>({
    mutationFn: ({ id, ...payload }) => api.patch(`/leads/${id}`, payload),
    onSuccess: invalidate,
  });
}

export function useRoomDesigns(enabled = true) {
  return useApiQuery<RoomDesignRecord[]>(['room-designs'], '/room-designs', undefined, { enabled });
}

export function useSaveRoomDesign() {
  const invalidate = useInvalidateAll();
  return useMutation<
    RoomDesignRecord,
    ApiError,
    {
      name: string;
      customer_id?: number | null;
      room_width_cm: number;
      room_depth_cm: number;
      floor_finish: string;
      items: { product_id: number; x_cm: number; z_cm: number; rot_deg: number }[];
    }
  >({
    mutationFn: (payload) => api.post('/room-designs', payload),
    onSuccess: invalidate,
  });
}

export function useDeleteRoomDesign() {
  const invalidate = useInvalidateAll();
  return useMutation<{ ok: boolean }, ApiError, number>({
    mutationFn: (id) => api.delete(`/room-designs/${id}`),
    onSuccess: invalidate,
  });
}

export function useToggleUserActive() {
  const invalidate = useInvalidateAll();
  return useMutation<unknown, ApiError, { id: number; active: boolean }>({
    mutationFn: ({ id, active }) => api.put(`/users/${id}/active`, { active }),
    onSuccess: invalidate,
  });
}

// ---------- Inteligencia Artificial ----------
export function useTestAI() {
  return useMutation<{ ok: boolean; provider: string; model: string; response: string }, ApiError, { provider?: string } | undefined>({
    mutationFn: (payload) => api.post('/ai/test', payload ?? {}),
  });
}

export function useAnalyzeFurniturePhoto() {
  return useMutation<
    FurnitureSpec3D,
    ApiError,
    { image_url?: string; image_urls?: string[]; name?: string; category?: string }
  >({
    mutationFn: (payload) => api.post<FurnitureSpec3D>('/ai/analyze-photo', payload),
  });
}

export function useAIAssistant() {
  return useMutation<{
    answer: string;
    provider?: string;
    context: Record<string, unknown>;
    pending_action?: {
      type: string;
      label: string;
      summary: string;
      confirm_message: string;
      action_token: string;
      payload: Record<string, unknown>;
    };
  }, ApiError, { question: string }>({
    mutationFn: (payload) => api.post('/ai/assistant', payload),
  });
}

export function useAIDescribeProduct() {
  return useMutation<
    { title: string; description: string; whatsapp: string; features: string[]; tips: string },
    ApiError,
    Record<string, unknown>
  >({
    mutationFn: (payload) => api.post('/ai/describe-product', payload),
  });
}

export function useAIRoomLayout() {
  return useMutation<
    { explanation: string; items: { product_id: number; x: number; z: number; rotationDeg: number }[] },
    ApiError,
    { width_m: number; depth_m: number }
  >({
    mutationFn: (payload) => api.post('/ai/room-layout', payload),
  });
}

export function useAIDailyBrief() {
  return useMutation<
    { summary: string; provider: string; source: 'ai' | 'local'; metrics: Record<string, number | string> },
    ApiError,
    void
  >({
    mutationFn: () => api.post('/ai/daily-brief', {}),
  });
}

export function useDriverLocations(enabled = true) {
  return useQuery<DriverLocationsResponse, ApiError>({
    queryKey: ['driver-locations'],
    queryFn: () => api.get<DriverLocationsResponse>('/driver-locations'),
    enabled,
    refetchInterval: enabled ? 6000 : false,
  });
}

// ---------- Licencias ----------
export function useLicenseDevice(slot: 'web' | 'mobile' = 'web') {
  return useQuery<LicenseStatusResponse, ApiError>({
    queryKey: ['license', 'device', slot],
    queryFn: async () => {
      const device_code = await resolveClientDeviceCode();
      return api.get<LicenseStatusResponse>('/license/device', { slot, device_code });
    },
    retry: false,
    refetchOnWindowFocus: true,
  });
}

export function useActivateLicense() {
  const queryClient = useQueryClient();
  return useMutation<LicenseStatusResponse, ApiError, { token: string; slot: 'web' | 'mobile' }>({
    mutationFn: async (payload) => {
      const device_code = await resolveClientDeviceCode();
      return api.post('/license/activate', { ...payload, device_code });
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['license', 'device', variables.slot], data);
      void queryClient.invalidateQueries({ queryKey: ['license', 'device', variables.slot] });
    },
  });
}

export type AICustomPart = AIPart3D;

import type { Frequency, PaymentMethod, Role } from '@lib/utils/constants';
import type { LicensePlanInfo } from '@lib/licenses';

export type FurnitureCategory = 'sala' | 'comedor' | 'recamara' | 'oficina' | 'almacenamiento' | 'otro';
export type FurnitureShape3D = 'sofa' | 'mesa' | 'cama' | 'escritorio' | 'estante' | 'silla' | 'ropero' | 'caja';

export interface AuthUser {
  id: number | string;
  name: string;
  role: string;
  username?: string;
  commission_pct?: number;
  active?: boolean;
  tutorial_pending?: boolean;
}

export interface UserRecord {
  id: number;
  username: string;
  name: string;
  role: Role;
  commission_pct: number;
  active: boolean;
}

export interface CreditPersonalRef {
  name?: string;
  address?: string;
  phone?: string;
  relation?: string;
}

export interface CreditCommercialRef {
  company?: string;
  client_time?: string;
  active_account?: string;
  paid_account?: string;
  authorized_amount?: string;
}

export interface CreditRentalInfo {
  landlord_name?: string;
  rent_years?: string;
  rent_amount?: string;
  landlord_phone?: string;
}

export interface CustomerRecord {
  id: number;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  references_text?: string | null;
  curp?: string | null;
  ine_folio?: string | null;
  birth_date?: string | null;
  marital_status?: string | null;
  occupation?: string | null;
  workplace?: string | null;
  work_address?: string | null;
  job_position?: string | null;
  work_phone?: string | null;
  monthly_income?: number | null;
  housing_type?: string | null;
  years_at_address?: string | null;
  spouse_name?: string | null;
  spouse_address?: string | null;
  spouse_phone?: string | null;
  spouse_email?: string | null;
  spouse_marital_status?: string | null;
  spouse_occupation?: string | null;
  spouse_company?: string | null;
  spouse_work_address?: string | null;
  spouse_work_phone?: string | null;
  spouse_position?: string | null;
  spouse_income?: string | null;
  personal_refs?: CreditPersonalRef[] | null;
  rental_info?: CreditRentalInfo | null;
  commercial_refs?: CreditCommercialRef[] | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  emergency_contact_relation?: string | null;
  credit_officer_name?: string | null;
  credit_approved_at?: string | null;
  credit_notes?: string | null;
  id_checked: boolean;
  credit_approved: boolean;
  credit_limit: number;
  credit_grade?: 'A' | 'B' | 'C';
  rfc?: string | null;
  razon_social?: string | null;
  regimen_fiscal?: string | null;
  codigo_postal?: string | null;
  uso_cfdi?: string | null;
  created_by_name?: string | null;
  created_at?: string;
}

export interface ProductRecord {
  id: number;
  sku: string;
  name: string;
  model?: string | null;
  color?: string | null;
  size?: string | null;
  category?: string | null;
  shape_3d?: string | null;
  width_cm?: number | null;
  height_cm?: number | null;
  depth_cm?: number | null;
  material?: string | null;
  color_hex?: string | null;
  image_url?: string | null;
  spec_3d?: FurnitureSpec3D | null;
  zone?: string | null;
  clave_prod_serv?: string | null;
  clave_unidad?: string | null;
  cost?: number;
  price_cash: number;
  price_credit: number;
  max_cash_discount_pct?: number;
  cash_discount_eligible?: boolean;
  min_stock: number;
  low_stock?: boolean;
  stock: number;
  stock_by_branch?: Record<string, number>;
  reserved: number;
  available: number;
  active: boolean;
  parts?: ProductPart[];
  updated_at?: string;
}

export interface ProductPart {
  name: string;
  qty: number;
}

export interface StockMovement {
  id: number;
  product_id: number;
  sku?: string;
  product?: string;
  qty: number;
  reason: string;
  ref?: string | null;
  user_id: number;
  user_name?: string;
  day?: string;
  created_at: string;
  condition?: 'vendible' | 'dañada';
  return_reason?: string;
  return_qty?: number;
  proof_photo?: string | null;
  sale_id?: number;
  sale_item_id?: number;
}

export interface PriceChangeRecord {
  id: number;
  product_id: number;
  sku?: string;
  name?: string;
  previous_price_cash: number;
  previous_price_credit: number;
  new_price_cash: number;
  new_price_credit: number;
  user_id: number;
  user_name?: string;
  day: string;
  created_at: string;
}

export interface SupplierRecord {
  id: number;
  name: string;
  phone?: string | null;
  contact?: string | null;
  rfc?: string | null;
  credit_days?: number;
  category?: string | null;
  bank_info?: string | null;
}

export interface PurchaseItem {
  product_id: number;
  name: string;
  qty: number;
  received_qty?: number;
  cost: number;
}

export interface PurchasePaymentEntry {
  amount: number;
  method: PaymentMethod;
  reference?: string | null;
  day: string;
  user_id?: number;
  created_at?: string;
}

export interface PurchaseRecord {
  id: number;
  supplier_id: number;
  supplier?: string;
  items: PurchaseItem[];
  detail: string;
  status: 'pedida' | 'recibida' | 'parcial' | 'cancelada';
  total: number;
  paid: number;
  due_date?: string | null;
  notes?: string | null;
  payment_history?: PurchasePaymentEntry[];
  expected_date?: string | null;
  created_at: string;
}

export interface QuoteItem {
  product_id: number;
  sku: string;
  name: string;
  qty: number;
  price_cash: number;
  price_credit: number;
}

export interface QuoteRecord {
  id: number;
  customer_id: number;
  customer?: string;
  seller_id: number;
  seller?: string;
  items: QuoteItem[];
  total_cash: number;
  total_credit: number;
  valid_until: string;
  status?: 'activa' | 'convertida';
  converted_sale_id?: number | null;
  created_at: string;
}

export interface SaleItemRecord {
  id: number;
  product_id: number;
  sku: string;
  name: string;
  qty: number;
  unit_price: number;
  delivered_qty: number;
  returned_qty?: number;
  return_reason?: string | null;
  return_condition?: 'vendible' | 'dañada' | null;
  return_photo?: string | null;
}

export interface SaleReturnRecord {
  sale_item_id: number;
  product_id: number;
  sku: string;
  name: string;
  qty: number;
  amount: number;
  reason: string;
  condition: 'vendible' | 'dañada';
  proof_photo: string;
  refund: number;
  refund_method?: string | null;
  user_id: number;
  user_name?: string;
  day: string;
  created_at: string;
  total_after: number;
}

export interface SaleInstallmentRecord {
  number: number;
  due_date: string;
  amount: number;
  paid?: number;
}

export interface SalePaymentRecord {
  id: number;
  sale_id: number;
  amount: number;
  method: PaymentMethod;
  concept: string;
  user_id: number;
  user_name?: string;
  voided: boolean;
  void_reason?: string;
  balance_before?: number;
  balance_after?: number;
  day: string;
  created_at: string;
}

export interface SaleDeliverySummary {
  id: number;
  scheduled_date: string;
  status: 'programada' | 'en_ruta' | 'entregada' | 'fallida' | 'cancelada';
  route?: string | null;
  received_by?: string | null;
}

export interface SaleSummary {
  id: number;
  customer_id: number;
  customer?: string;
  phone?: string;
  seller_id: number;
  seller?: string;
  type: 'contado' | 'credito' | 'apartado';
  status: 'activa' | 'apartado' | 'liquidada' | 'cancelada';
  cash_price?: number;
  subtotal: number;
  discount: number;
  total: number;
  down_payment: number;
  paid: number;
  refunded?: number;
  balance: number;
  overdue: number;
  days_overdue?: number;
  late_fee?: number;
  late_fee_condoned?: boolean;
  total_with_late_fee?: number;
  latest_collection_note?: CollectionNoteRecord | null;
  promised_date?: string | null;
  promised_amount?: number | null;
  promised_today?: boolean;
  apartado_expires_at?: string | null;
  apartado_expired?: boolean;
  total_qty?: number;
  delivered_qty?: number;
  delivery_status?: 'pendiente' | 'parcial' | 'entregado' | 'cancelada';
  cfdi_uuid?: string | null;
  cfdi_status?: string | null;
  frequency?: Frequency | null;
  num_payments?: number | null;
  items: SaleItemRecord[];
  installments: SaleInstallmentRecord[];
  notes?: string | null;
  day: string;
  created_at: string;
}

export interface CollectionNoteRecord {
  note: string;
  promised_date?: string | null;
  promised_amount?: number | null;
  user_id: number;
  user_name?: string;
  day: string;
  created_at: string;
}

export interface SaleDetail extends SaleSummary {
  customerData?: CustomerRecord | null;
  deliveries: SaleDeliverySummary[];
  payments: SalePaymentRecord[];
  collection_notes?: CollectionNoteRecord[];
  restructure_history?: {
    day: string;
    old_num_payments: number;
    new_num_payments: number;
    frequency: string;
    balance_restructured: number;
    note?: string;
    user_name?: string;
  }[];
  cancel_reason?: string;
}

export interface DeliveryRecord {
  id: number;
  sale_id: number;
  scheduled_date: string;
  driver_id?: number | null;
  driver?: string;
  route?: string | null;
  stop_order: number;
  notes?: string | null;
  status: 'programada' | 'en_ruta' | 'entregada' | 'fallida' | 'cancelada';
  customer?: string;
  phone?: string;
  address?: string;
  detail: string;
  received_by?: string | null;
  has_signature?: boolean;
  paid_reported?: boolean;
  reported_amount?: number | null;
  sale_type?: 'contado' | 'credito';
  sale_status?: 'activa' | 'liquidada' | 'cancelada';
  sale_total?: number;
  sale_paid?: number;
  sale_balance?: number;
  collect_on_delivery?: boolean;
  amount_to_collect?: number;
  ready?: boolean;
  trip_no?: number | null;
  checklist_ok?: boolean;
  lat?: number | null;
  lng?: number | null;
  branch?: { lat: number; lng: number; address?: string } | null;
}

export interface DeliveryRouteStop {
  id: number;
  sale_id: number;
  customer?: string;
  address?: string;
  phone?: string;
  scheduled_date?: string;
  status: string;
  driver_id?: number | null;
  trip_no?: number | null;
  ready: boolean;
  checklist_ok: boolean;
  detail: string;
  lat: number;
  lng: number;
  sequence: number;
  distance_from_branch_km: number;
  distance_from_prev_km: number;
  estimated_minutes: number;
  travel_min: number;
  cumulative_min: number;
  priority: number;
  location_source?: string | null;
  geocoded?: boolean;
}

export interface DeliveryRouteTrip {
  trip_no: number;
  stops: DeliveryRouteStop[];
  total_distance_km: number;
  total_minutes: number;
  ready_count: number;
  all_ready: boolean;
  all_checklists_ok: boolean;
}

export interface DeliveryRoutesResponse {
  branch: { lat: number; lng: number; address?: string | null };
  max_stops: number;
  total_stops: number;
  total_distance_km: number;
  total_minutes: number;
  distance_source?: 'vial_real' | 'estimada';
  geocoded_count?: number;
  priorities: DeliveryRouteStop[];
  trips: DeliveryRouteTrip[];
  unlocated: DeliveryRouteStop[];
}

export interface DeliveryChecklistItem {
  key: string;
  sale_item_id: number;
  product_id: number;
  product: string;
  part_name: string;
  qty_expected: number;
  qty_checked: number;
}

export interface DeliveryChecklistResponse {
  delivery_id: number;
  sale_id: number;
  items: DeliveryChecklistItem[];
  ready: boolean;
  confirmed: boolean;
  all_ok: boolean;
  confirmed_at?: string | null;
  confirmed_by?: number | null;
  notes?: string | null;
  can_start_route: boolean;
}

export interface PendingPaymentRecord {
  id: number;
  sale_id: number;
  delivered_at: string;
  reported_amount: number | null;
  reported_method?: string | null;
  driver?: string;
  customer?: string;
}

export interface CashIncomeRow {
  id: number;
  folio: number;
  concept: string;
  method: PaymentMethod;
  amount: number;
  user_name?: string;
}

export interface CashExpenseRow {
  id: number;
  concept: string;
  category?: string;
  method: PaymentMethod;
  amount: number;
  user_id?: number;
  day?: string;
  created_at?: string;
}

export interface CashMethodBucket {
  income: number;
  expense: number;
  net: number;
}

export interface CashClosingRecord {
  id: number;
  day: string;
  expected: number;
  counted: number;
  difference?: number;
  notes?: string | null;
  user_id: number;
  user_name?: string | null;
  created_at: string;
}

export interface CashDayResponse {
  day: string;
  income: CashIncomeRow[];
  expenses: CashExpenseRow[];
  totals_by_method?: {
    efectivo: CashMethodBucket;
    tarjeta: CashMethodBucket;
    transferencia: CashMethodBucket;
  };
  opening_float?: number;
  expected: number;
  closing: CashClosingRecord | null;
}

export interface AuditLogRecord {
  id: number;
  action: string;
  entity: string;
  entity_id: string | number;
  user_id?: number | null;
  user_name?: string;
  role?: string;
  details?: Record<string, unknown>;
  day: string;
  created_at: string;
}

export interface WarrantyRecord {
  id: number;
  sale_item_id: number;
  folio: number;
  product: string;
  customer?: string;
  phone?: string;
  issue: string;
  status: 'abierta' | 'en_proveedor' | 'resuelta' | 'rechazada';
  resolution?: string | null;
  created_at: string;
}

export interface DashboardSellerStat {
  seller: string;
  sales: number;
  total: number;
  commission: number;
}

export interface DashboardResponse {
  sales_today: number;
  collected_today: number;
  pending_deliveries: number;
  receivable: number;
  overdue: number;
  payable: number;
  net_flow_cpp_cps?: number;
  inventory_value: number;
  low_stock: ProductRecord[];
  by_seller: DashboardSellerStat[];
}

export interface AIProviderStatus {
  id: 'gemini' | 'openai' | 'groq' | 'cohere';
  label: string;
  default_model: string;
  configured: boolean;
  has_db_key: boolean;
  has_env_key: boolean;
  source: 'database' | 'env' | 'both' | 'none';
  masked_key: string;
  db_masked_key: string;
  env_masked_key: string;
}

export interface BranchRecord {
  id: number;
  name: string;
  address?: string;
  city?: string;
  phone?: string;
  is_default?: boolean;
}

export interface FiscalProfile {
  rfc: string;
  razon_social: string;
  regimen_fiscal: string;
  cp_expedicion: string;
  iva_pct: number;
  pac_provider: string;
}

export interface BusinessSettings {
  id?: number;
  name: string;
  legalName: string;
  address: string;
  city: string;
  branch_lat?: number | null;
  branch_lng?: number | null;
  phone: string;
  lateInterest: string;
  late_fee_pct_monthly?: number;
  apartado_valid_days?: number;
  creditTerms: string;
  warranty: string;
  privacy: string;
  seller_max_discount_pct: number;
  quote_valid_days: number;
  whatsapp_prefix: string;
  public_catalog_url?: string;
  schedule_hours?: string;
  fiscal_profile?: FiscalProfile;
  ai_provider?: string;
  ai_model?: string;
  ai_api_key?: string;
  has_ai_api_key?: boolean;
  ai_providers_available?: string[];
  ai_providers_status?: Record<'gemini' | 'openai' | 'groq' | 'cohere', AIProviderStatus>;
  ai_keys_update?: Record<string, string>;
  ai_keys_clear?: string[];
}

export interface AIPart3D {
  kind: 'box' | 'cylinder' | 'sphere';
  label?: string;
  position: [number, number, number];
  size: [number, number, number];
  rotation?: [number, number, number];
  color_hex: string;
  material: 'wood' | 'fabric' | 'leather' | 'metal' | 'glass' | 'ceramic' | 'plastic';
}

export interface FurnitureSpec3D {
  shape_3d: string;
  category: string;
  name: string;
  model?: string;
  width_cm: number;
  height_cm: number;
  depth_cm: number;
  color_hex: string;
  material: string;
  style?: {
    upholsteryStyle?: string;
    legStyle?: string;
    armStyle?: string;
    backStyle?: string;
    tuftCols?: number;
    tuftRows?: number;
  };
  confidence: number;
  description: string;
  notes: string[];
  parts: AIPart3D[];
  detected_items?: FurnitureSpec3D[];
}

export interface AlertsSummary {
  low_stock_count: number;
  pending_payments_count: number;
  overdue_count: number;
  pending_deliveries_count: number;
  expiring_apartados_count?: number;
}

export interface AdminNotification {
  id: number;
  type: string;
  title: string;
  message: string;
  href: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsFeed {
  items: AdminNotification[];
  unread_count: number;
}

export interface CustomerSummaryResponse {
  customer: CustomerRecord;
  used_credit: number;
  available_credit: number;
  overdue_total: number;
  total_spent: number;
  credit_score?: number;
  credit_grade?: 'A' | 'B' | 'C';
  utilization_pct?: number;
  sales: SaleSummary[];
}

export interface BitacoraRow {
  no: number;
  fecha: string;
  descripcion: string;
  ingreso: number;
  egreso: number;
  metodo_pago: string;
  saldo: number;
  tipo: 'ingreso' | 'egreso';
  folio?: number | null;
}

export interface BitacoraResponse {
  code: string;
  initial_balance: number;
  prior_balance: number;
  start_date: string | null;
  end_date: string;
  final_balance: number;
  total_ingreso: number;
  total_egreso: number;
  rows: BitacoraRow[];
}

export interface LicenseStatusResponse {
  contact: {
    email: string;
    phone: string;
    whatsapp: string;
  };
  activated: boolean;
  expired: boolean;
  days_remaining: number | null;
  warning: boolean;
  warning_message: string | null;
  expires_at: string | null;
  device_code: string;
  device_label?: string;
  slot: 'web' | 'mobile';
  license_id?: string | null;
  plan?: string | null;
  token_id?: number | null;
  uses?: number | null;
  max_uses?: number | null;
  customer?: string | null;
  plans?: LicensePlanInfo[];
}

export interface ReportCommissionRow {
  seller_id: number;
  seller_name: string;
  role: string;
  commission_pct: number;
  sales_count: number;
  cash_total: number;
  credit_total: number;
  apartado_total: number;
  total_sold: number;
  commission_total: number;
}

export interface LeadRecord {
  id: number;
  name: string;
  business?: string | null;
  contact: string;
  plan_id: string;
  computers_count: number;
  mobile_uses?: number;
  include_implementation?: boolean;
  device_code?: string | null;
  estimated_total: number;
  status?: 'nuevo' | 'contactado' | 'convertido' | 'descartado';
  notes?: string;
  day: string;
  created_at: string;
}

export interface RoomDesignRecord {
  id: number;
  name: string;
  customer_id?: number | null;
  room_width_cm: number;
  room_depth_cm: number;
  floor_finish: string;
  items: { product_id: number; x_cm: number; z_cm: number; rot_deg: number }[];
  created_by_name?: string;
  day: string;
  created_at: string;
}

export interface ReportsResponse {
  daily_sales: {
    day: string;
    sales_count: number;
    sales_total: number;
    collected_total: number;
  }[];
  top_products: {
    product_id: number;
    sku: string;
    name: string;
    qty: number;
    revenue: number;
  }[];
  aging: {
    bucket_1_15: number;
    bucket_16_30: number;
    bucket_31_plus: number;
  };
  commissions_by_seller?: ReportCommissionRow[];
  margin: {
    revenue: number;
    estimated_cost: number;
    gross_profit: number;
    margin_pct: number;
  };
  stock_summary: {
    total_skus: number;
    total_units: number;
    low_stock_count: number;
    out_of_stock_count: number;
  };
}

export interface DriverLocationRecord {
  user_id: number;
  user_name: string;
  role: string;
  lat: number | null;
  lng: number | null;
  accuracy?: number | null;
  delivery_id?: number | null;
  delivery_customer?: string | null;
  delivery_address?: string | null;
  returning_to_branch: boolean;
  distance_to_branch_m?: number | null;
  tracking: boolean;
  arrived_at_branch?: boolean;
  stopped_reason?: string | null;
  stopped_at?: string | null;
  updated_at?: string | null;
}

export interface DriverLocationsResponse {
  branch: { lat: number; lng: number; address?: string };
  drivers: DriverLocationRecord[];
}

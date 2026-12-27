import type { Frequency, PaymentMethod, Role } from '@lib/utils/constants';

export type FurnitureCategory = 'sala' | 'comedor' | 'recamara' | 'oficina' | 'almacenamiento' | 'otro';
export type FurnitureShape3D = 'sofa' | 'mesa' | 'cama' | 'escritorio' | 'estante' | 'silla' | 'ropero' | 'caja';

export interface AuthUser {
  id: number | string;
  name: string;
  role: string;
  username?: string;
  commission_pct?: number;
  active?: boolean;
}

export interface UserRecord {
  id: number;
  username: string;
  name: string;
  role: Role;
  commission_pct: number;
  active: boolean;
}

export interface CustomerRecord {
  id: number;
  name: string;
  phone: string;
  address?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  references_text?: string | null;
  id_checked: boolean;
  credit_approved: boolean;
  credit_limit: number;
  rfc?: string | null;
  razon_social?: string | null;
  regimen_fiscal?: string | null;
  codigo_postal?: string | null;
  uso_cfdi?: string | null;
  email?: string | null;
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
  cost?: number;
  price_cash: number;
  price_credit: number;
  min_stock: number;
  stock: number;
  reserved: number;
  available: number;
  active: boolean;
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
  invoice_ref?: string | null;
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
  type: 'contado' | 'credito';
  status: 'activa' | 'liquidada' | 'cancelada';
  cash_price?: number;
  subtotal: number;
  discount: number;
  total: number;
  down_payment: number;
  paid: number;
  balance: number;
  overdue: number;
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

export interface InvoiceItemRecord {
  clave_prod_serv: string;
  clave_unidad: string;
  sku: string;
  descripcion: string;
  cantidad: number;
  valor_unitario: number;
  importe: number;
}

export interface InvoiceRecord {
  id: number;
  sale_id: number;
  customer_id: number;
  customer_name?: string;
  serie: string;
  emisor_rfc: string;
  emisor_nombre: string;
  emisor_regimen: string;
  lugar_expedicion: string;
  receptor_rfc: string;
  receptor_nombre: string;
  receptor_regimen: string;
  receptor_cp: string;
  uso_cfdi: string;
  email?: string;
  forma_pago: string;
  metodo_pago: 'PUE' | 'PPD';
  moneda: string;
  subtotal: number;
  iva: number;
  total: number;
  clave_prod_serv: string;
  status: 'borrador_cfdi' | 'timbrada' | 'cancelada';
  uuid?: string | null;
  items: InvoiceItemRecord[];
  day: string;
  created_at: string;
}

export interface SaleDetail extends SaleSummary {
  customerData?: CustomerRecord | null;
  deliveries: SaleDeliverySummary[];
  payments: SalePaymentRecord[];
  collection_notes?: CollectionNoteRecord[];
  invoices?: InvoiceRecord[];
  invoice_id?: number;
  invoice_status?: string;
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
  paid_reported?: boolean;
  reported_amount?: number | null;
}

export interface PendingPaymentRecord {
  id: number;
  sale_id: number;
  delivered_at: string;
  reported_amount: number | null;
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
  user_id: number;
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
  expected: number;
  closing: CashClosingRecord | null;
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

export interface BusinessSettings {
  id?: number;
  name: string;
  legalName: string;
  address: string;
  city: string;
  phone: string;
  rfc?: string;
  regimen_fiscal?: string;
  cp_expedicion?: string;
  iva_pct?: number;
  pac_provider?: string;
  lateInterest: string;
  creditTerms: string;
  warranty: string;
  privacy: string;
  seller_max_discount_pct: number;
  quote_valid_days: number;
  brand_color: string;
  whatsapp_prefix: string;
  ai_provider?: string;
  ai_model?: string;
  ai_api_key?: string;
  has_ai_api_key?: boolean;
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
}

export interface AlertsSummary {
  low_stock_count: number;
  pending_payments_count: number;
  overdue_count: number;
  pending_deliveries_count: number;
}

export interface CustomerSummaryResponse {
  customer: CustomerRecord;
  used_credit: number;
  available_credit: number;
  overdue_total: number;
  total_spent: number;
  credit_score?: number;
  utilization_pct?: number;
  sales: SaleSummary[];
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

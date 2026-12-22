CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','vendedor','cobrador','repartidor','bodega')),
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (commission_pct BETWEEN 0 AND 100),
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT, neighborhood TEXT, city TEXT,
  references_text TEXT, id_checked BOOLEAN NOT NULL DEFAULT FALSE,
  credit_approved BOOLEAN NOT NULL DEFAULT FALSE, credit_limit NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY, sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL, model TEXT, color TEXT, size TEXT,
  cost NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  price_cash NUMERIC(12,2) NOT NULL CHECK (price_cash >= 0),
  price_credit NUMERIC(12,2) NOT NULL CHECK (price_credit >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0), min_stock INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS stock_movements (
  id SERIAL PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products, qty INTEGER NOT NULL,
  reason TEXT NOT NULL, ref TEXT, user_id INTEGER REFERENCES users, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT, contact TEXT
);
CREATE TABLE IF NOT EXISTS purchases (
  id SERIAL PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers,
  status TEXT NOT NULL DEFAULT 'pedida' CHECK (status IN ('pedida','recibida','cancelada')),
  expected_date DATE, total NUMERIC(12,2) NOT NULL, paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id SERIAL PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products, qty INTEGER NOT NULL CHECK (qty > 0), cost NUMERIC(12,2) NOT NULL
);
CREATE TABLE IF NOT EXISTS quotes (
  id SERIAL PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers, seller_id INTEGER NOT NULL REFERENCES users,
  total_cash NUMERIC(12,2) NOT NULL, total_credit NUMERIC(12,2) NOT NULL,
  items JSONB NOT NULL, valid_until DATE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers, seller_id INTEGER NOT NULL REFERENCES users,
  type TEXT NOT NULL CHECK (type IN ('contado','credito')),
  status TEXT NOT NULL DEFAULT 'activa' CHECK (status IN ('activa','liquidada','cancelada')),
  cash_price NUMERIC(12,2) NOT NULL, subtotal NUMERIC(12,2) NOT NULL, discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL, down_payment NUMERIC(12,2) NOT NULL DEFAULT 0,
  frequency TEXT, num_payments INTEGER, commission NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT, cancel_reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sale_items (
  id SERIAL PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales, product_id INTEGER NOT NULL REFERENCES products,
  qty INTEGER NOT NULL CHECK (qty > 0), unit_price NUMERIC(12,2) NOT NULL,
  delivered_qty INTEGER NOT NULL DEFAULT 0 CHECK (delivered_qty >= 0 AND delivered_qty <= qty)
);
CREATE TABLE IF NOT EXISTS installments (
  id SERIAL PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales, number INTEGER NOT NULL,
  due_date DATE NOT NULL, amount NUMERIC(12,2) NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales, amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('efectivo','tarjeta','transferencia')),
  concept TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users, voided BOOLEAN NOT NULL DEFAULT FALSE,
  void_reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS deliveries (
  id SERIAL PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales, scheduled_date DATE NOT NULL,
  driver_id INTEGER REFERENCES users, route TEXT, stop_order INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'programada' CHECK (status IN ('programada','en_ruta','entregada','fallida','cancelada')),
  received_by TEXT, signature TEXT, notes TEXT, delivered_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS delivery_items (
  delivery_id INTEGER NOT NULL REFERENCES deliveries ON DELETE CASCADE,
  sale_item_id INTEGER NOT NULL REFERENCES sale_items, qty INTEGER NOT NULL CHECK (qty > 0),
  PRIMARY KEY (delivery_id, sale_item_id)
);
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY, concept TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'efectivo', user_id INTEGER NOT NULL REFERENCES users,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cash_closings (
  id SERIAL PRIMARY KEY, day DATE UNIQUE NOT NULL, expected NUMERIC(12,2) NOT NULL, counted NUMERIC(12,2) NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS warranties (
  id SERIAL PRIMARY KEY, sale_item_id INTEGER NOT NULL REFERENCES sale_items, issue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta','en_proveedor','resuelta','rechazada')),
  resolution TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Aviso del repartidor: NO mueve saldo hasta que la oficina captura el pago.
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS paid_reported BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS reported_amount NUMERIC(12,2) CHECK (reported_amount > 0);
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS payment_id INTEGER REFERENCES payments;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS dismiss_reason TEXT;

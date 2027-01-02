export interface BusinessInfo {
  name: string;
  address: string;
  city: string;
  phone: string;
  whatsapp_prefix: string;
  public_catalog_url?: string;
}

export interface ProductItem {
  id: number;
  sku: string;
  name: string;
  model?: string | null;
  category?: string | null;
  material?: string | null;
  color_hex?: string | null;
  size?: string | null;
  width_cm?: number | null;
  height_cm?: number | null;
  depth_cm?: number | null;
  image_url?: string | null;
  price_cash: number;
  price_credit: number;
  available: number;
}

export interface CatalogResponse {
  business: BusinessInfo;
  products: ProductItem[];
}

export interface ProductDetailResponse {
  business: BusinessInfo;
  product: ProductItem;
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Furniture3DViewer } from '@components/three/Furniture3DViewer';
import { BrandLogo } from '@components/ui/BrandLogo';
import { Badge, Button, Card, CardContent, QrBadge } from '@components/ui';
import { inferShape3D, resolveDimensionsCm } from '@components/three/furnitureBuilder';
import { getApiBaseUrl } from '@lib/api';
import { mxn } from '@lib/utils/format';
import { buildWhatsAppUrl } from '@lib/utils/whatsapp';
import type { ProductRecord } from '@lib/types';
import { ArrowLeft, MessageCircle, Ruler, Search, Box, Sparkles } from 'lucide-react';

interface PublicCatalogResponse {
  business: {
    name: string;
    address: string;
    city: string;
    phone: string;
    whatsapp_prefix: string;
    public_catalog_url?: string;
  };
  products: ProductRecord[];
}

interface PublicProductResponse {
  business: PublicCatalogResponse['business'];
  product: ProductRecord;
}

function getApiBase(): string {
  return getApiBaseUrl();
}

export function PublicCatalogPage() {
  const { productId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [business, setBusiness] = useState<PublicCatalogResponse['business'] | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [activeProduct, setActiveProduct] = useState<ProductRecord | null>(null);
  const [query, setQuery] = useState('');
  const [paymentsCount, setPaymentsCount] = useState(12);
  const [frequency, setFrequency] = useState<'semanal' | 'quincenal' | 'mensual'>('quincenal');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const base = getApiBase();
    const url = productId ? `${base}/public/products/${productId}` : `${base}/public/catalog`;

    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error('Catálogo no disponible');
        return (await res.json()) as PublicCatalogResponse | PublicProductResponse;
      })
      .then((data: PublicCatalogResponse | PublicProductResponse) => {
        if (cancelled) return;
        setBusiness(data.business);
        if ('product' in data) {
          setActiveProduct(data.product);
        } else {
          setProducts(data.products ?? []);
          setActiveProduct(data.products?.[0] ?? null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error cargando catálogo');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        Boolean(p.category?.toLowerCase().includes(q))
    );
  }, [products, query]);

  const dims = activeProduct ? resolveDimensionsCm(activeProduct, inferShape3D(activeProduct)) : null;
  const installmentAmount = activeProduct && paymentsCount > 0 ? activeProduct.price_credit / paymentsCount : 0;
  const catalogOrigin = business?.public_catalog_url?.trim()
    ? business.public_catalog_url.trim().replace(/\/$/, '')
    : typeof window !== 'undefined' && window.location.protocol !== 'file:'
      ? window.location.origin
      : '';
  const shareUrl =
    activeProduct && catalogOrigin
      ? `${catalogOrigin}/catalogo/${activeProduct.id}`
      : activeProduct
        ? `NF-CAT-${activeProduct.id}`
        : '';

  const waHref = activeProduct && business
    ? buildWhatsAppUrl(
        business.phone,
        `Hola ${business.name}, me interesa el mueble *${activeProduct.name}* (${activeProduct.sku}) en ${mxn(activeProduct.price_cash)} contado / ${paymentsCount} abonos ${frequency}es de ${mxn(installmentAmount)}.\nFicha 3D: ${shareUrl}`,
        business.whatsapp_prefix || '52'
      )
    : null;

  return (
    <div className="min-h-screen bg-[#f8f5f0] dark:bg-[#191512] text-neutral-900 dark:text-neutral-100">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 dark:border-neutral-800 bg-white/90 dark:bg-[#191512]/90 backdrop-blur px-4 sm:px-8 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <p className="text-sm font-extrabold tracking-tight">{business?.name ?? 'Nova Furniture'}</p>
              <p className="text-xs text-neutral-500">
                {business ? `${business.address}, ${business.city} · Tel. ${business.phone}` : 'Catálogo interactivo 3D'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {productId && (
              <Button type="button" size="sm" variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/catalogo')}>
                Ver catálogo completo
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => navigate('/login')}>
              Acceso tienda
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-6">
        {loading ? (
          <Card padding="lg">
            <p className="text-center text-sm text-neutral-500 py-10">Cargando showroom público...</p>
          </Card>
        ) : error ? (
          <Card padding="lg">
            <p className="text-center text-sm text-error-DEFAULT py-10">{error}</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {!productId && (
              <div className="lg:col-span-4 space-y-3">
                <div className="relative">
                  <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar sala, recámara, comedor..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  />
                </div>
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {filtered.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveProduct(item)}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        activeProduct?.id === item.id
                          ? 'border-[#b4532a] bg-white dark:bg-neutral-900 ring-1 ring-[#b4532a]'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/60 hover:border-neutral-400'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <p className="text-sm font-bold">{item.name}</p>
                        <Badge variant={item.available > 0 ? 'success' : 'warning'} size="sm">
                          {item.available > 0 ? 'Disponible' : 'Sobre pedido'}
                        </Badge>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">{item.sku} · Contado {mxn(item.price_cash)}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={productId ? 'lg:col-span-12 space-y-6' : 'lg:col-span-8 space-y-6'}>
              {activeProduct ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div className="md:col-span-7">
                    <Furniture3DViewer product={activeProduct} heightClassName="h-[420px]" />
                  </div>
                  <Card className="md:col-span-5">
                    <CardContent className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#b4532a]">
                            <Box className="h-3.5 w-3.5" /> {activeProduct.sku}
                          </span>
                          <h1 className="text-xl font-extrabold mt-0.5">{activeProduct.name}</h1>
                          <p className="text-xs text-neutral-500 mt-1 inline-flex items-center gap-1">
                            <Ruler className="h-3.5 w-3.5" />
                            {dims ? `${dims.widthCm} × ${dims.heightCm} × ${dims.depthCm} cm` : activeProduct.size ?? 'Medidas estándar'}
                            {activeProduct.material ? ` · ${activeProduct.material}` : ''}
                          </p>
                        </div>
                        {shareUrl && <QrBadge value={shareUrl} size={58} label={activeProduct.sku} />}
                      </div>

                      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700">
                        <div>
                          <p className="text-[11px] text-neutral-500">Precio de contado</p>
                          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">{mxn(activeProduct.price_cash)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-neutral-500">Precio a crédito</p>
                          <p className="text-xl font-bold tabular-nums">{mxn(activeProduct.price_credit)}</p>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-2.5">
                        <p className="text-xs font-bold flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-[#b4532a]" /> Calcula tus abonos sin intereses
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            aria-label="Frecuencia"
                            value={frequency}
                            onChange={(e) => setFrequency(e.target.value as 'semanal' | 'quincenal' | 'mensual')}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            <option value="semanal">Semanal</option>
                            <option value="quincenal">Quincenal</option>
                            <option value="mensual">Mensual</option>
                          </select>
                          <select
                            aria-label="Pagos"
                            value={paymentsCount}
                            onChange={(e) => setPaymentsCount(Number(e.target.value))}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            {[6, 12, 18, 24, 36].map((n) => (
                              <option key={n} value={n}>{n} pagos</option>
                            ))}
                          </select>
                        </div>
                        <p className="text-sm font-bold text-[#b4532a] dark:text-amber-300 tabular-nums">
                          Desde {mxn(installmentAmount)} ({frequency})
                        </p>
                      </div>

                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3 px-4 transition-colors"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Pedir o apartar por WhatsApp
                        </a>
                      )}
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <Card padding="lg">
                  <p className="text-center text-sm text-neutral-500">No hay productos publicados por el momento.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

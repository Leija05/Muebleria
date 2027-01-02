import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Furniture3DViewer } from '@components/three/Furniture3DViewer';
import { BrandLogo } from '@components/ui/BrandLogo';
import { Badge, Button, Card, CardContent, QrBadge } from '@components/ui';
import { inferShape3D, resolveDimensionsCm } from '@components/three/furnitureBuilder';
import { getApiBaseUrl } from '@lib/api';
import { mxn } from '@lib/utils/format';
import { buildWhatsAppUrl } from '@lib/utils/whatsapp';
import type { ProductRecord } from '@lib/types';
import {
  ArrowLeft,
  BadgePercent,
  Box,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageCircle,
  Phone,
  Ruler,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';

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

const CATEGORY_TABS = [
  { id: 'all', label: 'Todo el catálogo' },
  { id: 'sala', label: 'Salas' },
  { id: 'recamara', label: 'Recámaras' },
  { id: 'comedor', label: 'Comedores' },
  { id: 'oficina', label: 'Oficina' },
  { id: 'almacenamiento', label: 'Almacenamiento' },
] as const;

export function PublicCatalogPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const catalogRef = useRef<HTMLElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [business, setBusiness] = useState<PublicCatalogResponse['business'] | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [activeProduct, setActiveProduct] = useState<ProductRecord | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [paymentsCount, setPaymentsCount] = useState(12);
  const [frequency, setFrequency] = useState<'semanal' | 'quincenal' | 'mensual'>('quincenal');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const base = getApiBaseUrl();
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
    return products.filter((p) => {
      const cat = (p.category ?? '').toLowerCase();
      const matchesCat =
        categoryFilter === 'all' ||
        cat.includes(categoryFilter) ||
        (categoryFilter === 'recamara' && cat.includes('recámara')) ||
        (categoryFilter === 'almacenamiento' && (cat.includes('almac') || cat.includes('ropero')));
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        Boolean(p.model?.toLowerCase().includes(q)) ||
        Boolean(p.category?.toLowerCase().includes(q))
      );
    });
  }, [products, query, categoryFilter]);

  const dims = activeProduct ? resolveDimensionsCm(activeProduct, inferShape3D(activeProduct)) : null;
  const installmentAmount = activeProduct && paymentsCount > 0 ? activeProduct.price_credit / paymentsCount : 0;

  const catalogOrigin = business?.public_catalog_url?.trim()
    ? business.public_catalog_url.trim().replace(/\/$/, '')
    : typeof window !== 'undefined' &&
        window.location.protocol !== 'file:' &&
        !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname)
      ? window.location.origin
      : '';
  const shareUrl =
    activeProduct && catalogOrigin
      ? `${catalogOrigin}/catalogo/${activeProduct.id}`
      : activeProduct
        ? `NF-SKU-${activeProduct.id}`
        : '';

  const storeName = business?.name ?? 'Nova Furniture';
  const storeAddress = business?.address ?? 'Av. Niños Héroes #2021';
  const storeCity = business?.city ?? 'Nuevo Laredo, Tamps.';
  const storePhone = business?.phone ?? '867-104-81-42';

  const waGeneralHref = buildWhatsAppUrl(
    storePhone,
    `Hola ${storeName}, me gustaría recibir información sobre muebles disponibles y opciones de crédito.`,
    business?.whatsapp_prefix ?? '52'
  );

  const waHref = activeProduct
    ? buildWhatsAppUrl(
        storePhone,
        `Hola ${storeName}, me interesa el mueble *${activeProduct.name}* (${activeProduct.sku}) en ${mxn(activeProduct.price_cash)} contado / ${paymentsCount} abonos ${frequency}es de ${mxn(installmentAmount)}.${catalogOrigin ? `\nFicha 3D: ${shareUrl}` : ''}`,
        business?.whatsapp_prefix ?? '52'
      )
    : waGeneralHref;

  const selectAndInspect = (item: ProductRecord) => {
    setActiveProduct(item);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#f8f5f0] dark:bg-[#191512] text-neutral-900 dark:text-neutral-100">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 dark:border-neutral-800 bg-[#fffdf9]/95 dark:bg-[#191512]/95 backdrop-blur px-4 sm:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/catalogo')}
            className="flex items-center gap-3 text-left"
          >
            <BrandLogo size="sm" />
            <div>
              <p className="text-sm font-extrabold tracking-tight">{storeName}</p>
              <p className="text-[11px] text-neutral-500">
                {storeAddress}, {storeCity} · Tel. {storePhone}
              </p>
            </div>
          </button>

          {!productId && (
            <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              <a href="#catalogo-3d" className="hover:text-[#b4532a] transition-colors">Catálogo 3D</a>
              <a href="#como-funciona" className="hover:text-[#b4532a] transition-colors">Crédito sin intereses</a>
              <a href="#sucursal" className="hover:text-[#b4532a] transition-colors">Sucursal</a>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {productId && (
              <Button type="button" size="sm" variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/catalogo')}>
                Ver tienda completa
              </Button>
            )}
            {waGeneralHref && (
              <a
                href={waGeneralHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => navigate('/login')}>
              Acceso equipo
            </Button>
          </div>
        </div>
      </header>

      {!productId && (
        <section className="border-b border-neutral-200/80 dark:border-neutral-800 bg-gradient-to-b from-[#fffdf9] to-[#f8f5f0] dark:from-[#211b17] dark:to-[#191512]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#b4532a]/10 text-[#b4532a] dark:text-amber-300 px-3 py-1 text-xs font-extrabold uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5" /> Showroom Digital 3D · {storeCity}
              </span>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.08]">
                Muebles para tu hogar,{' '}
                <span className="text-[#b4532a] dark:text-[#d4a662]">con crédito directo sin intereses.</span>
              </h1>
              <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-xl">
                Explora nuestro catálogo en 3D con medidas reales antes de comprar, calcula tus abonos semanales,
                quincenales o mensuales y aparta tu mueble favorito directamente por WhatsApp.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-xl bg-white dark:bg-[#241e1a] border border-neutral-200/80 dark:border-neutral-800 p-3">
                  <CreditCard className="h-4 w-4 text-[#b4532a] mb-1.5" />
                  <p className="text-xs font-extrabold">Crédito sin intereses</p>
                  <p className="text-[11px] text-neutral-500">Abonos accesibles y trámite rápido en sucursal.</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#241e1a] border border-neutral-200/80 dark:border-neutral-800 p-3">
                  <BadgePercent className="h-4 w-4 text-emerald-600 mb-1.5" />
                  <p className="text-xs font-extrabold">Ahorro al contado</p>
                  <p className="text-[11px] text-neutral-500">Pregunta por descuentos de hasta 20% al contado.</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#241e1a] border border-neutral-200/80 dark:border-neutral-800 p-3">
                  <Truck className="h-4 w-4 text-amber-600 mb-1.5" />
                  <p className="text-xs font-extrabold">Entrega programada</p>
                  <p className="text-[11px] text-neutral-500">Llevamos y armamos tu mueble a domicilio.</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                >
                  Explorar catálogo 3D
                </Button>
                {waGeneralHref && (
                  <a
                    href={waGeneralHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#241e1a] hover:border-[#b4532a] px-4 py-2.5 text-sm font-bold transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    Hablar con un asesor
                  </a>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              {activeProduct ? (
                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#241e1a] p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2 px-2 pb-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b4532a]">Pieza destacada en 3D</span>
                      <p className="text-sm font-extrabold">{activeProduct.name}</p>
                    </div>
                    <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {mxn(activeProduct.price_cash)}
                    </span>
                  </div>
                  <Furniture3DViewer product={activeProduct} heightClassName="h-[320px]" />
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-10 text-center text-sm text-neutral-500">
                  {loading ? 'Cargando showroom 3D...' : 'Catálogo listo para explorar.'}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <main ref={catalogRef} id="catalogo-3d" className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-10">
        {loading ? (
          <Card padding="lg">
            <p className="text-center text-sm text-neutral-500 py-10">Cargando showroom público...</p>
          </Card>
        ) : error ? (
          <Card padding="lg">
            <p className="text-center text-sm text-error-DEFAULT py-10">{error}</p>
          </Card>
        ) : (
          <>
            {/* Visor 3D interactivo + Calculadora de crédito del mueble seleccionado */}
            <div ref={inspectorRef} className="space-y-4">
              {!productId && (
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-black tracking-tight">Inspector 3D y Simulador de Crédito</h2>
                    <p className="text-xs text-neutral-500">
                      Rota el modelo 3D, verifica sus medidas reales y calcula tus abonos sin intereses.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#b4532a]">
                    {products.length} muebles en catálogo
                  </span>
                </div>
              )}

              {activeProduct ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div className="md:col-span-7">
                    <Furniture3DViewer product={activeProduct} heightClassName="h-[430px]" />
                  </div>
                  <Card className="md:col-span-5">
                    <CardContent className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#b4532a]">
                            <Box className="h-3.5 w-3.5" /> {activeProduct.sku}
                            {activeProduct.model ? ` · ${activeProduct.model}` : ''}
                          </span>
                          <h1 className="text-xl font-extrabold mt-0.5">{activeProduct.name}</h1>
                          <p className="text-xs text-neutral-500 mt-1 inline-flex items-center gap-1">
                            <Ruler className="h-3.5 w-3.5" />
                            {dims ? `${dims.widthCm} × ${dims.heightCm} × ${dims.depthCm} cm` : activeProduct.size ?? 'Medidas estándar'}
                            {activeProduct.material ? ` · ${activeProduct.material}` : ''}
                          </p>
                        </div>
                        {shareUrl && <QrBadge value={shareUrl} size={62} label={activeProduct.sku} />}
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

            {/* Cuadrícula completa del catálogo con filtros */}
            {!productId && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                          categoryFilter === tab.id
                            ? 'bg-[#b4532a] text-white'
                            : 'bg-white dark:bg-[#241e1a] border border-neutral-200 dark:border-neutral-800 hover:border-[#b4532a]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar sala, recámara, modelo..."
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    />
                  </div>
                </div>

                {filtered.length === 0 ? (
                  <Card padding="lg">
                    <p className="text-center text-sm text-neutral-500 py-6">
                      No encontramos muebles que coincidan con tu búsqueda.
                    </p>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map((item) => {
                      const itemDims = resolveDimensionsCm(item, inferShape3D(item));
                      const isSelected = activeProduct?.id === item.id;
                      const estBiweekly = item.price_credit > 0 ? item.price_credit / 12 : item.price_cash / 12;
                      return (
                        <div
                          key={item.id}
                          onClick={() => selectAndInspect(item)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectAndInspect(item);
                            }
                          }}
                          className={`rounded-2xl border p-4 bg-white dark:bg-[#241e1a] transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                            isSelected
                              ? 'border-[#b4532a] ring-2 ring-[#b4532a]/20 shadow-md'
                              : 'border-neutral-200 dark:border-neutral-800 hover:border-[#b4532a]/60 hover:shadow-sm'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b4532a]">
                                {item.category ?? 'Mueble'} · {item.sku}
                              </span>
                              <Badge variant={item.available > 0 ? 'success' : 'warning'} size="sm">
                                {item.available > 0 ? 'Disponible' : 'Sobre pedido'}
                              </Badge>
                            </div>
                            <h3 className="text-base font-extrabold leading-snug">{item.name}</h3>
                            <p className="text-xs text-neutral-500">
                              {itemDims.widthCm} × {itemDims.heightCm} × {itemDims.depthCm} cm
                              {item.material ? ` · ${item.material}` : ''}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-end justify-between gap-2">
                            <div>
                              <p className="text-[10px] uppercase font-bold text-neutral-400">Contado</p>
                              <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {mxn(item.price_cash)}
                              </p>
                              <p className="text-[11px] text-neutral-500 tabular-nums">
                                ó 12 quincenas de {mxn(estBiweekly)}
                              </p>
                            </div>
                            <Button type="button" size="sm" variant={isSelected ? 'primary' : 'outline'}>
                              Ver en 3D
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* Cómo funciona nuestro crédito y entrega */}
        {!productId && (
          <section id="como-funciona" className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#241e1a] p-6 sm:p-8 space-y-6">
            <div className="max-w-2xl">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">Compra fácil y segura</span>
              <h2 className="text-2xl font-black tracking-tight mt-1">¿Cómo estrena tu hogar con {storeName}?</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">1</span>
                <h3 className="font-extrabold text-sm">Elige tu mueble y revisa sus medidas en 3D</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Inspecciona el modelo en 360°, confirma ancho, alto y profundidad para que quede perfecto en tu espacio.
                </p>
              </div>
              <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">2</span>
                <h3 className="font-extrabold text-sm">Contado o Crédito directo sin intereses</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Paga de contado con precio especial o tramita crédito en sucursal con INE, comprobante de domicilio y abonos semanales, quincenales o mensuales.
                </p>
              </div>
              <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">3</span>
                <h3 className="font-extrabold text-sm">Entrega puntual a domicilio</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Coordinamos la entrega en tu colonia con revisión de piezas y garantía directa de mueblería.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Sucursal y contacto */}
        <section id="sucursal" className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-[#231d18] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#d4a662]">
              <ShieldCheck className="h-4 w-4" /> Visítanos o cotiza en línea
            </div>
            <h2 className="text-2xl font-black">{storeName}</h2>
            <p className="text-sm text-neutral-300 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#d4a662] shrink-0" /> {storeAddress}, {storeCity}
            </p>
            <p className="text-sm text-neutral-300 flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#d4a662] shrink-0" /> {storePhone} · Lunes a Sábado 9:00 a.m. – 7:00 p.m.
            </p>
            <p className="text-xs text-neutral-400 flex items-center gap-1.5 pt-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Garantía directa y atención personalizada
            </p>
          </div>
          {waGeneralHref && (
            <a
              href={waGeneralHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm px-5 py-3.5 transition-colors shrink-0"
            >
              <MessageCircle className="h-5 w-5" />
              Enviar mensaje por WhatsApp
            </a>
          )}
        </section>
      </main>
    </div>
  );
}

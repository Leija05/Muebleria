import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { buildWhatsAppLink, fetchPublicCatalog, fetchPublicProduct } from './api';
import { AboutBento } from './components/AboutBento';
import { BranchSection } from './components/BranchSection';
import { CatalogSection, CatalogSkeleton } from './components/CatalogSection';
import { CompareBar } from './components/CompareBar';
import { CreditGuide } from './components/CreditGuide';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { ProductInspector } from './components/ProductInspector';
import { SplashScreen } from './components/SplashScreen';
import type { BusinessInfo, ProductItem } from './types';

function formatDims(p: ProductItem): string {
  if (p.width_cm && p.height_cm && p.depth_cm) {
    return `${p.width_cm} × ${p.height_cm} × ${p.depth_cm} cm`;
  }
  return p.size || 'Medidas estándar';
}

function StorefrontPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const [dark, setDark] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [business, setBusiness] = useState<BusinessInfo | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selected, setSelected] = useState<ProductItem | null>(null);
  const [compareItems, setCompareItems] = useState<ProductItem[]>([]);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [frequency, setFrequency] = useState<'semanal' | 'quincenal' | 'mensual'>('quincenal');
  const [paymentsCount, setPaymentsCount] = useState(12);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const loadData = () => {
    let cancelled = false;
    const startedAt = Date.now();
    setLoading(true);
    setError('');

    const finishSplash = () => {
      const elapsed = Date.now() - startedAt;
      const wait = Math.max(0, 1100 - elapsed);
      window.setTimeout(() => {
        if (!cancelled) setSplashVisible(false);
      }, wait);
    };

    if (productId) {
      Promise.all([
        fetchPublicProduct(productId),
        fetchPublicCatalog().catch(() => null),
      ])
        .then(([detail, catalog]) => {
          if (cancelled) return;
          setBusiness(detail.business);
          setSelected(detail.product);
          if (catalog?.products) setProducts(catalog.products);
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el mueble.');
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
            finishSplash();
          }
        });
    } else {
      fetchPublicCatalog()
        .then((res) => {
          if (cancelled) return;
          setBusiness(res.business);
          setProducts(res.products ?? []);
          setSelected(res.products?.[0] ?? null);
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.');
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
            finishSplash();
          }
        });
    }
    return () => {
      cancelled = true;
    };
  };

  useEffect(() => {
    return loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    if (productId && selected) {
      document.title = `${selected.name} · Nova Furniture`;
    } else {
      document.title = 'Nova Furniture · Mueblería y Catálogo Oficial';
    }
  }, [productId, selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      const cat = (p.category ?? '').toLowerCase();
      const matchCat =
        category === 'all' ||
        cat.includes(category) ||
        (category === 'recamara' && cat.includes('recámara')) ||
        (category === 'almacenamiento' && (cat.includes('almac') || cat.includes('ropero')));
      if (!matchCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.model ?? '').toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price_cash - b.price_cash);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price_cash - a.price_cash);
    return list;
  }, [products, query, category, sortBy]);

  const relatedProducts = useMemo(() => {
    if (!productId || !selected || products.length === 0) return [];
    const cat = (selected.category ?? '').toLowerCase();
    const others = products.filter((p) => p.id !== selected.id);
    const sameCat = cat ? others.filter((p) => (p.category ?? '').toLowerCase() === cat) : [];
    return (sameCat.length >= 3 ? sameCat : others).slice(0, 3);
  }, [productId, selected, products]);

  const storeName = business?.name || 'Nova Furniture';
  const storeAddress = business?.address || 'Av. Niños Héroes #2021';
  const storeCity = business?.city || 'Nuevo Laredo, Tamps.';
  const storePhone = business?.phone || '867-104-81-42';
  const waPrefix = business?.whatsapp_prefix || '52';

  const waGeneral = buildWhatsAppLink(
    storePhone,
    `Hola ${storeName}, me gustaría recibir información sobre sus muebles disponibles y opciones de crédito.`,
    waPrefix
  );

  const handleSelectProduct = (item: ProductItem) => {
    setSelected(item);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleCompare = (item: ProductItem) => {
    setCompareItems((prev) => {
      if (prev.some((x) => x.id === item.id)) {
        return prev.filter((x) => x.id !== item.id);
      }
      if (prev.length >= 2) {
        return [prev[1]!, item];
      }
      return [...prev, item];
    });
  };

  return (
    <>
      <SplashScreen
        visible={splashVisible}
        statusText={loading ? 'Conectando catálogo en vivo...' : '¡Bienvenido a Nova Furniture!'}
        onDismiss={() => setSplashVisible(false)}
      />

      <div className="min-h-screen bg-[#f8f5f0] dark:bg-[#191512] text-[#231d18] dark:text-[#f6efe7] transition-colors pb-14">
        <Header
          storeName={storeName}
          storeCity={storeCity}
          storePhone={storePhone}
          isProductDetail={Boolean(productId)}
          dark={dark}
          waGeneral={waGeneral}
          onToggleDark={() => setDark((d) => !d)}
          onGoHome={() => navigate('/')}
        />

        {!productId && (
          <>
            <Hero
              storeName={storeName}
              storeCity={storeCity}
              productCount={products.length}
              featured={selected}
              loading={loading}
              waGeneral={waGeneral}
              formatDims={formatDims}
              onInspectFeatured={handleSelectProduct}
            />
            <AboutBento storeName={storeName} storeCity={storeCity} />
          </>
        )}

        <main id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">Catálogo en línea</span>
              <h2 className="font-display text-3xl font-bold tracking-tight">
                {productId ? 'Ficha del Mueble' : 'Lo que ofrecemos para tu hogar'}
              </h2>
            </div>
            {!productId && (
              <span className="rounded-full bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 px-3.5 py-1 text-xs font-bold text-stone-600 dark:text-stone-300">
                {filtered.length} de {products.length} muebles
              </span>
            )}
          </div>

          {loading ? (
            <CatalogSkeleton />
          ) : error ? (
            <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
              <p className="text-sm text-red-600 dark:text-red-400 font-semibold">{error}</p>
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#b4532a] text-white text-xs font-bold px-4 py-2"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reintentar
              </button>
            </div>
          ) : (
            <>
              {selected && (
                <div ref={inspectorRef}>
                  <ProductInspector
                    product={selected}
                    storeName={storeName}
                    storePhone={storePhone}
                    waPrefix={waPrefix}
                    frequency={frequency}
                    paymentsCount={paymentsCount}
                    isComparing={compareItems.some((x) => x.id === selected.id)}
                    onChangeFrequency={setFrequency}
                    onChangePayments={setPaymentsCount}
                    onToggleCompare={handleToggleCompare}
                    formatDims={formatDims}
                  />
                </div>
              )}

              {!productId ? (
                <CatalogSection
                  products={filtered}
                  selectedId={selected?.id ?? null}
                  compareIds={compareItems.map((x) => x.id)}
                  category={category}
                  query={query}
                  sortBy={sortBy}
                  onChangeCategory={setCategory}
                  onChangeQuery={setQuery}
                  onChangeSort={setSortBy}
                  onSelect={handleSelectProduct}
                  onToggleCompare={handleToggleCompare}
                  formatDims={formatDims}
                />
              ) : relatedProducts.length > 0 ? (
                <div className="space-y-4 pt-4">
                  <h3 className="font-display text-2xl font-bold">También te puede interesar</h3>
                  <CatalogSection
                    products={relatedProducts}
                    selectedId={selected?.id ?? null}
                    compareIds={compareItems.map((x) => x.id)}
                    category="all"
                    query=""
                    sortBy="featured"
                    onChangeCategory={() => undefined}
                    onChangeQuery={() => undefined}
                    onChangeSort={() => undefined}
                    onSelect={(item) => navigate(`/catalogo/${item.id}`)}
                    onToggleCompare={handleToggleCompare}
                    formatDims={formatDims}
                  />
                </div>
              ) : null}
            </>
          )}

          {!productId && <CreditGuide />}

          <BranchSection
            storeName={storeName}
            storeAddress={storeAddress}
            storeCity={storeCity}
            storePhone={storePhone}
            waGeneral={waGeneral}
          />
        </main>

        <footer className="border-t border-stone-200 dark:border-stone-800 py-6 px-4 sm:px-8 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} {storeName} · {storeAddress}, {storeCity}
        </footer>
      </div>

      <CompareBar
        items={compareItems}
        onRemove={(id) => setCompareItems((prev) => prev.filter((x) => x.id !== id))}
        onClear={() => setCompareItems([])}
        formatDims={formatDims}
      />
    </>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<StorefrontPage />} />
      <Route path="/catalogo" element={<StorefrontPage />} />
      <Route path="/catalogo/:productId" element={<StorefrontPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

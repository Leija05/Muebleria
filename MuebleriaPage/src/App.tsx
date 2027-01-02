import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgePercent,
  CheckCircle2,
  Compass,
  CreditCard,
  Eye,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Moon,
  RefreshCw,
  Ruler,
  Search,
  ShieldCheck,
  Sofa,
  Sparkles,
  Sun,
  Truck,
} from 'lucide-react';
import { buildWhatsAppLink, fetchPublicCatalog, fetchPublicProduct, formatMxn } from './api';
import { NovaLogo } from './components/NovaLogo';
import { SplashScreen } from './components/SplashScreen';
import type { BusinessInfo, ProductItem } from './types';

const CATEGORY_TABS = [
  { id: 'all', label: 'Todo el catálogo' },
  { id: 'sala', label: 'Salas' },
  { id: 'recamara', label: 'Recámaras' },
  { id: 'comedor', label: 'Comedores' },
  { id: 'oficina', label: 'Oficina' },
  { id: 'almacenamiento', label: 'Almacenamiento' },
] as const;

const PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Calidad garantizada',
    desc: 'Maderas tratadas, herrajes reforzados y tapices seleccionados para uso diario.',
  },
  {
    icon: HeartHandshake,
    title: 'Trato directo y claro',
    desc: 'Crédito propio sin intereses ordinarios ni letras pequeñas en cada abono.',
  },
  {
    icon: Truck,
    title: 'Entrega cuidadosa',
    desc: 'Coordinamos tu envío hasta tu domicilio con revisión completa de piezas.',
  },
];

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
      const wait = Math.max(0, 1150 - elapsed);
      window.setTimeout(() => {
        if (!cancelled) setSplashVisible(false);
      }, wait);
    };

    if (productId) {
      fetchPublicProduct(productId)
        .then((res) => {
          if (cancelled) return;
          setBusiness(res.business);
          setSelected(res.product);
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

  const installment = selected && paymentsCount > 0 ? selected.price_credit / paymentsCount : 0;
  const cashSavingsPct =
    selected && selected.price_credit > selected.price_cash
      ? Math.round(((selected.price_credit - selected.price_cash) / selected.price_credit) * 100)
      : 0;

  const waSelected = selected
    ? buildWhatsAppLink(
        storePhone,
        `Hola ${storeName}, me interesa el mueble *${selected.name}* (${selected.sku}) en ${formatMxn(selected.price_cash)} de contado o ${paymentsCount} pagos ${frequency}es de ${formatMxn(installment)}.`,
        waPrefix
      )
    : waGeneral;

  const formatDims = (p: ProductItem) => {
    if (p.width_cm && p.height_cm && p.depth_cm) {
      return `${p.width_cm} × ${p.height_cm} × ${p.depth_cm} cm`;
    }
    return p.size || 'Medidas estándar';
  };

  const handleSelectProduct = (item: ProductItem) => {
    setSelected(item);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <SplashScreen
        visible={splashVisible}
        statusText={loading ? 'Conectando catálogo en vivo...' : '¡Bienvenido a Nova Furniture!'}
      />

      <div className="min-h-screen bg-[#f8f5f0] dark:bg-[#191512] text-[#231d18] dark:text-[#f6efe7] transition-colors">
        {/* Cinta superior de beneficios */}
        <div className="bg-[#231d18] text-[#f6efe7] text-[11px] font-semibold py-2 px-4 text-center tracking-wide">
          Crédito directo sin intereses · Hasta <span className="text-[#d4a662] font-extrabold">20% de ahorro</span> al contado · Entregas en {storeCity}
        </div>

        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-stone-800 bg-[#fffdf9]/90 dark:bg-[#191512]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => navigate('/')} className="flex items-center gap-3 text-left group">
              <NovaLogo className="h-10 w-auto text-[#231d18] dark:text-[#f6efe7] transition-transform group-hover:scale-105" />
              <div>
                <p className="text-sm font-extrabold tracking-tight">{storeName}</p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {storeCity} · Tel. {storePhone}
                </p>
              </div>
            </button>

            {!productId && (
              <nav className="hidden md:flex items-center gap-7 text-xs font-bold text-stone-600 dark:text-stone-300">
                <a href="#nosotros" className="hover:text-[#b4532a] transition-colors">Nosotros</a>
                <a href="#mision-vision" className="hover:text-[#b4532a] transition-colors">Misión y Visión</a>
                <a href="#catalogo" className="hover:text-[#b4532a] transition-colors">Catálogo</a>
                <a href="#credito" className="hover:text-[#b4532a] transition-colors">Crédito</a>
                <a href="#sucursal" className="hover:text-[#b4532a] transition-colors">Sucursal</a>
              </nav>
            )}

            <div className="flex items-center gap-2">
              {productId && (
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-bold hover:border-[#b4532a] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Ver tienda completa
                </button>
              )}
              <button
                type="button"
                aria-label="Cambiar tema"
                onClick={() => setDark((d) => !d)}
                className="rounded-xl border border-stone-300 dark:border-stone-700 p-2 hover:border-[#b4532a] transition-colors"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {waGeneral && (
                <a
                  href={waGeneral}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 shadow-sm transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </a>
              )}
            </div>
          </div>
        </header>

        {/* Hero Editorial Asimétrico */}
        {!productId && (
          <section className="relative overflow-hidden border-b border-stone-200/80 dark:border-stone-800 bg-gradient-to-b from-[#fffdf9] via-[#faf6f0] to-[#f8f5f0] dark:from-[#221c17] dark:via-[#1c1713] dark:to-[#191512]">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-6 nova-fade-up">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b4532a]/25 bg-[#b4532a]/10 text-[#b4532a] dark:text-[#d4a662] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider">
                  <Sparkles className="h-3.5 w-3.5" /> Mueblería de confianza en {storeCity}
                </span>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.06]">
                  Diseño cálido y durable para tu hogar,{' '}
                  <span className="text-[#b4532a] dark:text-[#d4a662]">con crédito sin intereses.</span>
                </h1>

                <p className="text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed max-w-2xl">
                  En <strong>{storeName}</strong> seleccionamos salas, recámaras, comedores y mobiliario de alta
                  resistencia. Compra de contado con descuento preferencial o estrena hoy con abonos claros a tu medida.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="#catalogo"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#b4532a] hover:bg-[#933e23] text-white font-bold text-sm px-6 py-3.5 shadow-sm transition-all hover:-translate-y-0.5"
                  >
                    Explorar catálogo en vivo <ArrowUpRight className="h-4 w-4" />
                  </a>
                  {waGeneral && (
                    <a
                      href={waGeneral}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#241e1a] hover:border-[#b4532a] px-5 py-3.5 text-sm font-bold transition-colors"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-600" /> Hablar con un asesor
                    </a>
                  )}
                </div>

                {/* Strip de métricas/garantías */}
                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-stone-200/80 dark:border-stone-800 max-w-xl">
                  <div>
                    <p className="text-xl sm:text-2xl font-black text-[#b4532a] dark:text-[#d4a662]">0%</p>
                    <p className="text-[11px] font-semibold text-stone-500">Interés ordinario</p>
                  </div>
                  <div>
                    <p className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400">20%</p>
                    <p className="text-[11px] font-semibold text-stone-500">Ahorro al contado</p>
                  </div>
                  <div>
                    <p className="text-xl sm:text-2xl font-black">{products.length || '—'}</p>
                    <p className="text-[11px] font-semibold text-stone-500">Modelos en línea</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 nova-fade-up">
                <div className="rounded-3xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#241e1a] p-5 shadow-xl shadow-stone-900/5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#b4532a]">
                      <Sparkles className="h-3.5 w-3.5" /> Pieza destacada
                    </span>
                    <span className="rounded-full bg-[#f8f5f0] dark:bg-[#191512] px-2.5 py-0.5 text-[11px] font-bold text-stone-600 dark:text-stone-300">
                      {selected?.sku || 'Nova Furniture'}
                    </span>
                  </div>

                  {selected ? (
                    <>
                      <div className="relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-700">
                        {selected.image_url ? (
                          <img src={selected.image_url} alt={selected.name} className="w-full h-64 object-cover" />
                        ) : (
                          <div className="w-full h-64 bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] flex flex-col items-center justify-center gap-2">
                            <Sofa className="h-14 w-14 text-[#b4532a]" />
                            <span className="text-xs font-bold text-stone-500">{selected.category || 'Colección Nova'}</span>
                          </div>
                        )}
                        <div className="absolute bottom-3 left-3 rounded-xl bg-white/95 dark:bg-[#191512]/95 backdrop-blur px-3 py-1.5 shadow-sm">
                          <p className="text-[10px] font-bold uppercase text-stone-400">Contado</p>
                          <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight">
                            {formatMxn(selected.price_cash)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-base font-extrabold truncate">{selected.name}</h2>
                          <p className="text-xs text-stone-500 truncate">{formatDims(selected)}</p>
                        </div>
                        <a
                          href="#catalogo"
                          className="shrink-0 rounded-xl bg-[#231d18] dark:bg-[#f6efe7] text-white dark:text-[#231d18] text-xs font-bold px-4 py-2.5 hover:opacity-90 transition-opacity"
                        >
                          Calcular abonos
                        </a>
                      </div>
                    </>
                  ) : (
                    <div className="py-20 text-center text-sm text-stone-500">
                      {loading ? 'Cargando pieza destacada...' : 'Explora nuestro catálogo abajo.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Bento Editorial: Nosotros, Misión, Visión y Valores */}
        {!productId && (
          <section id="nosotros" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 rounded-3xl bg-[#231d18] text-[#f6efe7] p-7 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#d4a662]">
                    Nuestra esencia
                  </span>
                  <h2 className="font-display text-3xl font-bold leading-tight">
                    Más que muebles, creamos hogares cómodos en {storeCity}.
                  </h2>
                  <p className="text-sm text-stone-300 leading-relaxed">
                    En <strong>{storeName}</strong> acompañamos a cada familia desde que elige su sala o recámara hasta
                    que queda instalada en su casa, con asesoría honesta y crédito directo accesible.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
                    Crédito propio
                  </span>
                  <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
                    Precios en MXN
                  </span>
                  <span className="rounded-full border border-stone-700 px-3 py-1 text-[11px] font-semibold text-stone-300">
                    Atención personalizada
                  </span>
                </div>
              </div>

              <div id="mision-vision" className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-7 space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#b4532a]/10 text-[#b4532a]">
                    <Compass className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-extrabold">Nuestra Misión</h3>
                  <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    Ofrecer muebles funcionales, duraderos y con gran diseño a precios justos, brindando crédito directo
                    sin intereses y un servicio cercano desde la tienda hasta la entrega en tu hogar.
                  </p>
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-7 space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#d4a662]/15 text-[#b4532a] dark:text-[#d4a662]">
                    <Eye className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-extrabold">Nuestra Visión</h3>
                  <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    Consolidarnos como la mueblería más confiable de Nuevo Laredo y la región, destacando por la calidad
                    de nuestro catálogo, transparencia financiera y puntualidad en cada entrega.
                  </p>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {PILLARS.map((pillar) => {
                    const Icon = pillar.icon;
                    return (
                      <div
                        key={pillar.title}
                        className="rounded-2xl bg-white/90 dark:bg-[#241e1a]/90 border border-stone-200/80 dark:border-stone-800 p-4 space-y-1.5"
                      >
                        <div className="flex items-center gap-2 font-extrabold text-xs">
                          <Icon className="h-4 w-4 text-[#b4532a] shrink-0" /> {pillar.title}
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">{pillar.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Catálogo completo y Ficha de Producto + Simulador */}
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
            <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-12 text-center text-sm text-stone-500">
              Cargando catálogo de {storeName}...
            </div>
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
                <div
                  ref={inspectorRef}
                  className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-5 sm:p-7 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
                >
                  <div className="lg:col-span-6">
                    {selected.image_url ? (
                      <img
                        src={selected.image_url}
                        alt={selected.name}
                        className="w-full h-72 sm:h-[410px] object-cover rounded-2xl border border-stone-200 dark:border-stone-700"
                      />
                    ) : (
                      <div className="w-full h-72 sm:h-[410px] rounded-2xl bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] border border-stone-200 dark:border-stone-800 flex flex-col items-center justify-center gap-3 p-6 text-center">
                        <div
                          className="h-14 w-14 rounded-2xl border-2 border-white dark:border-stone-700 shadow-md"
                          style={{ backgroundColor: selected.color_hex || '#b4532a' }}
                        />
                        <Sofa className="h-14 w-14 text-[#b4532a]" />
                        <p className="text-base font-extrabold">{selected.name}</p>
                        <p className="text-xs text-stone-500 max-w-xs">
                          Pregunta por colores y telas disponibles en sucursal o directamente por WhatsApp.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">
                        {selected.category || 'Mueble'} · {selected.sku}
                        {selected.model ? ` · ${selected.model}` : ''}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          selected.available > 0
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {selected.available > 0 ? 'Disponible entrega inmediata' : 'Disponible sobre pedido'}
                      </span>
                    </div>

                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{selected.name}</h3>

                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-600 dark:text-stone-300">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#f8f5f0] dark:bg-[#191512] px-3 py-1.5 font-semibold">
                        <Ruler className="h-3.5 w-3.5 text-[#b4532a]" /> {formatDims(selected)}
                      </span>
                      {selected.material && (
                        <span className="rounded-lg bg-[#f8f5f0] dark:bg-[#191512] px-3 py-1.5 font-semibold capitalize">
                          Material: {selected.material}
                        </span>
                      )}
                      {cashSavingsPct > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 font-bold">
                          <BadgePercent className="h-3.5 w-3.5" /> Ahorras {cashSavingsPct}% al contado
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-4 border border-stone-200/80 dark:border-stone-800">
                      <div>
                        <p className="text-[11px] font-bold uppercase text-stone-500">Precio de contado</p>
                        <p className="text-3xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                          {formatMxn(selected.price_cash)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase text-stone-500">Precio a crédito</p>
                        <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                          {formatMxn(selected.price_credit)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
                      <p className="text-xs font-extrabold flex items-center gap-1.5">
                        <CreditCard className="h-4 w-4 text-[#b4532a]" /> Simula tus abonos sin intereses
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          aria-label="Frecuencia de pago"
                          value={frequency}
                          onChange={(e) => setFrequency(e.target.value as 'semanal' | 'quincenal' | 'mensual')}
                          className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#191512] px-3 py-2 text-xs font-semibold"
                        >
                          <option value="semanal">Pagos semanales</option>
                          <option value="quincenal">Pagos quincenales</option>
                          <option value="mensual">Pagos mensuales</option>
                        </select>
                        <select
                          aria-label="Cantidad de pagos"
                          value={paymentsCount}
                          onChange={(e) => setPaymentsCount(Number(e.target.value))}
                          className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#191512] px-3 py-2 text-xs font-semibold"
                        >
                          {[6, 12, 18, 24, 36].map((n) => (
                            <option key={n} value={n}>{n} abonos</option>
                          ))}
                        </select>
                      </div>
                      <p className="text-base font-black text-[#b4532a] dark:text-[#d4a662] tabular-nums">
                        Desde {formatMxn(installment)} ({frequency}) · 0% interés ordinario
                      </p>
                    </div>

                    {waSelected && (
                      <a
                        href={waSelected}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm py-3.5 px-5 shadow-sm transition-colors"
                      >
                        <MessageCircle className="h-4 w-4" /> Solicitar o apartar por WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              )}

              {!productId && (
                <div className="space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCategory(tab.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                            category === tab.id
                              ? 'bg-[#b4532a] text-white'
                              : 'bg-[#f8f5f0] dark:bg-[#191512] hover:text-[#b4532a]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="relative flex-1 sm:w-64">
                        <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Buscar mueble, modelo o SKU..."
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-[#f8f5f0] dark:bg-[#191512]"
                        />
                      </div>
                      <select
                        aria-label="Ordenar catálogo"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
                        className="rounded-xl border border-stone-300 dark:border-stone-700 bg-[#f8f5f0] dark:bg-[#191512] px-3 py-2 text-xs font-semibold"
                      >
                        <option value="featured">Destacados</option>
                        <option value="price_asc">Menor precio</option>
                        <option value="price_desc">Mayor precio</option>
                      </select>
                    </div>
                  </div>

                  {filtered.length === 0 ? (
                    <div className="rounded-2xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-10 text-center text-sm text-stone-500">
                      No encontramos muebles con ese filtro.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filtered.map((item) => {
                        const isCurrent = selected?.id === item.id;
                        const est = (item.price_credit || item.price_cash) / 12;
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleSelectProduct(item)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSelectProduct(item);
                              }
                            }}
                            className={`group rounded-3xl border bg-white dark:bg-[#241e1a] overflow-hidden transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                              isCurrent
                                ? 'border-[#b4532a] ring-2 ring-[#b4532a]/20 shadow-md'
                                : 'border-stone-200 dark:border-stone-800 hover:border-[#b4532a]/60 hover:shadow-lg'
                            }`}
                          >
                            <div>
                              {item.image_url ? (
                                <img
                                  src={item.image_url}
                                  alt={item.name}
                                  className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              ) : (
                                <div className="w-full h-40 bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] flex items-center justify-center">
                                  <Sofa className="h-10 w-10 text-[#b4532a]/85" />
                                </div>
                              )}
                              <div className="p-4 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b4532a]">
                                    {item.category || 'Mueble'} · {item.sku}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      item.available > 0
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    }`}
                                  >
                                    {item.available > 0 ? 'Disponible' : 'Sobre pedido'}
                                  </span>
                                </div>
                                <h3 className="text-base font-extrabold leading-snug">{item.name}</h3>
                                <p className="text-xs text-stone-500">
                                  {formatDims(item)}
                                  {item.material ? ` · ${item.material}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="px-4 pb-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-end justify-between gap-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase text-stone-400">Contado</p>
                                <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  {formatMxn(item.price_cash)}
                                </p>
                                <p className="text-[11px] text-stone-500 tabular-nums">
                                  ó 12 quincenas de {formatMxn(est)}
                                </p>
                              </div>
                              <span className="rounded-xl bg-[#f8f5f0] dark:bg-[#191512] group-hover:bg-[#b4532a] group-hover:text-white px-3 py-1.5 text-xs font-bold text-[#b4532a] transition-colors">
                                Ver ficha
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Cómo funciona el crédito */}
          {!productId && (
            <section id="credito" className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 sm:p-8 space-y-6">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">Crédito directo</span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">¿Cómo tramitar tu crédito en 3 pasos?</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">1</span>
                  <h3 className="font-extrabold text-sm">Elige tu mueble</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    Revisa medidas, material y calcula si prefieres pagos semanales, quincenales o mensuales.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">2</span>
                  <h3 className="font-extrabold text-sm">Requisitos sencillos</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    Presenta INE vigente, comprobante de domicilio reciente (máximo 3 meses) y comprobante de ingresos en sucursal.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] p-5 space-y-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#b4532a] text-white text-xs font-black">3</span>
                  <h3 className="font-extrabold text-sm">Recibe en casa</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    Programamos la ruta de entrega hasta tu domicilio con revisión y garantía directa de mueblería.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Sucursal y contacto */}
          <section id="sucursal" className="rounded-3xl bg-[#231d18] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#d4a662]">
                <ShieldCheck className="h-4 w-4" /> Sucursal Oficial
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">{storeName}</h2>
              <p className="text-sm text-stone-300 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#d4a662] shrink-0" /> {storeAddress}, {storeCity}
              </p>
              <p className="text-sm text-stone-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" /> {storePhone} · Lunes a Sábado 9:00 a.m. – 7:00 p.m.
              </p>
            </div>

            {waGeneral && (
              <a
                href={waGeneral}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm px-6 py-3.5 transition-colors shrink-0"
              >
                <MessageCircle className="h-5 w-5" /> Enviar mensaje por WhatsApp
              </a>
            )}
          </section>
        </main>

        <footer className="border-t border-stone-200 dark:border-stone-800 py-6 px-4 sm:px-8 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} {storeName} · {storeAddress}, {storeCity}
        </footer>
      </div>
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

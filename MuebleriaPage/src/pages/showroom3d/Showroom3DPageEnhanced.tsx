import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@components/layout';
import {
  Card,
  CardContent,
  CardHeader,
  Button,
  Badge,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  EmptyState,
  KpiCard,
  toastHelpers,
} from '@components/ui';
import { Furniture3DViewerEnhanced } from '@components/three/Furniture3DViewerEnhanced';
import { Warehouse3DScene } from '@components/three/Warehouse3DScene';
import { RoomPlanner3D, type PlacedRoomItem } from '@components/three/RoomPlanner3D';
import { inferShape3D, resolveDimensionsCm } from '@components/three/furnitureBuilder';
import { checkRoomItemIssues } from '@components/three/software3DRenderer';
import { useProducts, useSeedDemo, useSettings, useUpdateProduct } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { mxn } from '@lib/utils/format';
import { formatProductWhatsApp } from '@lib/utils/whatsapp';
import type { ProductRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import {
  Box,
  Warehouse,
  LayoutGrid,
  ShoppingCart,
  Share2,
  Upload,
  Plus,
  RotateCw,
  Trash2,
  Sparkles,
  Ruler,
  MapPin,
  Copy,
  AlertTriangle,
  CheckCircle2,
  Package,
  CreditCard,
  Layers,
  Layers2,
  Settings as SettingsIcon,
  Sun,
  Moon,
  Cloud,
  Eye,
  Zap,
} from 'lucide-react';
import { cn } from '@lib/utils/cn';

const SettingsIconComponent = () => <SettingsIcon className="h-4 w-4" />;
const SparklesIconComponent = () => <Sparkles className="h-4 w-4" />;
const ZapIconComponent = () => <Zap className="h-3 w-3" />;
const CubeIconComponent = () => <Box className="h-3 w-3" />;
const EyeIconComponent = () => <Eye className="h-3 w-3" />;
const EyeIconComponentSmall = () => <Eye className="h-3.5 w-3.5" />;
const BoxIconComponent = () => <Box className="h-12 w-12" />;
const BoxIconComponentSmall = () => <Box className="h-5 w-5" />;
const BoxIconComponentTiny = () => <Box className="h-3.5 w-3.5" />;
const WarehouseIconComponent = () => <Warehouse className="h-4 w-4" />;
const WarehouseIconComponentSmall = () => <Warehouse className="h-6 w-6" />;
const LayoutGridIconComponent = () => <LayoutGrid className="h-4 w-4" />;
const Layers2IconComponent = () => <Layers2 className="h-4 w-4" />;
const MapPinIconComponent = () => <MapPin className="h-3 w-3" />;
const CopyIconComponent = () => <Copy className="h-3.5 w-3.5" />;
const RotateCwIconComponent = () => <RotateCw className="h-3.5 w-3.5" />;
const Trash2IconComponent = () => <Trash2 className="h-3.5 w-3.5" />;
const PlusIconComponent = () => <Plus className="h-3.5 w-3.5" />;
const Share2IconComponent = () => <Share2 className="h-4 w-4" />;
const UploadIconComponent = (props: React.SVGProps<SVGSVGElement>) => <Upload className="h-3.5 w-3.5" {...props} />;
const CreditCardIconComponent = (props: React.SVGProps<SVGSVGElement>) => <CreditCard className="h-3.5 w-3.5" {...props} />;
const AlertTriangleIconComponent = () => <AlertTriangle className="h-3.5 w-3.5" />;
const CheckCircle2IconComponent = () => <CheckCircle2 className="h-3.5 w-3.5" />;
const RulerIconComponent = (props: React.SVGProps<SVGSVGElement>) => <Ruler className="h-4 w-4" {...props} />;
const ShoppingCartIconComponent = () => <ShoppingCart className="h-4 w-4" />;
const ShoppingCartIconComponentSmall = () => <ShoppingCart className="h-3.5 w-3.5" />;

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        reject(new Error('Formato de imagen no válido'));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const CATEGORIES = [
  { key: '', label: 'Todos' },
  { key: 'sala', label: 'Sala' },
  { key: 'comedor', label: 'Comedor' },
  { key: 'recamara', label: 'Recámara' },
  { key: 'oficina', label: 'Oficina' },
  { key: 'almacenamiento', label: 'Estantería' },
];

const FINISH_SWATCHES = [
  { hex: '#b4532a', name: 'Terracota' },
  { hex: '#c8b8a2', name: 'Lino Beige' },
  { hex: '#6d4c3d', name: 'Nogal' },
  { hex: '#a66b3c', name: 'Roble' },
  { hex: '#475569', name: 'Pizarra' },
  { hex: '#2e2a27', name: 'Ébano' },
  { hex: '#d4a36a', name: 'Latón' },
  { hex: '#e8e0d4', name: 'Hueso' },
];

const ROOM_PRESETS = [
  { label: 'Sala (4.5×3.8m)', w: 4.5, d: 3.8 },
  { label: 'Comedor (4.0×3.5m)', w: 4.0, d: 3.5 },
  { label: 'Recámara (4.2×4.0m)', w: 4.2, d: 4.0 },
  { label: 'Estudio (3.4×3.0m)', w: 3.4, d: 3.0 },
  { label: 'Oficina (5.0×4.0m)', w: 5.0, d: 4.0 },
  { label: 'Loft (6.0×5.0m)', w: 6.0, d: 5.0 },
];

const FINISH_OPTIONS = [
  { key: 'roble', label: 'Roble', swatch: '#dfc7a7' },
  { key: 'nogal', label: 'Nogal', swatch: '#9c7352' },
  { key: 'marmol', label: 'Mármol', swatch: '#edeae4' },
  { key: 'concreto', label: 'Concreto', swatch: '#c8c5bf' },
  { key: 'laminado', label: 'Laminado', swatch: '#e8e0d4' },
  { key: 'alfombra', label: 'Alfombra', swatch: '#b8a898' },
];

const LIGHTING_PRESETS = [
  { key: 'studio', label: 'Estudio', icon: Sun, tone: 'primary' },
  { key: 'sunset', label: 'Atardecer', icon: Sun, tone: 'warning' },
  { key: 'overcast', label: 'Nublado', icon: Cloud, tone: 'neutral' },
  { key: 'night', label: 'Noche', icon: Moon, tone: 'info' },
];

export function Showroom3DPageEnhanced() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = ((user?.role as Role) ?? 'vendedor') === 'admin';

  const { data: products = [], isLoading } = useProducts();
  const { data: settings } = useSettings();
  const updateProduct = useUpdateProduct();
  const seedDemo = useSeedDemo();

  const [tab, setTab] = useState<'visor' | 'almacen' | 'simulador' | 'gallery'>('visor');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [localPhotoOverride, setLocalPhotoOverride] = useState<Record<number, string>>({});
  const [localColorOverride, setLocalColorOverride] = useState<Record<number, string>>({});
  const [quoteQuincenas, setQuoteQuincenas] = useState(12);
  const [showAdvancedControls, setShowAdvancedControls] = useState(false);
  const [engineMode, setEngineMode] = useState<'webgl' | 'hd'>('webgl');
  const [detailLevel, setDetailLevel] = useState<'low' | 'medium' | 'high' | 'ultra'>('high');
  const [lightingPreset, setLightingPreset] = useState<'studio' | 'sunset' | 'overcast' | 'night'>('studio');
  const [galleryView, setGalleryView] = useState<'grid' | 'list'>('grid');

  // Room planner state
  const [roomWidth, setRoomWidth] = useState(4.5);
  const [roomDepth, setRoomDepth] = useState(3.8);
  const [finishKey, setFinishKey] = useState('roble');
  const [roomItems, setRoomItems] = useState<PlacedRoomItem[]>([]);
  const [selectedRoomUid, setSelectedRoomUid] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && (p.category ?? '').toLowerCase() !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        Boolean(p.category?.toLowerCase().includes(q)) ||
        Boolean(p.zone?.toLowerCase().includes(q))
      );
    });
  }, [products, search, categoryFilter]);

  const activeProduct: ProductRecord | null = useMemo(() => {
    if (!products.length) return null;
    const found = products.find((p) => p.id === selectedId) ?? filteredProducts[0] ?? products[0]!;
    return {
      ...found,
      image_url: localPhotoOverride[found.id] ?? found.image_url,
      color_hex: localColorOverride[found.id] ?? found.color_hex,
    };
  }, [products, filteredProducts, selectedId, localPhotoOverride, localColorOverride]);

  const activeShape = activeProduct ? inferShape3D(activeProduct) : 'sofa';
  const activeDims = activeProduct ? resolveDimensionsCm(activeProduct, activeShape) : { widthCm: 200, heightCm: 85, depthCm: 90 };

  const warehouseStats = useMemo(() => {
    return {
      totalSkus: products.length,
      totalStock: products.reduce((s, p) => s + p.stock, 0),
      totalReserved: products.reduce((s, p) => s + p.reserved, 0),
      lowCount: products.filter((p) => p.stock < p.min_stock).length,
    };
  }, [products]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeProduct) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setLocalPhotoOverride((prev) => ({ ...prev, [activeProduct.id]: dataUrl }));
      if (isAdmin) {
        await updateProduct.mutateAsync({
          id: activeProduct.id,
          sku: activeProduct.sku,
          name: activeProduct.name,
          price_cash: activeProduct.price_cash,
          price_credit: activeProduct.price_credit,
          image_url: dataUrl,
        });
        toastHelpers.success('Foto guardada en el producto y aplicada al estudio 3D');
      } else {
        toastHelpers.info('Foto aplicada en vista previa 3D');
      }
    } catch {
      toastHelpers.error('No se pudo procesar la imagen');
    }
  };

  const handleColorPreview = async (hex: string) => {
    if (!activeProduct) return;
    setLocalColorOverride((prev) => ({ ...prev, [activeProduct.id]: hex }));
    if (isAdmin) {
      try {
        await updateProduct.mutateAsync({
          id: activeProduct.id,
          sku: activeProduct.sku,
          name: activeProduct.name,
          price_cash: activeProduct.price_cash,
          price_credit: activeProduct.price_credit,
          color_hex: hex,
        });
      } catch {
        // Keep local preview even if update fails
      }
    }
  };

  const handleSeedDemo = async () => {
    try {
      const res = await seedDemo.mutateAsync();
      toastHelpers.success(`Catálogo listo: ${res.products_created} muebles 3D y ${res.customers_created} clientes agregados`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo cargar el catálogo demo');
    }
  };

  const addProductToRoom = (product: ProductRecord) => {
    const uid = `${product.id}-${Date.now()}`;
    const offset = (roomItems.length % 4) * 0.55 - 0.7;
    setRoomItems((prev) => [...prev, { uid, product, x: Number(offset.toFixed(1)), z: Number((offset * 0.5).toFixed(1)), rotationDeg: 0 }]);
    setSelectedRoomUid(uid);
  };

  const selectedRoomItem = roomItems.find((r) => r.uid === selectedRoomUid) ?? null;

  const moveRoomItem = (dx: number, dz: number, drot = 0) => {
    if (!selectedRoomUid) return;
    setRoomItems((prev) =>
      prev.map((item) =>
        item.uid === selectedRoomUid
          ? {
              ...item,
              x: Math.max(-roomWidth / 2 + 0.25, Math.min(roomWidth / 2 - 0.25, Number((item.x + dx).toFixed(2)))),
              z: Math.max(-roomDepth / 2 + 0.25, Math.min(roomDepth / 2 - 0.25, Number((item.z + dz).toFixed(2)))),
              rotationDeg: (item.rotationDeg + drot) % 360,
            }
          : item
      )
    );
  };

  const handleDragMove = (uid: string, x: number, z: number) => {
    setRoomItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, x, z } : item)));
  };

  const roomStats = useMemo(() => {
    const roomArea = roomWidth * roomDepth;
    let occupiedArea = 0;
    let hasWarning = false;
    roomItems.forEach((entry) => {
      const dims = resolveDimensionsCm(entry.product, inferShape3D(entry.product));
      occupiedArea += (dims.widthCm / 100) * (dims.depthCm / 100);
      const issues = checkRoomItemIssues(entry, roomItems, roomWidth, roomDepth);
      if (issues.collides || issues.outOfBounds) hasWarning = true;
    });
    const occupancyPct = roomArea > 0 ? Math.min(100, Math.round((occupiedArea / roomArea) * 100)) : 0;
    return {
      occupancyPct,
      hasWarning,
      totalCash: roomItems.reduce((s, r) => s + r.product.price_cash, 0),
      totalCredit: roomItems.reduce((s, r) => s + r.product.price_credit, 0),
    };
  }, [roomItems, roomWidth, roomDepth]);

  const handleSellRoom = () => {
    if (roomItems.length === 0) return;
    const grouped = new Map<number, { product: ProductRecord; qty: number }>();
    roomItems.forEach(({ product }) => {
      const cur = grouped.get(product.id);
      if (cur) cur.qty += 1;
      else grouped.set(product.id, { product, qty: 1 });
    });
    navigate('/nueva-venta', { state: { prefillItems: [...grouped.values()] } });
  };

  const handleShareWhatsApp = () => {
    if (!activeProduct) return;
    const msg = formatProductWhatsApp(activeProduct, settings?.name ?? 'Mueblería');
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Showroom 3D Pro"
        description="Visor PBR fotorrealista, almacén interactivo, simulador de espacios y galería de catálogo"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => navigate('/productos')}>
              Catálogo en tabla
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAdvancedControls(!showAdvancedControls)} leftIcon={<SettingsIconComponent />}>
              Controles avanzados
            </Button>
            {isAdmin && (
              <Button type="button" variant="outline" size="sm" leftIcon={<Sparkles className="h-4 w-4" />} onClick={() => void handleSeedDemo()} loading={seedDemo.isPending}>
                Cargar catálogo demo 3D
              </Button>
            )}
          </div>
        }
      />

      {showAdvancedControls && (
        <Card className="border-primary-200 dark:border-primary-800 bg-primary-50/30 dark:bg-primary-900/10">
          <CardContent className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-primary-700 dark:text-primary-300">Motor:</span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="xs"
                    variant={engineMode === 'webgl' ? 'primary' : 'outline'}
                    onClick={() => setEngineMode('webgl')}
                    title="WebGL PBR - Iluminación físicamente correcta, sombras suaves, IBL"
                  >
                    <ZapIconComponent />
                    PBR WebGL
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={engineMode === 'hd' ? 'primary' : 'outline'}
                    onClick={() => setEngineMode('hd')}
                    title="Software HD - Render CPU con PBR, subsurface scattering, bloom"
                  >
                    <CubeIconComponent />
                    HD Software
                  </Button>
                </div>
                <span className="text-xs font-medium text-primary-700 dark:text-primary-300 ml-2">Detalle:</span>
                <select
                  value={detailLevel}
                  onChange={(e) => setDetailLevel(e.target.value as typeof detailLevel)}
                  className="text-xs px-2 py-1 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700"
                >
                  <option value="low">Bajo</option>
                  <option value="medium">Medio</option>
                  <option value="high">Alto</option>
                  <option value="ultra">Ultra</option>
                </select>
                <span className="text-xs font-medium text-primary-700 dark:text-primary-300 ml-2">Iluminación:</span>
                <div className="flex gap-1">
                  {LIGHTING_PRESETS.map((preset) => {
                    const Icon = preset.icon;
                    return (
                      <Button
                        key={preset.key}
                        type="button"
                        size="xs"
                        variant={lightingPreset === preset.key ? 'primary' : 'outline'}
                        onClick={() => setLightingPreset(preset.key as typeof lightingPreset)}
                        title={preset.label}
                      >
                        <Icon className="h-3 w-3" />
                      </Button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  leftIcon={<EyeIconComponent />}
                  onClick={() => setGalleryView(galleryView === 'grid' ? 'list' : 'grid')}
                  title={galleryView === 'grid' ? 'Vista lista' : 'Vista cuadrícula'}
                >
                  {galleryView === 'grid' ? 'Lista' : 'Cuadrícula'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && products.length === 0 ? (
        <Card>
          <EmptyState
            icon={Box}
            title="Aún no hay muebles en el inventario"
            description="Carga el catálogo demo con muebles 3D y medidas reales, o da de alta tus productos en Inventario."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {isAdmin && (
                  <Button type="button" leftIcon={<SparklesIconComponent />} onClick={() => void handleSeedDemo()} loading={seedDemo.isPending}>
                    Cargar catálogo demo 3D
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => navigate('/productos')}>
                  Ir a Inventario
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <Tabs defaultValue="visor" value={tab} onChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="visor" className="flex items-center gap-2">
              <BoxIconComponentSmall />
              Visor 3D Pro
            </TabsTrigger>
            <TabsTrigger value="almacen" className="flex items-center gap-2">
              <WarehouseIconComponent />
              Almacén 3D ({products.length})
            </TabsTrigger>
            <TabsTrigger value="simulador" className="flex items-center gap-2">
              <LayoutGridIconComponent />
              Simulador de Espacio
            </TabsTrigger>
            <TabsTrigger value="gallery" className="flex items-center gap-2">
              <Layers2IconComponent />
              Galería
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Visor 3D Pro */}
          <TabsContent value="visor">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Rail izquierdo: Buscador + categorías + lista */}
              <Card className="lg:col-span-4">
                <CardHeader title="Catálogo 3D Pro" description={`${filteredProducts.length} muebles disponibles`} />
                <CardContent className="space-y-3">
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar mueble, SKU o zona..."
                    className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.key || 'all'}
                        type="button"
                        onClick={() => setCategoryFilter(cat.key)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                          categoryFilter === cat.key
                            ? 'bg-primary-700 text-white border-primary-700'
                            : 'bg-neutral-50 dark:bg-neutral-800/60 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                        )}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 max-h-[500px] overflow-y-auto scrollbar-thin pr-1">
                    {filteredProducts.length === 0 ? (
                      <p className="text-xs text-neutral-500 text-center py-8">Sin coincidencias en esta categoría.</p>
                    ) : (
                      filteredProducts.map((p) => {
                        const dims = resolveDimensionsCm(p, inferShape3D(p));
                        const isActive = activeProduct?.id === p.id;
                        const thumb = localPhotoOverride[p.id] ?? p.image_url;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className={cn(
                              'w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all',
                              isActive
                                ? 'border-primary-700 bg-primary-50/70 dark:bg-primary-900/20 ring-1 ring-primary-700'
                                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                            )}
                          >
                            <div className="h-14 w-14 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center overflow-hidden flex-shrink-0 border border-neutral-200 dark:border-neutral-700">
                              {thumb ? (
                                <img src={thumb} alt={p.name} className="h-full w-full object-cover" />
                              ) : (
                                <BoxIconComponentSmall />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">{p.name}</p>
                              <p className="text-[11px] text-neutral-500 font-mono truncate">
                                {p.sku} · {dims.widthCm}×{dims.heightCm}×{dims.depthCm} cm
                              </p>
                              <div className="flex items-center justify-between mt-1">
                                <span className="text-xs font-bold text-primary-700 dark:text-primary-300 tabular-nums">{mxn(p.price_cash)}</span>
                                <Badge variant={p.available > 0 ? 'success' : 'warning'} size="sm">
                                  {p.available > 0 ? `${p.available} disp.` : 'Sobre pedido'}
                                </Badge>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Escenario principal 3D + Ficha comercial */}
              {activeProduct && (
                <div className="lg:col-span-8 space-y-4">
                  <Furniture3DViewerEnhanced
                    product={activeProduct}
                    heightClassName="h-[480px]"
                    showControls={true}
                    enableAnimations={true}
                    enableExplodedView={true}
                    initialDetailLevel={detailLevel}
                  />

                  <Card>
                    <CardContent className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="neutral" size="sm">{activeProduct.sku}</Badge>
                            {activeProduct.zone && (
                              <Badge variant="info" size="sm">
                                <MapPinIconComponent /> {activeProduct.zone}
                              </Badge>
                            )}
                            <Badge variant={activeProduct.available > 0 ? 'success' : 'warning'} size="sm" dot>
                              Stock: {activeProduct.stock} · Apartado: {activeProduct.reserved} · Disp: {activeProduct.available}
                            </Badge>
                          </div>
                          <h3 className="mt-2 text-xl font-bold text-neutral-900 dark:text-neutral-100">{activeProduct.name}</h3>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            {[activeProduct.model, activeProduct.color, activeProduct.material].filter(Boolean).join(' · ') || 'Mueble de línea'}
                          </p>
                        </div>

                        <div className="text-left sm:text-right tabular-nums">
                          <p className="text-xs text-neutral-500">Precio de contado</p>
                          <p className="text-2xl font-bold text-primary-700 dark:text-primary-300">{mxn(activeProduct.price_cash)}</p>
                          <p className="text-xs text-neutral-500">Crédito: {mxn(activeProduct.price_credit)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800">
                        <div className="flex items-center gap-2.5">
                          <RulerIconComponent className="text-primary-700 dark:text-primary-300 flex-shrink-0" />
                          <div className="text-xs">
                            <p className="text-neutral-500">Dimensiones reales</p>
                            <p className="font-semibold tabular-nums">{activeDims.widthCm} × {activeDims.heightCm} × {activeDims.depthCm} cm</p>
                          </div>
                        </div>

                        <div>
                          <p className="text-xs text-neutral-500 mb-1">Probar acabado en 3D</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {FINISH_SWATCHES.map((sw) => (
                              <button
                                key={sw.hex}
                                type="button"
                                title={sw.name}
                                onClick={() => void handleColorPreview(sw.hex)}
                                aria-label={`Probar acabado ${sw.name}`}
                                className={cn(
                                  'h-5 w-5 rounded-full border-2 transition-transform hover:scale-110',
                                  activeProduct.color_hex === sw.hex ? 'border-neutral-900 dark:border-white scale-110' : 'border-white'
                                )}
                                style={{ backgroundColor: sw.hex }}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="text-neutral-500 flex items-center gap-1">
                              <CreditCardIconComponent className="text-primary-700" />
                              Simulador abono
                            </p>
                            <p className="font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                              {mxn(activeProduct.price_credit / quoteQuincenas)} / qna
                            </p>
                          </div>
                          <select
                            value={quoteQuincenas}
                            onChange={(e) => setQuoteQuincenas(Number(e.target.value))}
                            aria-label="Plazo en quincenas"
                            className="px-2 py-1 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          >
                            {[6, 12, 18, 24].map((n) => (
                              <option key={n} value={n}>{n} qnas</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 cursor-pointer">
                          <UploadIconComponent className="text-primary-700" />
                          <span>Subir foto del mueble</span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoUpload(e)} />
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<LayoutGridIconComponent />}
                            onClick={() => {
                              addProductToRoom(activeProduct);
                              setTab('simulador');
                            }}
                          >
                            Probar en habitación
                          </Button>
                          <Button type="button" variant="outline" size="sm" leftIcon={<Share2IconComponent />} onClick={handleShareWhatsApp}>
                            WhatsApp
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            leftIcon={<ShoppingCartIconComponent />}
                            onClick={() => navigate('/nueva-venta', { state: { prefillItems: [{ product: activeProduct, qty: 1 }] } })}
                          >
                            Vender este mueble
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: Almacén 3D Interactivo */}
          <TabsContent value="almacen" className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <KpiCard label="Modelos en piso" value={warehouseStats.totalSkus} icon={Box} tone="primary" />
              <KpiCard label="Existencia física" value={warehouseStats.totalStock} icon={Package} tone="success" />
              <KpiCard label="Piezas apartadas" value={warehouseStats.totalReserved} icon={Layers} tone="info" />
              <KpiCard label="Stock bajo mínimo" value={warehouseStats.lowCount} icon={AlertTriangle} tone={warehouseStats.lowCount > 0 ? 'warning' : 'neutral'} />
            </div>

            <Warehouse3DScene
              products={products}
              selectedId={activeProduct?.id ?? null}
              onSelectProduct={(prod) => setSelectedId(prod.id)}
            />

            {activeProduct && (
              <Card>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center overflow-hidden">
                      {activeProduct.image_url ? (
                        <img src={activeProduct.image_url} alt={activeProduct.name} className="h-full w-full object-cover" />
                      ) : (
                        <WarehouseIconComponentSmall />
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-neutral-900 dark:text-neutral-100">{activeProduct.name}</p>
                      <p className="text-xs text-neutral-500">
                        {activeProduct.sku} · {activeProduct.zone ?? 'Bodega general'} · Stock: {activeProduct.stock} · Apartado: {activeProduct.reserved} · Disponible: {activeProduct.available}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setTab('visor')}>
                      Inspeccionar en 3D + Medidas
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      leftIcon={<ShoppingCartIconComponent />}
                      onClick={() => navigate('/nueva-venta', { state: { prefillItems: [{ product: activeProduct, qty: 1 }] } })}
                    >
                      Vender
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          </TabsContent>

          {/* TAB 3: Simulador de Espacio (Room Planner 3D) */}
          <TabsContent value="simulador">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-4">
                <RoomPlanner3D
                  roomWidthM={roomWidth}
                  roomDepthM={roomDepth}
                  finishKey={finishKey}
                  items={roomItems}
                  selectedUid={selectedRoomUid}
                  onSelectUid={setSelectedRoomUid}
                  onMoveItem={handleDragMove}
                />

                {selectedRoomItem && (
                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">{selectedRoomItem.product.name}</p>
                        <p className="text-xs text-neutral-500">
                          Posición: ({selectedRoomItem.x.toFixed(1)}m, {selectedRoomItem.z.toFixed(1)}m) · Rotación: {selectedRoomItem.rotationDeg}°
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button type="button" size="xs" variant="outline" onClick={() => moveRoomItem(-0.25, 0)}>← Izq</Button>
                        <Button type="button" size="xs" variant="outline" onClick={() => moveRoomItem(0.25, 0)}>Der →</Button>
                        <Button type="button" size="xs" variant="outline" onClick={() => moveRoomItem(0, -0.25)}>↑ Fondo</Button>
                        <Button type="button" size="xs" variant="outline" onClick={() => moveRoomItem(0, 0.25)}>↓ Frente</Button>
                        <Button type="button" size="xs" variant="outline" leftIcon={<RotateCwIconComponent />} onClick={() => moveRoomItem(0, 0, 45)}>
                          +45°
                        </Button>
                        <Button type="button" size="xs" variant="outline" leftIcon={<RotateCwIconComponent />} onClick={() => moveRoomItem(0, 0, 90)}>
                          +90°
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          leftIcon={<CopyIconComponent />}
                          onClick={() => addProductToRoom(selectedRoomItem.product)}
                        >
                          Duplicar
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="danger"
                          leftIcon={<Trash2IconComponent />}
                          onClick={() => {
                            setRoomItems((prev) => prev.filter((i) => i.uid !== selectedRoomItem.uid));
                            setSelectedRoomUid(null);
                          }}
                        >
                          Quitar
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}
              </div>

              <div className="lg:col-span-4 space-y-4">
                <Card>
                  <CardHeader title="Espacio del cliente" description="Ajusta medidas, piso y muebles" />
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {ROOM_PRESETS.map((preset) => (
                        <Button
                          key={preset.label}
                          type="button"
                          size="xs"
                          variant={roomWidth === preset.w && roomDepth === preset.d ? 'primary' : 'outline'}
                          onClick={() => {
                            setRoomWidth(preset.w);
                            setRoomDepth(preset.d);
                          }}
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="room-w" className="block text-xs font-medium text-neutral-500 mb-1">Ancho (m)</label>
                        <input
                          id="room-w"
                          type="number"
                          min={2}
                          max={10}
                          step={0.2}
                          value={roomWidth}
                          onChange={(e) => setRoomWidth(Math.max(2, Math.min(10, Number(e.target.value) || 4)))}
                          className="w-full px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="room-d" className="block text-xs font-medium text-neutral-500 mb-1">Fondo (m)</label>
                        <input
                          id="room-d"
                          type="number"
                          min={2}
                          max={10}
                          step={0.2}
                          value={roomDepth}
                          onChange={(e) => setRoomDepth(Math.max(2, Math.min(10, Number(e.target.value) || 3.5)))}
                          className="w-full px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-neutral-500 mb-1.5">Acabado de piso</p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {FINISH_OPTIONS.map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setFinishKey(f.key)}
                            className={cn(
                              'flex flex-col items-center gap-1 p-1.5 rounded-lg border text-[11px] transition-all',
                              finishKey === f.key
                                ? 'border-primary-700 bg-primary-50/50 dark:bg-primary-900/20 font-semibold'
                                : 'border-neutral-200 dark:border-neutral-800'
                            )}
                          >
                            <span className="h-4 w-full rounded" style={{ backgroundColor: f.swatch }} />
                            <span>{f.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Agregar muebles</p>
                      <div className="space-y-1.5 max-h-44 overflow-y-auto scrollbar-thin pr-1">
                        {products.map((p) => {
                          const d = resolveDimensionsCm(p, inferShape3D(p));
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => addProductToRoom(p)}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 text-left text-xs"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="truncate font-medium">{p.name}</p>
                                <p className="text-[11px] text-neutral-400 font-mono">{d.widthCm}×{d.depthCm} cm</p>
                              </div>
                              <PlusIconComponent />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-neutral-500">Ocupación de piso</span>
                        <span className="font-semibold tabular-nums">{roomStats.occupancyPct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
                        <div
                          className={roomStats.occupancyPct > 75 ? 'h-full bg-warning-DEFAULT' : 'h-full bg-primary-700'}
                          style={{ width: `${roomStats.occupancyPct}%` }}
                        />
                      </div>
                      {roomItems.length > 0 && (
                        <div className={cn('flex items-center gap-1.5 text-xs pt-0.5', roomStats.hasWarning ? 'text-error-DEFAULT' : 'text-emerald-600 dark:text-emerald-400')}>
                          {roomStats.hasWarning ? (
                            <>
                              <AlertTriangleIconComponent />
                              <span>Hay muebles chocando o fuera de pared</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2IconComponent />
                              <span>Todos los muebles caben sin colisiones</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Total contado ({roomItems.length} pzas)</span>
                        <span className="font-bold text-primary-700 dark:text-primary-300 tabular-nums">{mxn(roomStats.totalCash)}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-neutral-500">Total crédito</span>
                        <span className="tabular-nums">{mxn(roomStats.totalCredit)}</span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      fullWidth
                      disabled={roomItems.length === 0}
                      leftIcon={<ShoppingCartIconComponent />}
                      onClick={handleSellRoom}
                    >
                      Vender o cotizar este espacio
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* TAB 4: Galería de Catálogo */}
          <TabsContent value="gallery">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar en galería..."
                    className="w-64 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.key || 'all'}
                        type="button"
                        onClick={() => setCategoryFilter(cat.key)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                          categoryFilter === cat.key
                            ? 'bg-primary-700 text-white border-primary-700'
                            : 'bg-neutral-50 dark:bg-neutral-800/60 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                        )}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<EyeIconComponentSmall />}
                  onClick={() => setGalleryView(galleryView === 'grid' ? 'list' : 'grid')}
                >
                  {galleryView === 'grid' ? 'Vista lista' : 'Vista cuadrícula'}
                </Button>
              </div>

              {galleryView === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredProducts.map((p) => {
                    const dims = resolveDimensionsCm(p, inferShape3D(p));
                    return (
                      <Card key={p.id} className="overflow-hidden group">
                        <div className="aspect-square relative bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <BoxIconComponent />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-neutral-900/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                          <div className="absolute bottom-0 left-0 right-0 p-3 transform translate-y-full group-hover:translate-y-0 transition-transform">
                            <div className="flex items-center justify-between">
                              <Badge variant="neutral" size="sm">{p.sku}</Badge>
                              <Badge variant={p.available > 0 ? 'success' : 'warning'} size="sm">
                                {p.available > 0 ? `${p.available} disp.` : 'Sobre pedido'}
                              </Badge>
                            </div>
                          </div>
                        </div>
                        <CardContent className="p-3 space-y-1">
                          <p className="font-semibold text-neutral-900 dark:text-neutral-100 line-clamp-1">{p.name}</p>
                          <p className="text-xs text-neutral-500 font-mono">{dims.widthCm}×{dims.heightCm}×{dims.depthCm} cm</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-sm font-bold text-primary-700 dark:text-primary-300">{mxn(p.price_cash)}</span>
                            <div className="flex gap-1">
                              <Button type="button" size="xs" variant="ghost" onClick={() => setSelectedId(p.id)} title="Ver en 3D">
                                <BoxIconComponentTiny />
                              </Button>
                              <Button type="button" size="xs" variant="ghost" onClick={() => navigate('/nueva-venta', { state: { prefillItems: [{ product: p, qty: 1 }] } })} title="Vender">
                                <ShoppingCartIconComponentSmall />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-500 uppercase tracking-wider">Imagen</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-500 uppercase tracking-wider">Producto</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-500 uppercase tracking-wider">SKU</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-500 uppercase tracking-wider">Medidas</th>
                            <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-500 uppercase tracking-wider">Contado</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-neutral-500 uppercase tracking-wider">Stock</th>
                            <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-500 uppercase tracking-wider">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {filteredProducts.map((p) => {
                            const dims = resolveDimensionsCm(p, inferShape3D(p));
                            return (
                              <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                                <td className="px-4 py-3">
                                  <div className="h-12 w-12 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center overflow-hidden">
                                    {p.image_url ? (
                                      <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                                    ) : (
                                      <BoxIconComponentSmall />
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-medium text-neutral-900 dark:text-neutral-100">{p.name}</p>
                                  <p className="text-xs text-neutral-500">{[p.model, p.color].filter(Boolean).join(' · ') || '—'}</p>
                                </td>
                                <td className="px-4 py-3"><span className="font-mono text-xs font-semibold">{p.sku}</span></td>
                                <td className="px-4 py-3"><span className="text-xs font-mono text-neutral-600">{dims.widthCm}×{dims.heightCm}×{dims.depthCm} cm</span></td>
                                <td className="px-4 py-3 text-right"><span className="tabular-nums font-bold">{mxn(p.price_cash)}</span></td>
                                <td className="px-4 py-3 text-center">
                                  <Badge variant={p.stock === 0 ? 'error' : p.stock < p.min_stock ? 'warning' : 'success'} size="sm">
                                    {p.stock}
                                  </Badge>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="flex justify-end gap-1">
                                    <Button type="button" size="xs" variant="ghost" onClick={() => setSelectedId(p.id)} title="Ver 3D"><BoxIconComponentTiny /></Button>
                                    <Button type="button" size="xs" variant="ghost" onClick={() => navigate('/nueva-venta', { state: { prefillItems: [{ product: p, qty: 1 }] } })} title="Vender"><ShoppingCartIconComponentSmall /></Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {filteredProducts.length === 0 && (
                <Card>
                  <CardContent className="py-12 text-center">
                    <BoxIconComponent />
                    <p className="text-neutral-500">No hay productos que coincidan con la búsqueda</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default Showroom3DPageEnhanced;
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@components/layout';
import {
  Card,
  CardContent,
  CardHeader,
  Button,
  Badge,
  Modal,
  QrBadge,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  EmptyState,
  toastHelpers,
} from '@components/ui';
import { Furniture3DViewer } from '@components/three/Furniture3DViewer';
import { FurnitureComparator3D } from '@components/three/FurnitureComparator3D';
import { RoomPlanner3D, type PlacedRoomItem } from '@components/three/RoomPlanner3D';
import { Warehouse3DScene } from '@components/three/Warehouse3DScene';
import { inferShape3D, resolveDimensionsCm } from '@components/three/furnitureBuilder';
import { checkRoomItemIssues } from '@components/three/software3DRenderer';
import { analyzePhotoLocally } from '@components/three/photoTo3D';
import { useAnalyzeFurniturePhoto, useDeleteRoomDesign, useProducts, useRoomDesigns, useSaveRoomDesign, useSettings, useUpdateProduct } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { compressImageToDataUrl, mxn } from '@lib/utils/format';
import { formatProductWhatsApp } from '@lib/utils/whatsapp';
import type { ProductRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import {
  Box,
  ArrowLeftRight,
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
  CreditCard,
  QrCode,
  Download,
} from 'lucide-react';
import { cn } from '@lib/utils/cn';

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
];

const ROOM_PRESETS = [
  { label: 'Sala (4.5×3.8m)', w: 4.5, d: 3.8 },
  { label: 'Comedor (4.0×3.5m)', w: 4.0, d: 3.5 },
  { label: 'Recámara (4.2×4.0m)', w: 4.2, d: 4.0 },
  { label: 'Estudio (3.4×3.0m)', w: 3.4, d: 3.0 },
];

const FINISH_OPTIONS = [
  { key: 'roble', label: 'Roble', swatch: '#dfc7a7' },
  { key: 'nogal', label: 'Nogal', swatch: '#9c7352' },
  { key: 'marmol', label: 'Mármol', swatch: '#edeae4' },
  { key: 'concreto', label: 'Concreto', swatch: '#c8c5bf' },
];

export function Showroom3DPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = ((user?.role as Role) ?? 'vendedor') === 'admin';

  const { data: products = [], isLoading } = useProducts();
  const { data: settings } = useSettings();
  const { data: savedDesigns = [] } = useRoomDesigns();
  const saveRoomDesign = useSaveRoomDesign();
  const deleteRoomDesign = useDeleteRoomDesign();
  const updateProduct = useUpdateProduct();
  const analyzePhoto = useAnalyzeFurniturePhoto();

  const [designName, setDesignName] = useState('');

  const [tab, setTab] = useState('visor');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [localPhotoOverride, setLocalPhotoOverride] = useState<Record<number, string>>({});
  const [localColorOverride, setLocalColorOverride] = useState<Record<number, string>>({});
  const [localSpecOverride, setLocalSpecOverride] = useState<Record<number, ProductRecord['spec_3d']>>({});
  const [quoteQuincenas, setQuoteQuincenas] = useState(12);
  const [shareQrProduct, setShareQrProduct] = useState<ProductRecord | null>(null);

  // Room planner state
  const [roomWidth, setRoomWidth] = useState(4.5);
  const [roomDepth, setRoomDepth] = useState(3.8);
  const [finishKey, setFinishKey] = useState('roble');
  const [roomItems, setRoomItems] = useState<PlacedRoomItem[]>([]);
  const [selectedRoomUid, setSelectedRoomUid] = useState<string | null>(null);

  const exportRoomPng = () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#room-planner-canvas-wrap canvas');
    if (!canvas) {
      toastHelpers.warning('No se encontró el lienzo del simulador');
      return;
    }
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `diseno-cuarto-${roomWidth}x${roomDepth}m.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toastHelpers.success('Imagen PNG del simulador descargada');
  };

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
      spec_3d: localSpecOverride[found.id] ?? found.spec_3d,
    };
  }, [products, filteredProducts, selectedId, localPhotoOverride, localColorOverride, localSpecOverride]);

  const activeShape = activeProduct ? inferShape3D(activeProduct) : 'sofa';
  const activeDims = activeProduct ? resolveDimensionsCm(activeProduct, activeShape) : { widthCm: 200, heightCm: 85, depthCm: 90 };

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

  const handleAnalyzePhoto = async (file?: File) => {
    if (!activeProduct) return;
    try {
      const dataUrl = file ? await compressImageToDataUrl(file) : localPhotoOverride[activeProduct.id] ?? activeProduct.image_url;
      if (!dataUrl) {
        toastHelpers.error('Sube primero una foto del mueble');
        return;
      }
      let spec;
      try {
        spec = await analyzePhoto.mutateAsync({ image_url: dataUrl, name: activeProduct.name });
      } catch {
        spec = await analyzePhotoLocally(dataUrl, {
          hintName: activeProduct.name,
          hintCategory: activeProduct.category ?? undefined,
        });
      }
      setLocalPhotoOverride((prev) => ({ ...prev, [activeProduct.id]: dataUrl }));
      setLocalColorOverride((prev) => ({ ...prev, [activeProduct.id]: spec.color_hex }));
      setLocalSpecOverride((prev) => ({ ...prev, [activeProduct.id]: spec }));
      if (isAdmin) {
        await updateProduct.mutateAsync({
          id: activeProduct.id,
          sku: activeProduct.sku,
          name: activeProduct.name,
          price_cash: activeProduct.price_cash,
          price_credit: activeProduct.price_credit,
          shape_3d: spec.shape_3d,
          width_cm: spec.width_cm,
          height_cm: spec.height_cm,
          depth_cm: spec.depth_cm,
          color_hex: spec.color_hex,
          material: spec.material,
          image_url: dataUrl,
          spec_3d: spec,
        });
      }
      toastHelpers.success(
        `Modelo 3D reconstruido desde foto (${spec.shape_3d} · ${spec.width_cm}×${spec.height_cm}×${spec.depth_cm} cm, ${spec.parts.length} piezas)`
      );
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo analizar la foto');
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

  const handleExportSpec3D = () => {
    if (!activeProduct?.spec_3d) {
      toastHelpers.info('Este producto usa geometría paramétrica base; genera primero una reconstrucción IA para exportar spec_3d.');
      return;
    }
    const blob = new Blob([JSON.stringify(activeProduct.spec_3d, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProduct.sku || activeProduct.id}-modelo3d.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    toastHelpers.success('Especificación 3D exportada');
  };

  const handleImportSpec3D = async (file?: File) => {
    if (!file || !activeProduct) return;
    try {
      const raw = JSON.parse(await file.text()) as ProductRecord['spec_3d'];
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.parts)) {
        toastHelpers.error('Archivo de modelo 3D inválido');
        return;
      }
      setLocalSpecOverride((prev) => ({ ...prev, [activeProduct.id]: raw }));
      if (isAdmin) {
        await updateProduct.mutateAsync({
          id: activeProduct.id,
          spec_3d: raw,
          shape_3d: raw.shape_3d,
          width_cm: raw.width_cm,
          height_cm: raw.height_cm,
          depth_cm: raw.depth_cm,
        });
      }
      toastHelpers.success(`Modelo 3D importado (${raw.parts.length} piezas)`);
    } catch {
      toastHelpers.error('No se pudo leer el archivo JSON 3D');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Showroom & Inventario 3D"
        description="Visor de muebles a escala con medidas y foto real, comparador 3D con acabados y simulador de espacios"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => navigate('/productos')}>
              Catálogo en tabla
            </Button>
          </div>
        }
      />

      {!isLoading && products.length === 0 ? (
        <Card>
          <EmptyState
            icon={Box}
            title="Aún no hay muebles en el inventario"
            description="Da de alta tus muebles en Inventario o genera un modelo 3D desde una foto para visualizarlos aquí."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" variant="outline" onClick={() => navigate('/productos')}>
                  Ir a Inventario
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <Tabs defaultValue="visor" value={tab} onChange={setTab}>
          <TabsList>
            <TabsTrigger value="visor" className="flex items-center gap-2">
              <Box className="h-4 w-4" />
              Visor 3D + Foto + Medidas
            </TabsTrigger>
            <TabsTrigger value="comparador" className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4" />
              Comparador 3D ({products.length})
            </TabsTrigger>
            <TabsTrigger value="simulador" className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4" />
              Simulador de Espacio
            </TabsTrigger>
            <TabsTrigger value="almacen" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Almacén 3D
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Visor 3D + Foto + Medidas */}
          <TabsContent value="visor">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Rail izquierdo: Buscador + categorías + lista */}
              <Card className="lg:col-span-4">
                <CardHeader title="Catálogo 3D" description={`${filteredProducts.length} muebles disponibles`} />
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
                                <Box className="h-5 w-5 text-primary-700 dark:text-primary-300" />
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
                  <Furniture3DViewer product={activeProduct} heightClassName="h-[440px]" />

                  <Card>
                    <CardContent className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="neutral" size="sm">{activeProduct.sku}</Badge>
                            {activeProduct.zone && (
                              <Badge variant="info" size="sm">
                                <MapPin className="h-3 w-3" /> {activeProduct.zone}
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
                          <Ruler className="h-4 w-4 text-primary-700 dark:text-primary-300 flex-shrink-0" />
                          <div className="text-xs">
                            <p className="text-neutral-500">Dimensiones reales</p>
                            <p className="font-semibold tabular-nums">{activeDims.widthCm} × {activeDims.heightCm} × {activeDims.depthCm} cm</p>
                          </div>
                        </div>

                        <div>
                          <p className="text-xs text-neutral-500 mb-1">Probar acabado en 3D</p>
                          <div className="flex items-center gap-1.5">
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
                              <CreditCard className="h-3.5 w-3.5 text-primary-700" />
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
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 cursor-pointer">
                            <Upload className="h-3.5 w-3.5 text-primary-700" />
                            <span>Tomar / subir foto</span>
                            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void handlePhotoUpload(e)} />
                          </label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={analyzePhoto.isPending}
                            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                            onClick={() => void handleAnalyzePhoto()}
                          >
                            Foto → Modelo 3D
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate('/estudio-ia')}
                          >
                            Estudio IA 3D →
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<LayoutGrid className="h-4 w-4" />}
                            onClick={() => {
                              addProductToRoom(activeProduct);
                              setTab('simulador');
                            }}
                          >
                            Probar en habitación
                          </Button>
                          <Button type="button" variant="outline" size="sm" leftIcon={<QrCode className="h-4 w-4" />} onClick={() => setShareQrProduct(activeProduct)}>
                            Compartir ficha + QR
                          </Button>
                          <Button type="button" variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportSpec3D}>
                            Exportar 3D
                          </Button>
                          {isAdmin && (
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 cursor-pointer">
                              <Upload className="h-3.5 w-3.5 text-primary-700" />
                              Importar 3D
                              <input
                                type="file"
                                accept="application/json,.json"
                                className="hidden"
                                onChange={(e) => void handleImportSpec3D(e.target.files?.[0])}
                              />
                            </label>
                          )}
                          <Button type="button" variant="outline" size="sm" leftIcon={<Share2 className="h-4 w-4" />} onClick={handleShareWhatsApp}>
                            WhatsApp
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            leftIcon={<ShoppingCart className="h-4 w-4" />}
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

          {/* TAB 2: Comparador & Personalizador 3D */}
          <TabsContent value="comparador" className="space-y-4">
            <FurnitureComparator3D
              products={products}
              initialProductId={activeProduct?.id ?? null}
              storeName={settings?.name ?? 'Mueblería'}
              onInspectProduct={(prod) => {
                setSelectedId(prod.id);
                setTab('visor');
              }}
              onAddToRoom={(prod) => {
                addProductToRoom(prod);
                setTab('simulador');
              }}
              onSellProduct={(prod) =>
                navigate('/nueva-venta', { state: { prefillItems: [{ product: prod, qty: 1 }] } })
              }
            />
          </TabsContent>

          {/* TAB 3: Simulador de Espacio (Room Planner 3D) */}
          <TabsContent value="simulador">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div id="room-planner-canvas-wrap" className="lg:col-span-8 space-y-4">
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
                        <Button type="button" size="xs" variant="outline" leftIcon={<RotateCw className="h-3.5 w-3.5" />} onClick={() => moveRoomItem(0, 0, 45)}>
                          +45°
                        </Button>
                        <Button type="button" size="xs" variant="outline" leftIcon={<RotateCw className="h-3.5 w-3.5" />} onClick={() => moveRoomItem(0, 0, 90)}>
                          +90°
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          leftIcon={<Copy className="h-3.5 w-3.5" />}
                          onClick={() => addProductToRoom(selectedRoomItem.product)}
                        >
                          Duplicar
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="danger"
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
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
                              <Plus className="h-3.5 w-3.5 text-primary-700 flex-shrink-0" />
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
                              <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                              <span>Hay muebles chocando o fuera de pared</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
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

                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          fullWidth
                          leftIcon={<Download className="h-4 w-4" />}
                          onClick={exportRoomPng}
                        >
                          Exportar PNG
                        </Button>
                        <Button
                          type="button"
                          fullWidth
                          disabled={roomItems.length === 0}
                          leftIcon={<ShoppingCart className="h-4 w-4" />}
                          onClick={handleSellRoom}
                        >
                          Cotizar / vender
                        </Button>
                      </div>
                      <div className="flex gap-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <input
                          type="text"
                          value={designName}
                          onChange={(e) => setDesignName(e.target.value)}
                          placeholder="Nombre proyecto (ej. Sala Sr. López)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                        />
                        <Button
                          type="button"
                          size="xs"
                          variant="secondary"
                          disabled={roomItems.length === 0 || saveRoomDesign.isPending}
                          onClick={() => {
                            const label = designName.trim() || `Diseño ${roomWidth}×${roomDepth}m`;
                            void saveRoomDesign
                              .mutateAsync({
                                name: label,
                                room_width_cm: Math.round(roomWidth * 100),
                                room_depth_cm: Math.round(roomDepth * 100),
                                floor_finish: finishKey,
                                items: roomItems.map((it) => ({
                                  product_id: it.product.id,
                                  x_cm: Math.round(it.x * 100),
                                  z_cm: Math.round(it.z * 100),
                                  rot_deg: it.rotationDeg,
                                })),
                              })
                              .then(() => {
                                toastHelpers.success('Diseño de cuarto guardado');
                                setDesignName('');
                              })
                              .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error al guardar'));
                          }}
                        >
                          Guardar
                        </Button>
                      </div>
                      {savedDesigns.length > 0 && (
                        <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
                          {savedDesigns.map((d) => (
                            <div key={d.id} className="flex items-center justify-between gap-2 text-xs px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-800/60">
                              <button
                                type="button"
                                className="truncate text-left font-medium hover:text-primary-700 dark:hover:text-primary-300"
                                onClick={() => {
                                  setRoomWidth(Math.max(2, d.room_width_cm / 100));
                                  setRoomDepth(Math.max(2, d.room_depth_cm / 100));
                                  setFinishKey(d.floor_finish || 'roble');
                                  const restored: PlacedRoomItem[] = [];
                                  d.items.forEach((it, idx) => {
                                    const p = products.find((prod) => prod.id === it.product_id);
                                    if (p) {
                                      restored.push({
                                        uid: `${d.id}-${p.id}-${idx}`,
                                        product: p,
                                        x: it.x_cm / 100,
                                        z: it.z_cm / 100,
                                        rotationDeg: it.rot_deg,
                                      });
                                    }
                                  });
                                  setRoomItems(restored);
                                  toastHelpers.info(`Cargado: ${d.name}`);
                                }}
                              >
                                {d.name} ({d.items.length} pzas)
                              </button>
                              <button
                                type="button"
                                aria-label={`Eliminar diseño ${d.name}`}
                                onClick={() => void deleteRoomDesign.mutateAsync(d.id)}
                                className="text-neutral-400 hover:text-error-DEFAULT"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* TAB 4: Almacén 3D */}
          <TabsContent value="almacen">
            <Card>
              <CardHeader
                title="Mapa 3D de Almacén y Existencias"
                description="Estado visual en tiempo real de piezas disponibles, apartadas y stock bajo por zona"
              />
              <CardContent>
                <Warehouse3DScene
                  products={products}
                  selectedId={activeProduct?.id ?? null}
                  onSelectProduct={(p) => {
                    setSelectedId(p.id);
                    setTab('visor');
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {shareQrProduct && (() => {
        const publicOrigin = settings?.public_catalog_url?.trim()
          ? settings.public_catalog_url.trim().replace(/\/$/, '')
          : typeof window !== 'undefined' && window.location.protocol !== 'file:'
            ? window.location.origin
            : '';
        const catalogUrl = publicOrigin
          ? `${publicOrigin}/catalogo/${shareQrProduct.id}`
          : `NF-SKU-${shareQrProduct.id}`;
        return (
          <Modal isOpen onClose={() => setShareQrProduct(null)} title={`Compartir ficha 3D · ${shareQrProduct.name}`} size="sm">
            <div className="flex flex-col items-center text-center space-y-4">
              <QrBadge value={catalogUrl} size={156} label={shareQrProduct.sku} />
              <p className="text-xs text-neutral-500">
                Tu cliente puede escanear este QR para rotar el mueble en 3D, ver sus medidas reales y pedirlo por WhatsApp sin iniciar sesión.
              </p>
              <div className="w-full p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-[11px] font-mono break-all">
                {catalogUrl}
              </div>
              <div className="flex w-full gap-2">
                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  leftIcon={<Copy className="h-4 w-4" />}
                  onClick={() => {
                    void navigator.clipboard?.writeText(catalogUrl);
                    toastHelpers.success('Enlace público copiado');
                  }}
                >
                  Copiar enlace
                </Button>
                <Button
                  type="button"
                  fullWidth
                  leftIcon={<Share2 className="h-4 w-4" />}
                  onClick={() => {
                    const msg = `${formatProductWhatsApp(shareQrProduct, settings?.name ?? 'Nova Furniture')}\n\n🔗 Ver modelo 3D y medidas: ${catalogUrl}`;
                    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                  }}
                >
                  WhatsApp
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  FormField,
  SearchFilterBar,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  QueryErrorState,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { Furniture3DViewer } from '@components/three/Furniture3DViewer';
import { analyzePhotoLocally } from '@components/three/photoTo3D';
import {
  useAdjustStock,
  useAnalyzeFurniturePhoto,
  useBranches,
  useCreateBranch,
  useCreateProduct,
  useMovements,
  useProducts,
  useTransferStock,
  useUpdateProduct,
} from '@hooks/useApi';
import { useDebounce } from '@hooks/useDebounce';
import { useAuth } from '@lib/auth';
import { dayTime, downloadCsv, mxn, todayMatamorosIso } from '@lib/utils/format';
import type { ProductPart, ProductRecord, StockMovement } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { Plus, Package, Edit, Download, ArrowUpDown, History, Box, Upload, Sparkles, Trash2, Layers, Building2 } from 'lucide-react';

const PARTS_PRESETS: Record<string, ProductPart[]> = {
  recamara: [
    { name: 'Piecera', qty: 1 },
    { name: 'Respaldo', qty: 1 },
    { name: 'Base de cama', qty: 1 },
    { name: 'Buros', qty: 2 },
    { name: 'Vanity', qty: 1 },
    { name: 'Espejo grande', qty: 1 },
    { name: 'Cajonera', qty: 1 },
  ],
  sala: [
    { name: 'Sofá', qty: 1 },
    { name: 'Cojines', qty: 2 },
    { name: 'Mesa de centro', qty: 1 },
    { name: 'Mesas laterales', qty: 2 },
  ],
  'sofa-cama': [
    { name: 'Sofá cama', qty: 1 },
    { name: 'Cojines', qty: 2 },
    { name: 'Funda', qty: 1 },
  ],
  comedor: [
    { name: 'Mesa', qty: 1 },
    { name: 'Sillas', qty: 4 },
  ],
  'sillas-comedor': [{ name: 'Silla', qty: 1 }],
  oficina: [
    { name: 'Escritorio', qty: 1 },
    { name: 'Silla de oficina', qty: 1 },
    { name: 'Cajonera', qty: 1 },
  ],
  almacenamiento: [
    { name: 'Estructura', qty: 1 },
    { name: 'Puertas', qty: 2 },
    { name: 'Herrajes', qty: 1 },
  ],
};

const DEFAULT_PART: ProductPart = { name: '', qty: 1 };

interface ProductFormValues {
  sku: string;
  name: string;
  model: string;
  color: string;
  size: string;
  category: string;
  shape_3d: string;
  width_cm: number;
  height_cm: number;
  depth_cm: number;
  material: string;
  color_hex: string;
  zone: string;
  clave_prod_serv?: string;
  clave_unidad?: string;
  image_url: string;
  cost: number;
  price_cash: number;
  price_credit: number;
  min_stock: number;
}

interface AdjustFormValues {
  id: string;
  qty: number;
  reason: string;
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 680 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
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

export function ProductsPage() {
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const isAdmin = userRole === 'admin';
  const canAdjust = isAdmin || userRole === 'bodega';

  const [tab, setTab] = useState('catalog');
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const debouncedSearch = useDebounce(search, 250);

  const { data: products = [], isLoading, isError, error, refetch } = useProducts(debouncedSearch || undefined);
  const { data: movements = [], isLoading: loadingMovements } = useMovements(canAdjust);
  const { data: branches = [] } = useBranches();
  const createBranch = useCreateBranch();
  const transferStock = useTransferStock();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const analyzePhoto = useAnalyzeFurniturePhoto();
  const adjustStock = useAdjustStock();

  const [showProductModal, setShowProductModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [transferProdId, setTransferProdId] = useState('');
  const [transferFrom, setTransferFrom] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [transferQty, setTransferQty] = useState(1);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [preview3DProduct, setPreview3DProduct] = useState<ProductRecord | null>(null);
  const [parts, setParts] = useState<ProductPart[]>([]);

  const productForm = useForm<ProductFormValues>();
  const adjustForm = useForm<AdjustFormValues>();
  const watchedPhoto = productForm.watch('image_url');
  const watchedCategory = productForm.watch('category');

  useEffect(() => {
    if (!editingProduct) setParts((PARTS_PRESETS[watchedCategory ?? ''] ?? []).map((p) => ({ ...p })));
  }, [watchedCategory, editingProduct]);

  const isLowStock = (p: ProductRecord) =>
    p.low_stock ?? (Number(p.min_stock || 0) > 0 && Number(p.available ?? 0) <= Number(p.min_stock || 0));

  const filtered = useMemo(() => {
    if (!lowOnly) return products;
    return products.filter(isLowStock);
  }, [products, lowOnly]);

  const openNewModal = () => {
    setEditingProduct(null);
    productForm.reset({
      sku: '',
      name: '',
      model: '',
      color: '',
      size: '',
      category: 'sala',
      shape_3d: 'sofa',
      width_cm: 200,
      height_cm: 85,
      depth_cm: 90,
      material: '',
      color_hex: '#b4532a',
      zone: 'Piso A · Salas',
      clave_prod_serv: '56101500',
      clave_unidad: 'H87',
      image_url: '',
      cost: 0,
      price_cash: 0,
      price_credit: 0,
      min_stock: 2,
    });
    setParts((PARTS_PRESETS.sala ?? []).map((p) => ({ ...p })));
    setShowProductModal(true);
  };

  const openEditModal = (p: ProductRecord) => {
    setEditingProduct(p);
    productForm.reset({
      sku: p.sku,
      name: p.name,
      model: p.model ?? '',
      color: p.color ?? '',
      size: p.size ?? '',
      category: p.category ?? 'sala',
      shape_3d: p.shape_3d ?? 'sofa',
      width_cm: p.width_cm ?? 180,
      height_cm: p.height_cm ?? 85,
      depth_cm: p.depth_cm ?? 90,
      material: p.material ?? '',
      color_hex: p.color_hex ?? '#b4532a',
      zone: p.zone ?? '',
      clave_prod_serv: p.clave_prod_serv ?? '56101500',
      clave_unidad: p.clave_unidad ?? 'H87',
      image_url: p.image_url ?? '',
      cost: p.cost ?? 0,
      price_cash: p.price_cash,
      price_credit: p.price_credit,
      min_stock: p.min_stock,
    });
    setParts(p.parts?.length ? p.parts.map((x) => ({ ...x })) : (PARTS_PRESETS[p.category ?? ''] ?? []).map((x) => ({ ...x })));
    setShowProductModal(true);
  };

  const openAdjustModal = (product?: ProductRecord) => {
    adjustForm.reset({
      id: product ? String(product.id) : '',
      qty: 1,
      reason: '',
    });
    setShowAdjustModal(true);
  };

  const handleSaveProduct = productForm.handleSubmit(async (values) => {
    try {
      const payload = {
        ...values,
        width_cm: Number(values.width_cm || 0) || null,
        height_cm: Number(values.height_cm || 0) || null,
        depth_cm: Number(values.depth_cm || 0) || null,
        cost: Number(values.cost || 0),
        price_cash: Number(values.price_cash),
        price_credit: Number(values.price_credit),
        min_stock: Number(values.min_stock || 0),
        parts: parts
          .filter((p) => p.name.trim())
          .map((p) => ({ name: p.name.trim().slice(0, 80), qty: Math.max(1, Math.floor(Number(p.qty) || 1)) })),
      };
      if (editingProduct) {
        await updateProduct.mutateAsync({ id: editingProduct.id, ...payload });
        toastHelpers.success('Producto actualizado');
      } else {
        await createProduct.mutateAsync(payload);
        toastHelpers.success('Producto agregado al catálogo');
      }
      setShowProductModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el producto');
    }
  });

  const handleAdjustStock = adjustForm.handleSubmit(async (values) => {
    try {
      await adjustStock.mutateAsync({
        id: Number(values.id),
        qty: Number(values.qty),
        reason: values.reason,
      });
      toastHelpers.success('Existencia ajustada');
      setShowAdjustModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo ajustar el stock');
    }
  });

  const handleAnalyzeWithAI = async () => {
    const image = productForm.getValues('image_url');
    if (!image) {
      toastHelpers.error('Sube una foto primero para analizarla');
      return;
    }
    try {
      let spec;
      try {
        spec = await analyzePhoto.mutateAsync({ image_url: image, name: productForm.getValues('name') });
      } catch {
        spec = await analyzePhotoLocally(image, { hintName: productForm.getValues('name') });
      }
      productForm.setValue('shape_3d', spec.shape_3d);
      productForm.setValue('width_cm', spec.width_cm);
      productForm.setValue('height_cm', spec.height_cm);
      productForm.setValue('depth_cm', spec.depth_cm);
      productForm.setValue('color_hex', spec.color_hex);
      productForm.setValue('material', spec.material);
      productForm.setValue('category', spec.category);
      if (!productForm.getValues('name')) productForm.setValue('name', spec.name);
      toastHelpers.success(`Modelo 3D detectado (${spec.shape_3d} · ${spec.width_cm}×${spec.height_cm}×${spec.depth_cm} cm, ${spec.parts.length} piezas)`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo analizar la foto');
    }
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhoto(file);
      productForm.setValue('image_url', dataUrl);
    } catch {
      toastHelpers.error('No se pudo cargar la foto');
    }
  };

  const handleExport = () => {
    downloadCsv(
      `inventario-${todayMatamorosIso()}.csv`,
      ['Clave', 'Nombre', 'Modelo', 'Color', 'Medidas cm', 'Zona', 'Contado', 'Crédito', 'Existencia', 'Apartado', 'Disponible'],
      filtered.map((p) => [
        p.sku,
        p.name,
        p.model ?? '',
        p.color ?? '',
        p.width_cm && p.height_cm && p.depth_cm ? `${p.width_cm}x${p.height_cm}x${p.depth_cm}` : p.size ?? '',
        p.zone ?? '',
        p.price_cash,
        p.price_credit,
        p.stock,
        p.reserved,
        p.available,
      ]),
      {
        title: 'Inventario de muebles',
        subtitle: `${filtered.length} artículos · Valor de inventario: ${mxn(filtered.reduce((sum, p) => sum + Number(p.stock || 0) * Number(p.price_cash || 0), 0))}`,
        summary: [
          `ARTÍCULOS: ${filtered.length}`,
          `UNIDADES EN STOCK: ${filtered.reduce((sum, p) => sum + Number(p.stock || 0), 0)}`,
          `BAJO MÍNIMO: ${filtered.filter((p) => isLowStock(p)).length}`,
        ],
      },
    );
  };

  const productColumns: Column<ProductRecord>[] = [
    { key: 'sku', header: 'Clave', sortable: true, cell: (r) => <span className="font-mono text-xs font-semibold">{r.sku}</span> },
    {
      key: 'name',
      header: 'Producto',
      sortable: true,
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          {r.image_url ? (
            <img src={r.image_url} alt={r.name} className="h-9 w-9 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700 flex-shrink-0" />
          ) : (
            <div className="h-9 w-9 rounded-lg bg-primary-50 dark:bg-primary-900/20 flex items-center justify-center flex-shrink-0">
              <Box className="h-4 w-4 text-primary-700 dark:text-primary-300" />
            </div>
          )}
          <div>
            <p className="font-medium text-neutral-900 dark:text-neutral-100">{r.name}</p>
            <p className="text-xs text-neutral-500">
              {[
                r.model,
                r.color,
                r.width_cm && r.height_cm && r.depth_cm ? `${r.width_cm}×${r.height_cm}×${r.depth_cm} cm` : r.size,
              ]
                .filter(Boolean)
                .join(' · ') || 'Estándar'}
            </p>
            {r.parts && r.parts.length > 0 && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-primary-700 dark:text-primary-300">
                <Layers className="h-3 w-3" /> {r.parts.length} piezas · {r.parts.map((p) => p.name).join(', ')}
              </p>
            )}
            {movements.find((m) => m.product_id === r.id && m.return_reason) && (
              <div className="mt-1 flex items-center gap-1.5">
                <Badge variant="error" size="sm">
                  Devuelta: {movements.find((m) => m.product_id === r.id && m.return_reason)?.return_reason}
                </Badge>
                {movements.find((m) => m.product_id === r.id && m.proof_photo)?.proof_photo && (
                  <img
                    src={movements.find((m) => m.product_id === r.id && m.proof_photo)?.proof_photo ?? undefined}
                    alt="Foto de evidencia"
                    className="h-7 w-7 rounded object-cover border border-neutral-300"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'cost',
            header: 'Costo',
            align: 'right' as const,
            cell: (r: ProductRecord) => <span className="tabular-nums text-neutral-500">{mxn(r.cost)}</span>,
          },
        ]
      : []),
    { key: 'price_cash', header: 'Contado', align: 'right', sortable: true, cell: (r) => <span className="tabular-nums">{mxn(r.price_cash)}</span> },
    { key: 'price_credit', header: 'Crédito', align: 'right', sortable: true, cell: (r) => <span className="tabular-nums font-medium">{mxn(r.price_credit)}</span> },
    {
      key: 'stock',
      header: 'Existencia',
      align: 'center',
      sortable: true,
      cell: (r) => (
        <div className="inline-flex flex-col items-center gap-1">
          <Badge variant={r.available <= 0 ? 'error' : isLowStock(r) ? 'warning' : 'success'} size="sm">
            {r.stock}
          </Badge>
          {r.stock_by_branch && Object.keys(r.stock_by_branch).length > 0 && (
            <span className="text-[10px] text-neutral-500 whitespace-nowrap">
              {Object.entries(r.stock_by_branch)
                .map(([bid, q]) => {
                  const bname = branches.find((b) => String(b.id) === bid)?.name?.split(' ')[0] ?? `#${bid}`;
                  return `${bname}:${q}`;
                })
                .join(' · ')}
            </span>
          )}
        </div>
      ),
    },
    { key: 'reserved', header: 'Apartado', align: 'center', cell: (r) => <span className="tabular-nums">{r.reserved}</span> },
    { key: 'available', header: 'Disponible', align: 'center', cell: (r) => <span className="tabular-nums font-semibold">{r.available}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => setPreview3DProduct(r)} title="Ver modelo 3D y medidas" aria-label={`Ver 3D de ${r.name}`}>
            <Box className="h-4 w-4 text-primary-700 dark:text-primary-300" />
          </Button>
          {canAdjust && (
            <Button type="button" variant="ghost" size="sm" onClick={() => openAdjustModal(r)} title="Ajustar stock" aria-label={`Ajustar stock de ${r.name}`}>
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          )}
          {isAdmin && (
            <Button type="button" variant="ghost" size="sm" onClick={() => openEditModal(r)} title="Editar producto" aria-label={`Editar ${r.name}`}>
              <Edit className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const movementColumns: Column<StockMovement>[] = [
    { key: 'created_at', header: 'Fecha', cell: (r) => dayTime(r.created_at) },
    {
      key: 'product',
      header: 'Producto',
      cell: (r) => (
        <div>
          <p className="font-medium">{r.product ?? '—'}</p>
          <p className="text-xs font-mono text-neutral-500">{r.sku}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Cantidad',
      align: 'center',
      cell: (r) => (
        <Badge variant={r.qty >= 0 ? 'success' : 'error'} size="sm">
          {r.qty > 0 ? `+${r.qty}` : r.qty}
        </Badge>
      ),
    },
    {
      key: 'reason',
      header: 'Motivo / Devolución',
      cell: (r) => (
        <div className="space-y-1">
          <p className={r.return_reason ? 'font-semibold text-red-700' : ''}>
            {r.return_reason ? `Devuelta: ${r.return_reason}` : r.reason}
          </p>
          {r.condition && <Badge variant={r.condition === 'vendible' ? 'success' : 'error'} size="sm">{r.condition}</Badge>}
          {r.proof_photo && (
            <a href={r.proof_photo} target="_blank" rel="noreferrer" className="inline-block">
              <img src={r.proof_photo} alt="Foto de evidencia" className="h-10 w-10 rounded object-cover border border-neutral-300" />
            </a>
          )}
        </div>
      ),
    },
    { key: 'ref', header: 'Referencia', cell: (r) => r.ref ?? '—' },
    { key: 'user_name', header: 'Usuario', cell: (r) => r.user_name ?? '—' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario y catálogo"
        description="Control de precios, existencias, medidas 3D, fotos y movimientos de almacén"
        actions={
          <div className="flex flex-wrap gap-2">
            {canAdjust && (
              <>
                <Button type="button" variant="outline" leftIcon={<Building2 className="h-4 w-4" />} onClick={() => setShowBranchModal(true)}>
                  Sucursales ({branches.length || 1})
                </Button>
                <Button type="button" variant="outline" leftIcon={<Package className="h-4 w-4" />} onClick={() => openAdjustModal()}>
                  Ajustar stock
                </Button>
              </>
            )}
            {isAdmin && (
              <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewModal}>
                Nuevo producto
              </Button>
            )}
          </div>
        }
      />

      {isError && (
        <QueryErrorState title="No se pudo cargar el inventario" error={error} onRetry={() => void refetch()} />
      )}

      <Tabs defaultValue="catalog" value={tab} onChange={setTab}>
        <TabsList>
          <TabsTrigger value="catalog" className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            Productos
          </TabsTrigger>
          {canAdjust && (
            <TabsTrigger value="movements" className="flex items-center gap-2">
              <History className="h-4 w-4" />
              Movimientos de bodega
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="catalog">
          <Card>
            <CardContent>
              <SearchFilterBar
                search={search}
                onSearchChange={setSearch}
                placeholder="Buscar por clave o nombre..."
                resultCount={filtered.length}
                filters={
                  <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={lowOnly}
                      onChange={(e) => setLowOnly(e.target.checked)}
                      className="h-3.5 w-3.5 text-primary-700 rounded"
                    />
                    Solo existencia baja
                  </label>
                }
                actions={
                  <Button type="button" variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport} disabled={filtered.length === 0}>
                    Exportar Excel
                  </Button>
                }
              />

              <Table
                columns={productColumns}
                data={filtered}
                keyExtractor={(r) => String(r.id)}
                loading={isLoading}
                sortable
                emptyMessage="Sin productos en inventario"
              />
            </CardContent>
          </Card>
        </TabsContent>

        {canAdjust && (
          <TabsContent value="movements">
            <Card>
              <CardContent>
                <Table
                  columns={movementColumns}
                  data={movements}
                  keyExtractor={(r) => String(r.id)}
                  loading={loadingMovements}
                  emptyMessage="No hay movimientos de inventario registrados"
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Modal crear/editar producto con medidas 3D y foto */}
      <Modal
        isOpen={showProductModal}
        onClose={() => setShowProductModal(false)}
        title={editingProduct ? `Editar producto: ${editingProduct.sku}` : 'Nuevo producto'}
        size="xl"
      >
        <form onSubmit={(e) => void handleSaveProduct(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={productForm.control} name="sku" label="Clave (SKU)" required />
            <FormField control={productForm.control} name="name" label="Nombre" required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField control={productForm.control} name="model" label="Modelo" />
            <FormField control={productForm.control} name="color" label="Color" />
            <FormField control={productForm.control} name="material" label="Material" placeholder="Ej. Roble, Lino" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <FormField control={productForm.control} name="cost" label="Costo ($)" type="number" step={0.01} min={0} />
            <FormField control={productForm.control} name="price_cash" label="Precio contado" type="number" step={0.01} min={0} required />
            <FormField control={productForm.control} name="price_credit" label="Precio crédito" type="number" step={0.01} min={0} required />
            <FormField control={productForm.control} name="min_stock" label="Stock mínimo" type="number" min={0} />
          </div>

          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
              Ficha 3D, medidas reales y foto del mueble
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={productForm.control}
                name="category"
                label="Categoría"
                type="select"
                options={[
                  { value: 'sala', label: 'Sala' },
                  { value: 'comedor', label: 'Comedor' },
                  { value: 'recamara', label: 'Recámara' },
                  { value: 'oficina', label: 'Oficina' },
                  { value: 'sillas-comedor', label: 'Sillas de comedor' },
                  { value: 'sofa-cama', label: 'Sofá cama' },
                  { value: 'almacenamiento', label: 'Almacenamiento' },
                  { value: 'otro', label: 'Otro' },
                ]}
              />
              <FormField
                control={productForm.control}
                name="shape_3d"
                label="Modelo 3D"
                type="select"
                options={[
                  { value: 'sofa', label: 'Sofá' },
                  { value: 'mesa', label: 'Mesa / Comedor' },
                  { value: 'cama', label: 'Cama' },
                  { value: 'escritorio', label: 'Escritorio' },
                  { value: 'estante', label: 'Librero / Estante' },
                  { value: 'silla', label: 'Sillón' },
                  { value: 'ropero', label: 'Ropero / Clóset' },
                  { value: 'caja', label: 'Módulo general' },
                ]}
              />
              <FormField control={productForm.control} name="zone" label="Zona en bodega" placeholder="Ej. Piso A · Salas" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={productForm.control} name="clave_prod_serv" label="ClaveProdServ SAT (CFDI)" placeholder="56101500" />
              <FormField control={productForm.control} name="clave_unidad" label="ClaveUnidad SAT (CFDI)" placeholder="H87" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <FormField control={productForm.control} name="width_cm" label="Ancho (cm)" type="number" min={1} />
              <FormField control={productForm.control} name="height_cm" label="Alto (cm)" type="number" min={1} />
              <FormField control={productForm.control} name="depth_cm" label="Fondo (cm)" type="number" min={1} />
              <div>
                <label htmlFor="color-hex-input" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Color en 3D
                </label>
                <input
                  id="color-hex-input"
                  type="color"
                  {...productForm.register('color_hex')}
                  className="h-9 w-full rounded-md border border-neutral-300 dark:border-neutral-700 bg-white p-1 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-7">
                <FormField control={productForm.control} name="image_url" label="URL o foto del mueble" placeholder="https://... o sube una foto" />
              </div>
              <div className="sm:col-span-3 flex gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 cursor-pointer">
                  <Upload className="h-4 w-4 text-primary-700" />
                  <span>Subir foto</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoFile(e)} />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={analyzePhoto.isPending}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => void handleAnalyzeWithAI()}
                >
                  IA
                </Button>
              </div>
              {watchedPhoto && (
                <div className="sm:col-span-2 flex justify-end">
                  <img src={watchedPhoto} alt="Vista previa" className="h-12 w-16 object-cover rounded-lg border border-neutral-300" />
                </div>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" /> Desglose por piezas (checklist de entrega)
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Separa el mueble en sus partes: piecera, buros, respaldo, vanity, espejo grande, cajonera, etc.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setParts((PARTS_PRESETS[watchedCategory ?? ''] ?? []).map((p) => ({ ...p })))}
                >
                  Cargar plantilla
                </Button>
                <Button type="button" size="xs" onClick={() => setParts((prev) => [...prev, { ...DEFAULT_PART }])} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  Agregar pieza
                </Button>
              </div>
            </div>
            {parts.length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">Sin piezas definidas; se usará el nombre del mueble en el checklist.</p>
            ) : (
              <ul className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {parts.map((part, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Nombre de pieza ${idx + 1}`}
                      value={part.name}
                      onChange={(e) => setParts((prev) => prev.map((p, i) => (i === idx ? { ...p, name: e.target.value } : p)))}
                      placeholder="Ej. Piecera, Buros, Espejo grande"
                      className="flex-1 px-2.5 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                    />
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={`Cantidad de ${part.name || `pieza ${idx + 1}`}`}
                      value={part.qty}
                      onChange={(e) => setParts((prev) => prev.map((p, i) => (i === idx ? { ...p, qty: Math.max(1, Number(e.target.value) || 1) } : p)))}
                      className="w-16 px-2 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 text-center tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label={`Eliminar pieza ${part.name || idx + 1}`}
                      onClick={() => setParts((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-neutral-400 hover:text-error-DEFAULT rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowProductModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={createProduct.isPending || updateProduct.isPending}>
              Guardar producto
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal ajuste stock */}
      <Modal isOpen={showAdjustModal} onClose={() => setShowAdjustModal(false)} title="Ajuste de inventario" size="md">
        <form onSubmit={(e) => void handleAdjustStock(e)} className="space-y-4">
          <FormField
            control={adjustForm.control}
            name="id"
            label="Producto"
            type="select"
            placeholder="Selecciona el producto"
            options={products.map((p) => ({ value: String(p.id), label: `${p.sku} · ${p.name} (actual: ${p.stock})` }))}
            required
          />
          <FormField
            control={adjustForm.control}
            name="qty"
            label="Cantidad (+ entrada / − salida)"
            type="number"
            helperText="Usa números positivos para sumar o negativos para descontar por merma/conteo."
            required
          />
          <FormField control={adjustForm.control} name="reason" label="Motivo del ajuste" placeholder="Ej. Carga inicial, conteo físico, merma" required />
          <div className="flex justify-end gap-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowAdjustModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={adjustStock.isPending}>
              Aplicar ajuste
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Sucursales y Traspasos */}
      <Modal isOpen={showBranchModal} onClose={() => setShowBranchModal(false)} title="Sucursales y traspasos de bodega" size="md">
        <div className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Sucursales registradas</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {branches.map((br) => (
                <Badge key={br.id} variant={br.is_default ? 'info' : 'neutral'} size="sm">
                  #{br.id} · {br.name}
                </Badge>
              ))}
            </div>
            {isAdmin && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBranchName.trim()) return;
                  void createBranch
                    .mutateAsync({ name: newBranchName.trim() })
                    .then(() => {
                      toastHelpers.success('Sucursal agregada');
                      setNewBranchName('');
                    })
                    .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error'));
                }}
              >
                <input
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="Nueva sucursal (ej. Sucursal Poniente)"
                  className="flex-1 px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                />
                <Button type="submit" size="sm" loading={createBranch.isPending}>Crear</Button>
              </form>
            )}
          </div>

          <form
            className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!transferProdId || !transferFrom || !transferTo) return;
              void transferStock
                .mutateAsync({
                  id: Number(transferProdId),
                  from_branch_id: Number(transferFrom),
                  to_branch_id: Number(transferTo),
                  qty: transferQty,
                })
                .then(() => {
                  toastHelpers.success('Traspaso entre sucursales aplicado');
                  setShowBranchModal(false);
                })
                .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo traspasar'));
            }}
          >
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">Mover existencia entre sucursales</p>
            <select
              value={transferProdId}
              onChange={(e) => setTransferProdId(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            >
              <option value="">Selecciona mueble...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.sku} · {p.name} (Total: {p.stock})</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select value={transferFrom} onChange={(e) => setTransferFrom(e.target.value)} required className="px-2.5 py-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900">
                <option value="">Origen...</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select value={transferTo} onChange={(e) => setTransferTo(e.target.value)} required className="px-2.5 py-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900">
                <option value="">Destino...</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <input type="number" min={1} value={transferQty} onChange={(e) => setTransferQty(Math.max(1, Number(e.target.value) || 1))} className="px-2.5 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowBranchModal(false)}>Cerrar</Button>
              <Button type="submit" loading={transferStock.isPending}>Transferir piezas</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Modal Visor 3D rápido */}
      <Modal
        isOpen={Boolean(preview3DProduct)}
        onClose={() => setPreview3DProduct(null)}
        title={preview3DProduct ? `${preview3DProduct.name} · Modelo 3D y Medidas` : 'Vista 3D'}
        size="xl"
      >
        {preview3DProduct && <Furniture3DViewer product={preview3DProduct} heightClassName="h-[460px]" />}
      </Modal>
    </div>
  );
}

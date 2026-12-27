import { useMemo, useState } from 'react';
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
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { Furniture3DViewerEnhanced } from '@components/three/Furniture3DViewerEnhanced';
import {
  useAdjustStock,
  useCreateProduct,
  useMovements,
  useProducts,
  useUpdateProduct,
} from '@hooks/useApi';
import { useDebounce } from '@hooks/useDebounce';
import { useAuth } from '@lib/auth';
import { dayTime, downloadCsv, mxn } from '@lib/utils/format';
import type { ProductRecord, StockMovement } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { Plus, Package, Edit, Download, ArrowUpDown, History, Box, Upload } from 'lucide-react';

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

const SHAPE_OPTIONS = [
  { value: 'sofa', label: 'Sofá' },
  { value: 'sectional', label: 'Seccional' },
  { value: 'loveseat', label: 'Loveseat (2 plazas)' },
  { value: 'chaise', label: 'Chaise Longue' },
  { value: 'mesa', label: 'Mesa genérica' },
  { value: 'mesa-centro', label: 'Mesa de centro' },
  { value: 'mesa-lateral', label: 'Mesa lateral/noche' },
  { value: 'mesa-comedor', label: 'Mesa de comedor' },
  { value: 'mesa-escritorio', label: 'Mesa escritorio' },
  { value: 'cama', label: 'Cama' },
  { value: 'cama-matrimonial', label: 'Cama matrimonial' },
  { value: 'cama-individual', label: 'Cama individual' },
  { value: 'cama-litera', label: 'Cama litera' },
  { value: 'cama-nido', label: 'Cama nido' },
  { value: 'escritorio', label: 'Escritorio' },
  { value: 'escritorio-esquina', label: 'Escritorio esquina (L)' },
  { value: 'escritorio-altura', label: 'Escritorio altura ajustable' },
  { value: 'estante', label: 'Estante / Librero' },
  { value: 'librero', label: 'Librero alto' },
  { value: 'repisa', label: 'Repisa flotante' },
  { value: 'cubiera', label: 'Cubiera / Cubículos' },
  { value: 'silla', label: 'Silla' },
  { value: 'silla-comedor', label: 'Silla comedor' },
  { value: 'silla-oficina', label: 'Silla oficina' },
  { value: 'butaca', label: 'Butaca' },
  { value: 'reclinable', label: 'Reclinable' },
  { value: 'ottomano', label: 'Ottomano / Puff' },
  { value: 'banco', label: 'Banco' },
  { value: 'ropero', label: 'Ropero / Clóset' },
  { value: 'ropero-corredizo', label: 'Ropero corredizo' },
  { value: 'vestidor', label: 'Vestidor' },
  { value: 'comoda', label: 'Cómoda' },
  { value: 'tocador', label: 'Tocador' },
  { value: 'tv-mueble', label: 'Mueble TV' },
  { value: 'aparador', label: 'Aparador' },
  { value: 'consola', label: 'Consola / Recibidor' },
  { value: 'zapatero', label: 'Zapatero' },
  { value: 'caja', label: 'Módulo / Caja general' },
];

const CATEGORY_OPTIONS = [
  { value: 'sala', label: 'Sala' },
  { value: 'comedor', label: 'Comedor' },
  { value: 'recamara', label: 'Recámara' },
  { value: 'oficina', label: 'Oficina' },
  { value: 'almacenamiento', label: 'Almacenamiento' },
  { value: 'otro', label: 'Otro' },
];

export function ProductsPageEnhanced() {
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const isAdmin = userRole === 'admin';
  const canAdjust = isAdmin || userRole === 'bodega';

  const [tab, setTab] = useState('catalog');
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const debouncedSearch = useDebounce(search, 250);

  const { data: products = [], isLoading } = useProducts(debouncedSearch || undefined);
  const { data: movements = [], isLoading: loadingMovements } = useMovements(canAdjust && tab === 'movements');
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const adjustStock = useAdjustStock();

  const [showProductModal, setShowProductModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [preview3DProduct, setPreview3DProduct] = useState<ProductRecord | null>(null);

  const productForm = useForm<ProductFormValues>();
  const adjustForm = useForm<AdjustFormValues>();
  const watchedPhoto = productForm.watch('image_url');

  const filtered = useMemo(() => {
    if (!lowOnly) return products;
    return products.filter((p) => p.stock < p.min_stock);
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
      image_url: '',
      cost: 0,
      price_cash: 0,
      price_credit: 0,
      min_stock: 2,
    });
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
      image_url: p.image_url ?? '',
      cost: p.cost ?? 0,
      price_cash: p.price_cash,
      price_credit: p.price_credit,
      min_stock: p.min_stock,
    });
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
      `inventario-${new Date().toISOString().slice(0, 10)}.csv`,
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
      ])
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
        <Badge variant={r.stock === 0 ? 'error' : r.stock < r.min_stock ? 'warning' : 'success'} size="sm">
          {r.stock}
        </Badge>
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
    { key: 'reason', header: 'Motivo', accessor: 'reason' },
    { key: 'ref', header: 'Referencia', cell: (r) => r.ref ?? '—' },
    { key: 'user_name', header: 'Usuario', cell: (r) => r.user_name ?? '—' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario y catálogo Pro"
        description="Control de precios, existencias, medidas 3D avanzadas, fotos y movimientos de almacén"
        actions={
          <div className="flex flex-wrap gap-2">
            {canAdjust && (
              <Button type="button" variant="outline" leftIcon={<Package className="h-4 w-4" />} onClick={() => openAdjustModal()}>
                Ajustar stock
              </Button>
            )}
            {isAdmin && (
              <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewModal}>
                Nuevo producto
              </Button>
            )}
          </div>
        }
      />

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
                    Exportar CSV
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
            <FormField control={productForm.control} name="material" label="Material" placeholder="Ej. Roble, Lino, Cuero" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <FormField control={productForm.control} name="cost" label="Costo ($)" type="number" step={0.01} min={0} />
            <FormField control={productForm.control} name="price_cash" label="Precio contado" type="number" step={0.01} min={0} required />
            <FormField control={productForm.control} name="price_credit" label="Precio crédito" type="number" step={0.01} min={0} required />
            <FormField control={productForm.control} name="min_stock" label="Stock mínimo" type="number" min={0} />
          </div>

          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                Ficha 3D, medidas reales y foto del mueble
              </p>
              <div className="flex items-center gap-2">
                <Button type="button" size="xs" variant="ghost" leftIcon={<Box className="h-3 w-3" />} onClick={() => undefined} title="Auto-detectar forma 3D">
                  Auto-detectar
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={productForm.control}
                name="category"
                label="Categoría"
                type="select"
                options={CATEGORY_OPTIONS}
              />
              <FormField
                control={productForm.control}
                name="shape_3d"
                label="Modelo 3D"
                type="select"
                options={SHAPE_OPTIONS}
              />
              <FormField control={productForm.control} name="zone" label="Zona en bodega" placeholder="Ej. Piso A · Salas" />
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
              <div className="sm:col-span-3">
                <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 cursor-pointer">
                  <Upload className="h-4 w-4 text-primary-700" />
                  <span>Subir foto</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoFile(e)} />
                </label>
              </div>
              {watchedPhoto && (
                <div className="sm:col-span-2 flex justify-end">
                  <img src={watchedPhoto} alt="Vista previa" className="h-12 w-16 object-cover rounded-lg border border-neutral-300" />
                </div>
              )}
            </div>

            {/* Live 3D Preview in modal */}
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <p className="text-xs font-medium text-neutral-500 mb-2">Vista previa 3D en vivo</p>
              <div className="aspect-video rounded-xl bg-neutral-100 dark:bg-neutral-800 overflow-hidden border border-neutral-200 dark:border-neutral-700">
                <Furniture3DViewerEnhanced
                  product={{
                    id: 0,
                    name: productForm.watch('name') || 'Nuevo producto',
                    shape_3d: productForm.watch('shape_3d') || 'sofa',
                    category: productForm.watch('category') || 'sala',
                    color_hex: productForm.watch('color_hex') || '#b4532a',
                    width_cm: productForm.watch('width_cm') || 200,
                    height_cm: productForm.watch('height_cm') || 85,
                    depth_cm: productForm.watch('depth_cm') || 90,
                    image_url: productForm.watch('image_url') || undefined,
                  }}
                  heightClassName="h-full"
                  showControls={false}
                  enableAnimations={false}
                  enableExplodedView={false}
                  initialDetailLevel="medium"
                />
              </div>
            </div>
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

      {/* Modal Visor 3D rápido mejorado */}
      <Modal
        isOpen={Boolean(preview3DProduct)}
        onClose={() => setPreview3DProduct(null)}
        title={preview3DProduct ? `${preview3DProduct.name} · Modelo 3D Pro y Medidas` : 'Vista 3D Pro'}
        size="xl"
      >
        {preview3DProduct && <Furniture3DViewerEnhanced product={preview3DProduct} heightClassName="h-[520px]" showControls={true} enableAnimations={true} enableExplodedView={true} initialDetailLevel="high" />}
      </Modal>
    </div>
  );
}

export default ProductsPageEnhanced;
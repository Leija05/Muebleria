import { useCallback, useMemo, useRef, useState } from 'react';
import { PageHeader } from '@components/layout';
import { Button, Card, CardContent, CardHeader, Tabs, TabsContent, TabsList, TabsTrigger, toastHelpers } from '@components/ui';
import { Furniture3DViewer, analyzePhotoLocally } from '@components/three';
import { RoomPlanner3D, type PlacedRoomItem } from '@components/three/RoomPlanner3D';
import {
  useAIAssistant,
  useAIDescribeProduct,
  useAnalyzeFurniturePhoto,
  useAIRoomLayout,
  useCreateProduct,
  useProducts,
} from '@hooks/useApi';
import { api } from '@lib/api';
import { compressImageToDataUrl } from '@lib/utils/format';
import type { FurnitureSpec3D, ProductRecord } from '@lib/types';
import {
  Camera, Sparkles, Upload, Wand2, Bot, Copy, Send, Box, LayoutGrid, X,
  CheckCircle2, Loader2, MessageSquare, FileText, Ruler, Palette,
} from 'lucide-react';

interface PendingAction {
  type: string;
  label: string;
  summary: string;
  confirm_message: string;
  action_token: string;
  payload: Record<string, unknown>;
}

interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
  pendingAction?: PendingAction;
  confirmed?: boolean;
  template?: string;
}

export function AIStudioPage() {
  const [tab, setTab] = useState('foto');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [spec, setSpec] = useState<FurnitureSpec3D | null>(null);
  const [detectedItems, setDetectedItems] = useState<FurnitureSpec3D[]>([]);
  const [selectedItemIdx, setSelectedItemIdx] = useState<number>(0);
  const [savingAll, setSavingAll] = useState(false);
  const [sku, setSku] = useState('');
  const [modelName, setModelName] = useState('');
  const [priceCash, setPriceCash] = useState('');
  const [priceCredit, setPriceCredit] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const analyze = useAnalyzeFurniturePhoto();
  const createProduct = useCreateProduct();
  const assistant = useAIAssistant();
  const describe = useAIDescribeProduct();
  const roomLayout = useAIRoomLayout();
  const { data: products = [] } = useProducts();

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'ai', text: '¡Hola! Soy tu asistente de Nova Furniture. Pregúntame sobre ventas de hoy, cobros, stock bajo o entregas pendientes.' },
  ]);
  const [question, setQuestion] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [contentResult, setContentResult] = useState<{
    title: string; description: string; whatsapp: string; features: string[]; tips: string;
  } | null>(null);
  const [roomW, setRoomW] = useState(4.5);
  const [roomD, setRoomD] = useState(4);
  const [placed, setPlaced] = useState<PlacedRoomItem[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const handleFiles = useCallback(async (files?: FileList | File[] | null) => {
    const images = Array.from(files ?? []).filter((file) => file.type.startsWith('image/')).slice(0, 4);
    if (!images.length) return;
    try {
      const urls = await Promise.all(images.map((f) => compressImageToDataUrl(f, 800, 0.78)));
      if (!urls.length) return;
      setPhotoUrls((current) => [...current, ...urls].slice(0, 4));
      setPhotoUrl((current) => current || (urls[0] ?? ''));
      setSpec(null);
      setDetectedItems([]);
      setSelectedItemIdx(0);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo leer la imagen');
    }
  }, []);

  const applySelectedSpec = useCallback((target: FurnitureSpec3D) => {
    setSpec(target);
    setModelName(target.model ?? '');
    const estCash = Math.max(1200, Math.round((target.width_cm * target.depth_cm * 0.48) / 100) * 100);
    const skuPrefix = target.shape_3d.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || 'MUEBL';
    setSku(`MOD-${skuPrefix}-${Math.floor(100 + Math.random() * 900)}`);
    setPriceCash(String(estCash));
    setPriceCredit(String(Math.round((estCash * 1.16) / 100) * 100));
  }, []);

  const handleAnalyze = async () => {
    if (photoUrls.length < 1) {
      toastHelpers.error('Sube al menos una imagen del mueble');
      return;
    }
    let result: FurnitureSpec3D;
    let sourceLabel = 'IA Vision';
    try {
      result = await analyze.mutateAsync({ image_urls: photoUrls.slice(0, 4) });
    } catch {
      result = await analyzePhotoLocally(photoUrls[0]!);
      sourceLabel = 'Visión Local HD';
    }
    const items = result.detected_items && result.detected_items.length > 0 ? result.detected_items : [result];
    // Keep main composite ensemble first if there are multiple items
    const ensembleList: FurnitureSpec3D[] =
      items.length > 1 && items[0]?.name !== result.name ? [result, ...items] : items;
    setDetectedItems(ensembleList);
    setSelectedItemIdx(0);
    applySelectedSpec(result);
    toastHelpers.success(
      `Modelo 3D reconstruido (${sourceLabel}): ${result.parts.length} piezas · ${ensembleList.length} mueble(s) detectado(s)`
    );
  };

  const previewProduct = useMemo<Partial<ProductRecord>>(() => {
    if (!spec) return {};
    return {
      name: spec.name,
      model: modelName || spec.model,
      category: spec.category,
      shape_3d: spec.shape_3d,
      width_cm: spec.width_cm,
      height_cm: spec.height_cm,
      depth_cm: spec.depth_cm,
      color_hex: spec.color_hex,
      material: spec.material,
      image_url: photoUrl || undefined,
      spec_3d: spec,
    };
  }, [spec, modelName, photoUrl]);

  const handleSaveProduct = async () => {
    if (!spec) return;
    if (!sku.trim()) {
      toastHelpers.error('Ingresa una clave SKU');
      return;
    }
    try {
      await createProduct.mutateAsync({
        sku: sku.trim().toUpperCase(),
        name: spec.name,
        model: modelName.trim() ? modelName.trim() : spec.model,
        category: spec.category,
        shape_3d: spec.shape_3d,
        width_cm: spec.width_cm,
        height_cm: spec.height_cm,
        depth_cm: spec.depth_cm,
        color_hex: spec.color_hex,
        material: spec.material,
        image_url: photoUrl || undefined,
        spec_3d: spec,
        price_cash: Number(priceCash) || 0,
        price_credit: Number(priceCredit) || 0,
        min_stock: 1,
        cost: 0,
      });
      toastHelpers.success('Mueble 3D guardado en el catálogo');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el producto');
    }
  };

  const handleSaveAllDetected = async () => {
    if (detectedItems.length <= 1 || savingAll) return;
    setSavingAll(true);
    let saved = 0;
    try {
      for (let i = 0; i < detectedItems.length; i++) {
        const item = detectedItems[i]!;
        const prefix = item.shape_3d.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || 'MUEBL';
        const itemSku = `IA-${prefix}-${Math.floor(100 + Math.random() * 900)}-${i + 1}`;
        const estCash = Math.max(1200, Math.round((item.width_cm * item.depth_cm * 0.48) / 100) * 100);
        await createProduct.mutateAsync({
          sku: itemSku,
          name: item.name,
          model: item.model ?? undefined,
          category: item.category,
          shape_3d: item.shape_3d,
          width_cm: item.width_cm,
          height_cm: item.height_cm,
          depth_cm: item.depth_cm,
          color_hex: item.color_hex,
          material: item.material,
          image_url: photoUrl || undefined,
          spec_3d: item,
          price_cash: estCash,
          price_credit: Math.round((estCash * 1.16) / 100) * 100,
          min_stock: 1,
          cost: 0,
        });
        saved++;
      }
      toastHelpers.success(`${saved} muebles guardados en el catálogo 3D`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : `Se guardaron ${saved} muebles antes del error`);
    } finally {
      setSavingAll(false);
    }
  };

  const [confirmingAction, setConfirmingAction] = useState(false);

  const ask = async (text?: string) => {
    const q = (text ?? question).trim();
    if (!q || assistant.isPending) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setQuestion('');
    try {
      const res = await assistant.mutateAsync({ question: q });
      let template: string | undefined;
      if (res.provider === 'guia' && res.answer.includes('\n\n')) {
        template = res.answer.split('\n\n').slice(1).join('\n\n').trim();
      }
      setMessages((prev) => [...prev, {
        role: 'ai',
        text: res.answer,
        pendingAction: res.pending_action,
        template,
      }]);
    } catch (err) {
      setMessages((prev) => [...prev, {
        role: 'ai',
        text: err instanceof Error ? err.message : 'No se pudo consultar al asistente',
      }]);
    }
  };

  const confirmAction = async (token: string) => {
    if (confirmingAction) return;
    setConfirmingAction(true);
    try {
      const res = await api.post<{ ok: boolean; message: string }>('/ai/assistant/confirm', {
        confirmed: true,
        action_token: token,
      });
      setMessages((prev) => [
        ...prev.map((m) => (m.pendingAction?.action_token === token ? { ...m, pendingAction: undefined } : m)),
        { role: 'ai', text: res.message, confirmed: true },
      ]);
      toastHelpers.success(res.message);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo aplicar el cambio');
    } finally {
      setConfirmingAction(false);
    }
  };

  const cancelAction = (token: string) => {
    setMessages((prev) => [
      ...prev.map((m) => (m.pendingAction?.action_token === token ? { ...m, pendingAction: undefined } : m)),
      { role: 'ai', text: 'Acción cancelada. No se realizó ningún cambio.' },
    ]);
  };

  const handleDescribe = async (product?: ProductRecord) => {
    const p = product ?? products.find((x) => String(x.id) === selectedProductId);
    if (!p) {
      toastHelpers.error('Selecciona un producto');
      return;
    }
    try {
      const res = await describe.mutateAsync({
        name: p.name,
        category: p.category,
        material: p.material,
        color: p.color,
        width_cm: p.width_cm,
        height_cm: p.height_cm,
        depth_cm: p.depth_cm,
        price_cash: p.price_cash,
        price_credit: p.price_credit,
      });
      setContentResult(res);
      toastHelpers.success('Contenido generado con IA');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar el contenido');
    }
  };

  const handleRoomLayout = async () => {
    try {
      const res = await roomLayout.mutateAsync({ width_m: roomW, depth_m: roomD });
      const byId = new Map(products.map((p) => [p.id, p]));
      setPlaced(res.items
        .map((it) => {
          const product = byId.get(it.product_id);
          return product ? {
            uid: `ai-${it.product_id}-${Math.random().toString(36).slice(2, 6)}`,
            product,
            x: it.x,
            z: it.z,
            rotationDeg: it.rotationDeg,
          } : null;
        })
        .filter((x): x is PlacedRoomItem => x !== null));
      toastHelpers.success(res.explanation || 'Distribución generada');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar la distribución');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estudio de Inteligencia Artificial"
        description="Foto a modelo 3D detallado, asistente de negocio, textos de venta y diseño de espacios"
        actions={
          <span className="inline-flex items-center gap-2 rounded-full bg-primary-100 px-3 py-1.5 text-xs font-semibold text-primary-800 dark:bg-primary-900/40 dark:text-primary-200">
            <Sparkles className="h-3.5 w-3.5" /> IA conectada al negocio
          </span>
        }
      />

      <Tabs defaultValue="foto" value={tab} onChange={setTab}>
        <TabsList>
          <TabsTrigger value="foto"><Camera className="mr-2 inline h-4 w-4" />Foto → Modelo 3D</TabsTrigger>
          <TabsTrigger value="asistente"><Bot className="mr-2 inline h-4 w-4" />Asistente</TabsTrigger>
          <TabsTrigger value="contenido"><FileText className="mr-2 inline h-4 w-4" />Textos y WhatsApp</TabsTrigger>
          <TabsTrigger value="sala"><LayoutGrid className="mr-2 inline h-4 w-4" />Distribución de sala</TabsTrigger>
        </TabsList>

        <TabsContent value="foto" className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Card>
            <CardHeader
              title="1. Captura o sube la foto"
              description="Toma una foto con la cámara o arrastra una imagen del mueble"
              action={<Camera className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                className={`flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                  dragOver ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/40' : 'border-neutral-300 dark:border-neutral-700'
                }`}
              >
                {photoUrls.length ? (
                  <div className="grid w-full grid-cols-2 gap-2">
                    {photoUrls.map((url, index) => (
                      <div key={`${index}-${url.slice(-16)}`} className="relative rounded-xl bg-white p-1 shadow-sm dark:bg-neutral-900">
                        <img src={url} alt={`Vista ${index + 1} del mueble`} className="max-h-[160px] w-full rounded-lg object-contain" />
                        <button
                          type="button"
                          aria-label={`Quitar vista ${index + 1}`}
                          onClick={() => {
                            setPhotoUrls((current) => current.filter((_, photoIndex) => photoIndex !== index));
                            setPhotoUrl((current) => current === url ? (photoUrls.find((_, photoIndex) => photoIndex !== index) ?? '') : current);
                            setSpec(null);
                          }}
                          className="absolute right-2 top-2 rounded-full bg-neutral-900/75 p-1 text-white hover:bg-neutral-900"
                        ><X className="h-3.5 w-3.5" /></button>
                        <span className="absolute bottom-2 left-2 rounded-md bg-neutral-900/75 px-2 py-0.5 text-[10px] font-medium text-white">Vista {index + 1}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="mb-3 rounded-full bg-primary-100 p-4 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300">
                      <Upload className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
                      Arrastra imágenes aquí o elige archivos
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">JPG, PNG o WebP · se optimiza automáticamente</p>
                  </>
                )}
              </div>
              <div role="status" className={`rounded-xl border px-3 py-2 text-sm ${photoUrls.length < 2 ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200' : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'}`}>
                {photoUrls.length < 2
                  ? 'Puedes modelar con una foto. Si agregas una vista frontal y otra lateral, la IA tendrá más información sobre la forma y los acabados.'
                  : `${photoUrls.length} vistas listas. Las fotos frontal y lateral ayudan a estimar mejor la profundidad y distinguir cada pieza.`}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  capture="environment"
                  className="hidden"
                  onChange={(e) => { void handleFiles(e.target.files); e.currentTarget.value = ''; }}
                />
                <Button type="button" variant="outline" leftIcon={<Camera className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
                  Tomar / elegir imágenes
                </Button>
                <Button
                  type="button"
                  leftIcon={analyze.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  disabled={photoUrls.length < 1 || analyze.isPending}
                  onClick={() => void handleAnalyze()}
                  loading={analyze.isPending}
                >
                  Analizar y crear modelo 3D
                </Button>
              </div>

              {spec && (
                <div className="space-y-4 rounded-2xl border border-primary-200 bg-primary-50/60 p-4 dark:border-primary-900 dark:bg-primary-950/30">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-primary-900 dark:text-primary-100">
                      <CheckCircle2 className="h-4 w-4" /> {spec.name}
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-primary-800 dark:bg-neutral-900 dark:text-primary-200">
                      {Math.round(spec.confidence * 100)}% confianza
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300">{spec.description}</p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {Boolean(modelName || spec.model) && (
                      <span className="rounded-lg bg-white px-2.5 py-1 font-semibold text-primary-800 dark:bg-neutral-900 dark:text-primary-200">
                        Modelo: {modelName || spec.model}
                      </span>
                    )}
                    <span className="rounded-lg bg-white px-2.5 py-1 font-medium dark:bg-neutral-900"><Ruler className="mr-1 inline h-3 w-3" />{spec.width_cm} × {spec.height_cm} × {spec.depth_cm} cm</span>
                    <span className="rounded-lg bg-white px-2.5 py-1 font-medium dark:bg-neutral-900"><Box className="mr-1 inline h-3 w-3" />{spec.shape_3d} · {spec.parts.length} piezas</span>
                    <span className="rounded-lg bg-white px-2.5 py-1 font-medium dark:bg-neutral-900"><Palette className="mr-1 inline h-3 w-3" />{spec.material} · {spec.color_hex}</span>
                  </div>
                  {spec.notes.length > 0 && (
                    <ul className="list-inside list-disc text-xs text-neutral-600 dark:text-neutral-400">
                      {spec.notes.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                    <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                    <input value={modelName} onChange={(e) => setModelName(e.target.value)} placeholder="Modelo" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                    <input type="number" value={priceCash} onChange={(e) => setPriceCash(e.target.value)} placeholder="Precio contado" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                    <input type="number" value={priceCredit} onChange={(e) => setPriceCredit(e.target.value)} placeholder="Precio crédito" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                  </div>
                  <Button type="button" className="w-full" loading={createProduct.isPending} onClick={() => void handleSaveProduct()}>
                    Guardar mueble 3D en el catálogo
                  </Button>
                  {detectedItems.length > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      loading={savingAll}
                      onClick={() => void handleSaveAllDetected()}
                    >
                      Guardar los {detectedItems.length} muebles detectados en el catálogo
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="2. Modelo 3D generado"
              description="Geometría reconstruida pieza por pieza a partir de la foto"
              action={<Box className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              {detectedItems.length > 1 && (
                <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3 dark:border-neutral-800 dark:bg-neutral-900/50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Muebles detectados en la escena ({detectedItems.length}) · Nombre, Modelo y Medidas
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detectedItems.map((item, idx) => (
                      <button
                        key={`${item.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedItemIdx(idx);
                          applySelectedSpec(item);
                        }}
                        className={`text-left rounded-xl p-2.5 border transition-all ${
                          selectedItemIdx === idx
                            ? 'bg-primary-50 border-primary-600 shadow-xs dark:bg-primary-950/50 dark:border-primary-500'
                            : 'bg-white border-neutral-200 hover:border-primary-400 dark:bg-neutral-800 dark:border-neutral-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                            {idx === 0 && detectedItems.length > 1 ? `Conjunto: ${item.name}` : item.name}
                          </span>
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: item.color_hex }}
                          />
                        </div>
                        <p className="mt-0.5 text-[11px] text-primary-700 dark:text-primary-300 font-medium truncate">
                          Modelo: {item.model ?? item.shape_3d}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-500 tabular-nums">
                          {item.width_cm} × {item.height_cm} × {item.depth_cm} cm · {item.parts.length} piezas
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {spec ? (
                <Furniture3DViewer
                  product={previewProduct}
                  aiSpec={spec}
                  heightClassName="h-[520px]"
                />
              ) : (
                <div className="flex h-[520px] flex-col items-center justify-center rounded-2xl bg-neutral-50 text-center dark:bg-neutral-900/60">
                  <Sparkles className="mb-3 h-10 w-10 text-primary-400" />
                  <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                    Tu modelo 3D aparecerá aquí
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-neutral-500">
                    Sube una foto y pulsa «Analizar y crear modelo 3D» para reconstruir el mueble.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="asistente">
          <Card>
            <CardHeader
              title="Asistente de negocio"
              description="Consultas y cambios en datos reales, siempre con confirmación previa"
              action={<Bot className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div className="h-[390px] space-y-3 overflow-x-hidden overflow-y-auto rounded-xl bg-neutral-50 p-4 dark:bg-neutral-900/70">
                {messages.map((m, i) => (
                  <div key={i} className={`flex min-w-0 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`min-w-0 max-w-[85%] space-y-3 break-words [overflow-wrap:anywhere] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
                      m.role === 'user'
                        ? 'bg-primary-700 text-white'
                        : m.confirmed
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100'
                          : 'bg-white text-neutral-800 shadow-xs dark:bg-neutral-800 dark:text-neutral-100'
                    }`}>
                      <div className="flex items-start gap-2">
                        {m.role === 'ai' && (
                          <span className={`mt-0.5 shrink-0 inline-flex h-5 w-5 items-center justify-center rounded-md ${m.confirmed ? 'bg-emerald-600 text-white' : 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'}`}>
                            {m.confirmed ? <CheckCircle2 className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">{m.text}</span>
                      </div>
                      {m.template && (
                        <div className="flex justify-start pt-1">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setQuestion(m.template ?? '')}
                          >
                            Llenar plantilla en el cuadro
                          </Button>
                        </div>
                      )}
                      {m.pendingAction && (
                        <div className="min-w-0 rounded-xl border border-amber-300/80 bg-amber-50/80 p-3 text-neutral-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-neutral-100">
                          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                            Confirmación requerida · {m.pendingAction.label}
                          </p>
                          <dl className="mt-2 space-y-1 text-xs">
                            {Object.entries(m.pendingAction.payload).map(([key, value]) => (
                              <div key={key} className="flex gap-2">
                                <dt className="w-28 shrink-0 capitalize text-neutral-500">{key.replace(/_/g, ' ')}</dt>
                                <dd className="min-w-0 flex-1 break-words font-semibold">{String(value)}</dd>
                              </div>
                            ))}
                          </dl>
                          <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
                            {m.pendingAction.confirm_message}
                          </p>
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={confirmingAction}
                              onClick={() => cancelAction(m.pendingAction!.action_token)}
                            >
                              No aplicar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              loading={confirmingAction}
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              onClick={() => void confirmAction(m.pendingAction!.action_token)}
                            >
                              Confirmar cambio
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {assistant.isPending && (
                  <div className="flex items-center gap-2 text-xs text-neutral-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Analizando los datos del negocio...
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Agregar cliente', prompt: 'Agregar cliente' },
                  { label: 'Modificar cliente', prompt: 'Modificar cliente' },
                  { label: 'Agregar producto', prompt: 'Agregar producto' },
                  { label: 'Modificar producto', prompt: 'Modificar producto' },
                  { label: 'Ajustar stock', prompt: 'Ajustar stock' },
                  { label: '¿Cuánto se vendió hoy?', prompt: '¿Cuánto se vendió hoy?' },
                  { label: '¿Qué productos tienen stock bajo?', prompt: '¿Qué productos tienen stock bajo?' },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => void ask(q.prompt)}
                    className="max-w-full truncate rounded-full border border-primary-200 px-3 py-1 text-xs font-medium text-primary-800 hover:bg-primary-50 dark:border-primary-800 dark:text-primary-200 dark:hover:bg-primary-950/50"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <form
                className="flex min-w-0 items-end gap-2"
                onSubmit={(e) => { e.preventDefault(); void ask(); }}
              >
                <textarea
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !question.includes('\n')) {
                      e.preventDefault();
                      void ask();
                    }
                  }}
                  placeholder="Pregunta o pega la plantilla con datos (Shift+Enter para nueva línea)..."
                  className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                />
                <Button type="submit" loading={assistant.isPending} leftIcon={<Send className="h-4 w-4" />}>
                  Enviar
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="contenido">
          <Card>
            <CardHeader
              title="Generador de textos y WhatsApp"
              description="Crea títulos atractivos, descripciones y mensajes listos para enviar al cliente"
              action={<MessageSquare className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="min-w-[240px] flex-1 rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                >
                  <option value="">Selecciona un producto del catálogo...</option>
                  {products.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                </select>
                <Button type="button" leftIcon={<Sparkles className="h-4 w-4" />} loading={describe.isPending} onClick={() => void handleDescribe()}>
                  Generar contenido
                </Button>
              </div>
              {contentResult && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold">{contentResult.title}</h3>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        leftIcon={<Copy className="h-3.5 w-3.5" />}
                        onClick={() => void navigator.clipboard.writeText(contentResult.whatsapp || contentResult.description)}
                      >
                        Copiar
                      </Button>
                    </div>
                    <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">{contentResult.description}</p>
                    {contentResult.features.length > 0 && (
                      <ul className="mt-3 list-inside list-disc text-xs text-neutral-600 dark:text-neutral-400">
                        {contentResult.features.map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    )}
                  </div>
                  <div className="min-w-0 break-words [overflow-wrap:anywhere] rounded-xl bg-emerald-50 p-4 text-sm whitespace-pre-wrap text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100">
                    <div className="mb-2 text-xs font-bold uppercase tracking-wide">Mensaje WhatsApp</div>
                    {contentResult.whatsapp}
                  </div>
                  {contentResult.tips && (
                    <p className="text-xs text-neutral-500"><strong>Consejo:</strong> {contentResult.tips}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sala">
          <Card>
            <CardHeader
              title="Asistente de distribución de sala"
              description="La IA sugiere dónde colocar los muebles del catálogo según las dimensiones del espacio"
              action={<LayoutGrid className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm">
                  <span className="block text-xs font-medium text-neutral-500">Ancho (m)</span>
                  <input type="number" min={2} max={12} step={0.5} value={roomW} onChange={(e) => setRoomW(Number(e.target.value))} className="mt-1 w-28 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                </label>
                <label className="text-sm">
                  <span className="block text-xs font-medium text-neutral-500">Fondo (m)</span>
                  <input type="number" min={2} max={12} step={0.5} value={roomD} onChange={(e) => setRoomD(Number(e.target.value))} className="mt-1 w-28 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900" />
                </label>
                <Button type="button" leftIcon={<Wand2 className="h-4 w-4" />} loading={roomLayout.isPending} onClick={() => void handleRoomLayout()}>
                  Sugerir distribución
                </Button>
              </div>
              <div className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
                <RoomPlanner3D
                  roomWidthM={roomW}
                  roomDepthM={roomD}
                  finishKey="roble"
                  items={placed}
                  selectedUid={selectedUid}
                  onSelectUid={setSelectedUid}
                  onMoveItem={(uid, x, z) => setPlaced((prev) => prev.map((it) => it.uid === uid ? { ...it, x, z } : it))}
                />
              </div>
              {placed.length === 0 && (
                <p className="text-center text-xs text-neutral-500">
                  Aún no hay muebles colocados. Pulsa «Sugerir distribución» para que la IA proponga una.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

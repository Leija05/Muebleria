import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, Button, Badge } from '@components/ui';
import { Furniture3DViewer } from './Furniture3DViewer';
import { inferShape3D, resolveDimensionsCm } from './furnitureBuilder';
import { mxn } from '@lib/utils/format';
import type { ProductRecord } from '@lib/types';
import {
  ArrowLeftRight,
  Box,
  CheckCircle2,
  LayoutGrid,
  Ruler,
  Share2,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { cn } from '@lib/utils/cn';

const FINISH_PALETTE = [
  { hex: '#b4532a', name: 'Terracota' },
  { hex: '#c8b8a2', name: 'Lino Beige' },
  { hex: '#6d4c3d', name: 'Nogal' },
  { hex: '#a66b3c', name: 'Roble' },
  { hex: '#475569', name: 'Pizarra' },
  { hex: '#2e2a27', name: 'Ébano' },
];

const QUINCENA_OPTIONS = [6, 12, 18, 24] as const;

interface FurnitureComparator3DProps {
  products: ProductRecord[];
  initialProductId?: number | null;
  storeName?: string;
  onInspectProduct: (product: ProductRecord) => void;
  onAddToRoom: (product: ProductRecord) => void;
  onSellProduct: (product: ProductRecord) => void;
}

export function FurnitureComparator3D({
  products,
  initialProductId = null,
  storeName = 'Mueblería',
  onInspectProduct,
  onAddToRoom,
  onSellProduct,
}: FurnitureComparator3DProps) {
  const [leftId, setLeftId] = useState<number>(initialProductId ?? products[0]?.id ?? 0);
  const [rightId, setRightId] = useState<number>(products[1]?.id ?? products[0]?.id ?? 0);
  const [leftFinish, setLeftFinish] = useState<string | null>(null);
  const [rightFinish, setRightFinish] = useState<string | null>(null);
  const [quincenas, setQuincenas] = useState<number>(12);

  useEffect(() => {
    if (!products.length) return;
    if (!products.some((p) => p.id === leftId)) {
      setLeftId(initialProductId ?? products[0]!.id);
    }
    if (!products.some((p) => p.id === rightId)) {
      setRightId(products[1]?.id ?? products[0]!.id);
    }
  }, [products, initialProductId, leftId, rightId]);

  const leftProduct = useMemo(() => {
    const base = products.find((p) => p.id === leftId) ?? products[0];
    if (!base) return null;
    return leftFinish ? { ...base, color_hex: leftFinish } : base;
  }, [products, leftId, leftFinish]);

  const rightProduct = useMemo(() => {
    const base = products.find((p) => p.id === rightId) ?? products[1] ?? products[0];
    if (!base) return null;
    return rightFinish ? { ...base, color_hex: rightFinish } : base;
  }, [products, rightId, rightFinish]);

  const leftMetrics = useMemo(() => {
    if (!leftProduct) return null;
    const dims = resolveDimensionsCm(leftProduct, inferShape3D(leftProduct));
    const footprintM2 = Number(((dims.widthCm / 100) * (dims.depthCm / 100)).toFixed(2));
    const maxPct = Math.max(0, Number(leftProduct.max_cash_discount_pct ?? 0));
    const discountedCash =
      maxPct > 0 ? Math.round(leftProduct.price_cash * (1 - maxPct / 100)) : leftProduct.price_cash;
    const biweekly = Math.round(leftProduct.price_credit / quincenas);
    return { dims, footprintM2, maxPct, discountedCash, biweekly };
  }, [leftProduct, quincenas]);

  const rightMetrics = useMemo(() => {
    if (!rightProduct) return null;
    const dims = resolveDimensionsCm(rightProduct, inferShape3D(rightProduct));
    const footprintM2 = Number(((dims.widthCm / 100) * (dims.depthCm / 100)).toFixed(2));
    const maxPct = Math.max(0, Number(rightProduct.max_cash_discount_pct ?? 0));
    const discountedCash =
      maxPct > 0 ? Math.round(rightProduct.price_cash * (1 - maxPct / 100)) : rightProduct.price_cash;
    const biweekly = Math.round(rightProduct.price_credit / quincenas);
    return { dims, footprintM2, maxPct, discountedCash, biweekly };
  }, [rightProduct, quincenas]);

  const handleSwap = () => {
    setLeftId(rightId);
    setRightId(leftId);
    setLeftFinish(rightFinish);
    setRightFinish(leftFinish);
  };

  const handleShareComparison = () => {
    if (!leftProduct || !rightProduct || !leftMetrics || !rightMetrics) return;
    const text = [
      `Comparativa de muebles — ${storeName}:`,
      '',
      `Opción A: ${leftProduct.name}`,
      `• Medidas: ${leftMetrics.dims.widthCm} × ${leftMetrics.dims.heightCm} × ${leftMetrics.dims.depthCm} cm (${leftMetrics.footprintM2} m²)`,
      `• Contado: ${mxn(leftProduct.price_cash)}${leftMetrics.maxPct > 0 ? ` (hasta ${leftMetrics.maxPct}% desc. contado: ${mxn(leftMetrics.discountedCash)})` : ''}`,
      `• Crédito ${quincenas} quincenas: ${mxn(leftMetrics.biweekly)}/qna (Total ${mxn(leftProduct.price_credit)})`,
      '',
      `Opción B: ${rightProduct.name}`,
      `• Medidas: ${rightMetrics.dims.widthCm} × ${rightMetrics.dims.heightCm} × ${rightMetrics.dims.depthCm} cm (${rightMetrics.footprintM2} m²)`,
      `• Contado: ${mxn(rightProduct.price_cash)}${rightMetrics.maxPct > 0 ? ` (hasta ${rightMetrics.maxPct}% desc. contado: ${mxn(rightMetrics.discountedCash)})` : ''}`,
      `• Crédito ${quincenas} quincenas: ${mxn(rightMetrics.biweekly)}/qna (Total ${mxn(rightProduct.price_credit)})`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  if (!leftProduct || !rightProduct || !leftMetrics || !rightMetrics) {
    return null;
  }

  const widthDelta = leftMetrics.dims.widthCm - rightMetrics.dims.widthCm;
  const cashDelta = leftProduct.price_cash - rightProduct.price_cash;

  const panels = [
    {
      slotLabel: 'Opción A',
      product: leftProduct,
      metrics: leftMetrics,
      selectedFinish: leftFinish,
      onChangeProduct: (id: number) => {
        setLeftId(id);
        setLeftFinish(null);
      },
      onChangeFinish: setLeftFinish,
      accentClass: 'text-primary-700 dark:text-primary-300',
    },
    {
      slotLabel: 'Opción B',
      product: rightProduct,
      metrics: rightMetrics,
      selectedFinish: rightFinish,
      onChangeProduct: (id: number) => {
        setRightId(id);
        setRightFinish(null);
      },
      onChangeFinish: setRightFinish,
      accentClass: 'text-amber-700 dark:text-amber-300',
    },
  ] as const;

  return (
    <div className="space-y-4">
      {/* Barra superior del comparador */}
      <Card>
        <CardContent className="pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 flex items-center justify-center flex-shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Comparador & Personalizador 3D en piso
              </h3>
              <p className="text-xs text-neutral-500">
                Compara 2 muebles lado a lado con sus medidas reales, acabados y planes de pago para ayudar al cliente a decidir.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Plazo crédito:
            </span>
            {QUINCENA_OPTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuincenas(q)}
                className={cn(
                  'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors',
                  quincenas === q
                    ? 'bg-primary-700 text-white border-primary-700'
                    : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50'
                )}
              >
                {q} qnas
              </button>
            ))}
            <Button type="button" variant="outline" size="sm" leftIcon={<ArrowLeftRight className="h-3.5 w-3.5" />} onClick={handleSwap}>
              Intercambiar
            </Button>
            <Button type="button" variant="outline" size="sm" leftIcon={<Share2 className="h-3.5 w-3.5" />} onClick={handleShareComparison}>
              Compartir
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Duelo 3D lado a lado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {panels.map((panel) => {
          const baseColor = panel.selectedFinish ?? panel.product.color_hex ?? '#b4532a';
          return (
            <Card key={panel.slotLabel} className="overflow-hidden">
              <CardContent className="pt-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{panel.slotLabel}</Badge>
                    <span className={cn('text-xs font-semibold', panel.accentClass)}>
                      {panel.product.sku}
                    </span>
                  </div>
                  <select
                    aria-label={`Seleccionar ${panel.slotLabel}`}
                    value={panel.product.id}
                    onChange={(e) => panel.onChangeProduct(Number(e.target.value))}
                    className="w-full sm:w-64 px-3 py-1.5 text-xs font-semibold border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {mxn(p.price_cash)}
                      </option>
                    ))}
                  </select>
                </div>

                <Furniture3DViewer
                  product={panel.product}
                  heightClassName="h-[320px]"
                  showControls={false}
                />

                {/* Personalizador de acabado */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-neutral-500">Probar acabado:</span>
                    <div className="flex items-center gap-1.5">
                      {FINISH_PALETTE.map((swatch) => {
                        const active = baseColor.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            title={swatch.name}
                            onClick={() => panel.onChangeFinish(swatch.hex)}
                            className={cn(
                              'h-5 w-5 rounded-full border-2 transition-transform',
                              active ? 'scale-110 border-neutral-900 dark:border-white' : 'border-white dark:border-neutral-800 hover:scale-105'
                            )}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        );
                      })}
                      {panel.selectedFinish && (
                        <button
                          type="button"
                          onClick={() => panel.onChangeFinish(null)}
                          className="text-[11px] font-medium text-primary-700 hover:underline ml-1"
                        >
                          Original
                        </button>
                      )}
                    </div>
                  </div>
                  <Badge variant={panel.product.available > 0 ? 'success' : 'warning'}>
                    {panel.product.available > 0 ? `${panel.product.available} disp.` : 'Sobre pedido'}
                  </Badge>
                </div>

                {/* Medidas & Precios */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2.5 bg-neutral-50/70 dark:bg-neutral-900/40">
                    <p className="text-[10px] uppercase font-bold text-neutral-400 flex items-center gap-1">
                      <Ruler className="h-3 w-3" /> Medidas
                    </p>
                    <p className="font-bold text-neutral-900 dark:text-neutral-100 mt-0.5 tabular-nums">
                      {panel.metrics.dims.widthCm}×{panel.metrics.dims.heightCm}×{panel.metrics.dims.depthCm}
                    </p>
                    <p className="text-[10px] text-neutral-500">Huella {panel.metrics.footprintM2} m²</p>
                  </div>

                  <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2.5 bg-neutral-50/70 dark:bg-neutral-900/40">
                    <p className="text-[10px] uppercase font-bold text-neutral-400">Contado</p>
                    <p className="font-bold text-neutral-900 dark:text-neutral-100 mt-0.5 tabular-nums">
                      {mxn(panel.product.price_cash)}
                    </p>
                    <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                      {panel.metrics.maxPct > 0
                        ? `Con -${panel.metrics.maxPct}%: ${mxn(panel.metrics.discountedCash)}`
                        : 'Precio neto de lista'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2.5 bg-neutral-50/70 dark:bg-neutral-900/40">
                    <p className="text-[10px] uppercase font-bold text-neutral-400">{quincenas} qnas</p>
                    <p className="font-bold text-primary-700 dark:text-primary-300 mt-0.5 tabular-nums">
                      {mxn(panel.metrics.biweekly)}/qna
                    </p>
                    <p className="text-[10px] text-neutral-500 tabular-nums">
                      Total {mxn(panel.product.price_credit)}
                    </p>
                  </div>
                </div>

                {/* Acciones rápidas */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Box className="h-3.5 w-3.5" />}
                    onClick={() => onInspectProduct(panel.product)}
                  >
                    Ver en visor
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<LayoutGrid className="h-3.5 w-3.5" />}
                    onClick={() => onAddToRoom(panel.product)}
                  >
                    Probar en sala
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    leftIcon={<ShoppingCart className="h-3.5 w-3.5" />}
                    onClick={() => onSellProduct(panel.product)}
                  >
                    Vender
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Veredicto automático de comparación */}
      <Card>
        <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-primary-700 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold text-neutral-900 dark:text-neutral-100">Diferencia en ancho</p>
              <p className="text-neutral-600 dark:text-neutral-400">
                {widthDelta === 0
                  ? 'Ambos modelos miden exactamente lo mismo de frente.'
                  : widthDelta > 0
                  ? `${leftProduct.name} es ${widthDelta} cm más ancho que ${rightProduct.name}.`
                  : `${rightProduct.name} es ${Math.abs(widthDelta)} cm más ancho que ${leftProduct.name}.`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold text-neutral-900 dark:text-neutral-100">Diferencia de contado</p>
              <p className="text-neutral-600 dark:text-neutral-400">
                {cashDelta === 0
                  ? 'Ambos modelos tienen el mismo precio de contado.'
                  : cashDelta < 0
                  ? `${leftProduct.name} ahorra ${mxn(Math.abs(cashDelta))} frente a la Opción B.`
                  : `${rightProduct.name} ahorra ${mxn(cashDelta)} frente a la Opción A.`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold text-neutral-900 dark:text-neutral-100">Espacio requerido en piso</p>
              <p className="text-neutral-600 dark:text-neutral-400 tabular-nums">
                Opción A: {leftMetrics.footprintM2} m² vs Opción B: {rightMetrics.footprintM2} m²
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

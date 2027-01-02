import { useState } from 'react';
import {
  BadgePercent,
  Check,
  Copy,
  CreditCard,
  MessageCircle,
  Ruler,
  Scale,
  Sofa,
} from 'lucide-react';
import { buildWhatsAppLink, formatMxn } from '../api';
import type { ProductItem } from '../types';

interface ProductInspectorProps {
  product: ProductItem;
  storeName: string;
  storePhone: string;
  waPrefix: string;
  frequency: 'semanal' | 'quincenal' | 'mensual';
  paymentsCount: number;
  isComparing: boolean;
  onChangeFrequency: (f: 'semanal' | 'quincenal' | 'mensual') => void;
  onChangePayments: (n: number) => void;
  onToggleCompare: (p: ProductItem) => void;
  formatDims: (p: ProductItem) => string;
}

export function ProductInspector({
  product,
  storeName,
  storePhone,
  waPrefix,
  frequency,
  paymentsCount,
  isComparing,
  onChangeFrequency,
  onChangePayments,
  onToggleCompare,
  formatDims,
}: ProductInspectorProps) {
  const [copied, setCopied] = useState(false);

  const installment = paymentsCount > 0 ? product.price_credit / paymentsCount : 0;
  const cashSavingsPct =
    product.price_credit > product.price_cash
      ? Math.round(((product.price_credit - product.price_cash) / product.price_credit) * 100)
      : 0;

  const waHref = buildWhatsAppLink(
    storePhone,
    `Hola ${storeName}, me interesa el mueble *${product.name}* (${product.sku}) en ${formatMxn(product.price_cash)} de contado o ${paymentsCount} pagos ${frequency}es de ${formatMxn(installment)}.`,
    waPrefix
  );

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}/catalogo/${product.id}`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-5 sm:p-7 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
      <div className="lg:col-span-6 space-y-3">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            className="w-full h-72 sm:h-[400px] object-cover rounded-2xl border border-stone-200 dark:border-stone-700"
          />
        ) : (
          <div className="w-full h-72 sm:h-[400px] rounded-2xl bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] border border-stone-200 dark:border-stone-800 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div
              className="h-14 w-14 rounded-2xl border-2 border-white dark:border-stone-700 shadow-md"
              style={{ backgroundColor: product.color_hex || '#b4532a' }}
            />
            <Sofa className="h-14 w-14 text-[#b4532a]" />
            <p className="text-base font-extrabold">{product.name}</p>
            <p className="text-xs text-stone-500 max-w-xs">
              Pregunta por colores y telas disponibles en sucursal o directamente por WhatsApp.
            </p>
          </div>
        )}

        {/* Guía rápida "¿Cabe en tu espacio?" */}
        {product.width_cm && product.height_cm && product.depth_cm && (
          <div className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] border border-stone-200/80 dark:border-stone-800 p-3.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 mb-2 flex items-center gap-1.5">
              <Ruler className="h-3.5 w-3.5 text-[#b4532a]" /> ¿Cabe en tu espacio? (Medidas reales)
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white dark:bg-[#241e1a] py-2 px-2">
                <p className="text-[10px] text-stone-400 font-bold uppercase">Frente / Ancho</p>
                <p className="text-sm font-black tabular-nums">{product.width_cm} cm</p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#241e1a] py-2 px-2">
                <p className="text-[10px] text-stone-400 font-bold uppercase">Alto</p>
                <p className="text-sm font-black tabular-nums">{product.height_cm} cm</p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#241e1a] py-2 px-2">
                <p className="text-[10px] text-stone-400 font-bold uppercase">Fondo / Largo</p>
                <p className="text-sm font-black tabular-nums">{product.depth_cm} cm</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#b4532a]">
            {product.category || 'Mueble'} · {product.sku}
            {product.model ? ` · ${product.model}` : ''}
          </span>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              product.available > 0
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {product.available > 0 ? 'Disponible entrega inmediata' : 'Disponible sobre pedido'}
          </span>
        </div>

        <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{product.name}</h3>

        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#f8f5f0] dark:bg-[#191512] px-3 py-1.5 font-semibold">
            <Ruler className="h-3.5 w-3.5 text-[#b4532a]" /> {formatDims(product)}
          </span>
          {product.material && (
            <span className="rounded-lg bg-[#f8f5f0] dark:bg-[#191512] px-3 py-1.5 font-semibold capitalize">
              Material: {product.material}
            </span>
          )}
          {product.color_hex && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#f8f5f0] dark:bg-[#191512] px-3 py-1.5 font-semibold">
              <span
                className="h-3 w-3 rounded-full border border-stone-400"
                style={{ backgroundColor: product.color_hex }}
              />
              Acabado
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
              {formatMxn(product.price_cash)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-stone-500">Precio a crédito</p>
            <p className="text-2xl font-extrabold tabular-nums mt-0.5">{formatMxn(product.price_credit)}</p>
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
              onChange={(e) => onChangeFrequency(e.target.value as 'semanal' | 'quincenal' | 'mensual')}
              className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#191512] px-3 py-2 text-xs font-semibold"
            >
              <option value="semanal">Pagos semanales</option>
              <option value="quincenal">Pagos quincenales</option>
              <option value="mensual">Pagos mensuales</option>
            </select>
            <select
              aria-label="Cantidad de pagos"
              value={paymentsCount}
              onChange={(e) => onChangePayments(Number(e.target.value))}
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

        <div className="flex flex-wrap gap-2.5">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm py-3.5 px-5 shadow-sm transition-colors"
            >
              <MessageCircle className="h-4 w-4" /> Solicitar o apartar por WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => onToggleCompare(product)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-3.5 text-xs font-bold transition-colors ${
              isComparing
                ? 'border-[#b4532a] bg-[#b4532a]/10 text-[#b4532a]'
                : 'border-stone-300 dark:border-stone-700 hover:border-[#b4532a]'
            }`}
          >
            <Scale className="h-4 w-4" /> {isComparing ? 'En comparador' : 'Comparar'}
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            aria-label="Copiar enlace del mueble"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 px-4 py-3.5 text-xs font-bold hover:border-[#b4532a] transition-colors"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Compartir'}
          </button>
        </div>
      </div>
    </div>
  );
}

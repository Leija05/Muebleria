import { CheckCircle2, ExternalLink, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';

interface BranchSectionProps {
  storeName: string;
  storeAddress: string;
  storeCity: string;
  storePhone: string;
  waGeneral: string | null;
}

export function BranchSection({
  storeName,
  storeAddress,
  storeCity,
  storePhone,
  waGeneral,
}: BranchSectionProps) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${storeAddress}, ${storeCity}`
  )}`;

  return (
    <section
      id="sucursal"
      className="rounded-3xl bg-[#231d18] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
    >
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

      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-stone-600 hover:border-[#d4a662] text-stone-200 hover:text-white font-bold text-xs sm:text-sm px-4 py-3.5 transition-colors"
        >
          <ExternalLink className="h-4 w-4" /> Cómo llegar
        </a>
        {waGeneral && (
          <a
            href={waGeneral}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm px-6 py-3.5 transition-colors"
          >
            <MessageCircle className="h-5 w-5" /> Enviar mensaje por WhatsApp
          </a>
        )}
      </div>
    </section>
  );
}

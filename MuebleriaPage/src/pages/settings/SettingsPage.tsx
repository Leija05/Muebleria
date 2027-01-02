import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toastHelpers,
} from '@components/ui';
import { UpdateModal } from '@components/updates/UpdateModal';
import { CURRENT_APP_VERSION } from '@lib/utils/version';
import { useSettings, useTestAI, useUpdateSettings } from '@hooks/useApi';
import { api } from '@lib/api';
import type { AIProviderStatus, BusinessSettings } from '@lib/types';
import {
  BrainCircuit,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  MonitorDown,
  Rocket,
  Save,
  ShieldAlert,
  Sliders,
  Trash2,
  Zap,
} from 'lucide-react';

type AIProviderKey = 'gemini' | 'openai' | 'groq' | 'cohere';

const PROVIDER_CARDS: {
  id: AIProviderKey;
  title: string;
  tag: string;
  subtitle: string;
  placeholder: string;
  hint: string;
  barClass: string;
  iconBg: string;
}[] = [
  {
    id: 'gemini',
    title: 'Google Gemini',
    tag: 'Recomendado',
    subtitle: 'Alta precisión en Foto → 3D, planos JSON y asistente comercial',
    placeholder: 'AIzaSy...',
    hint: 'Genera tu llave en Google AI Studio (aistudio.google.com)',
    barClass: 'bg-blue-600',
    iconBg: 'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/25',
  },
  {
    id: 'openai',
    title: 'OpenAI GPT-4o',
    tag: 'Visión Pro',
    subtitle: 'Análisis visual detallado para muebles complejos y atención',
    placeholder: 'sk-proj-...',
    hint: 'Disponible en platform.openai.com',
    barClass: 'bg-emerald-600',
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
  {
    id: 'groq',
    title: 'Groq Cloud',
    tag: 'Ultra rápido',
    subtitle: 'Selección automática de modelos activos con respuesta en milisegundos',
    placeholder: 'gsk_...',
    hint: 'Disponible en console.groq.com',
    barClass: 'bg-orange-600',
    iconBg: 'bg-orange-500/12 text-orange-600 dark:text-orange-400 border-orange-500/25',
  },
  {
    id: 'cohere',
    title: 'Cohere Command',
    tag: 'Respaldo sólido',
    subtitle: 'Command A Vision para análisis multimodal y redacción comercial',
    placeholder: 'cohere-key...',
    hint: 'Disponible en dashboard.cohere.com',
    barClass: 'bg-violet-600',
    iconBg: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/25',
  },
];

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();
  const testAI = useTestAI();

  const [tab, setTab] = useState('ia');
  const [keyDrafts, setKeyDrafts] = useState<Record<AIProviderKey, string>>({
    gemini: '',
    openai: '',
    groq: '',
    cohere: '',
  });
  const [showKey, setShowKey] = useState<Record<AIProviderKey, boolean>>({
    gemini: false,
    openai: false,
    groq: false,
    cohere: false,
  });
  const [testingProvider, setTestingProvider] = useState<AIProviderKey | 'auto' | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [installedVersion, setInstalledVersion] = useState(CURRENT_APP_VERSION);

  useEffect(() => {
    if (window.novaDesktop?.getAppInfo) {
      void window.novaDesktop.getAppInfo().then((info) => {
        if (info?.version) setInstalledVersion(info.version);
      });
    }
  }, []);

  const form = useForm<BusinessSettings>();

  useEffect(() => {
    if (settings) {
      form.reset({
        name: settings.name,
        legalName: settings.legalName,
        address: settings.address,
        city: settings.city,
        branch_lat: settings.branch_lat ?? null,
        branch_lng: settings.branch_lng ?? null,
        phone: settings.phone,
        lateInterest: settings.lateInterest,
        late_fee_pct_monthly: settings.late_fee_pct_monthly ?? 0,
        apartado_valid_days: settings.apartado_valid_days ?? 30,
        creditTerms: settings.creditTerms,
        warranty: settings.warranty,
        privacy: settings.privacy,
        seller_max_discount_pct: settings.seller_max_discount_pct,
        quote_valid_days: settings.quote_valid_days,
        whatsapp_prefix: settings.whatsapp_prefix,
        public_catalog_url: settings.public_catalog_url ?? '',
        schedule_hours: settings.schedule_hours ?? 'Lunes a sábado 10:00am a 7:00pm',
        ai_provider: settings.ai_provider ?? 'auto',
        fiscal_profile: settings.fiscal_profile ?? {
          rfc: '',
          razon_social: '',
          regimen_fiscal: '601',
          cp_expedicion: '88000',
          iva_pct: 16,
          pac_provider: '',
        },
      });
    }
  }, [settings, form]);

  const providersStatus = settings?.ai_providers_status;
  const configuredCount = useMemo(() => {
    if (!providersStatus) return settings?.ai_providers_available?.length ?? 0;
    return Object.values(providersStatus).filter((item) => item.configured).length;
  }, [providersStatus, settings?.ai_providers_available]);

  const handleSubmit = form.handleSubmit(async (values) => {
    const ai_keys_update: Record<string, string> = {};
    for (const key of ['gemini', 'openai', 'groq', 'cohere'] as const) {
      const val = keyDrafts[key].trim();
      if (val) ai_keys_update[key] = val;
    }

    const toCoord = (val: unknown) => {
      if (val === '' || val === null || val === undefined) return null;
      const parsed = Number(val);
      return Number.isFinite(parsed) ? parsed : null;
    };

    try {
      await updateSettings.mutateAsync({
        ...values,
        branch_lat: toCoord(values.branch_lat),
        branch_lng: toCoord(values.branch_lng),
        seller_max_discount_pct: Number(values.seller_max_discount_pct ?? 10),
        quote_valid_days: Number(values.quote_valid_days ?? 15),
        late_fee_pct_monthly: Number(values.late_fee_pct_monthly ?? 0),
        apartado_valid_days: Number(values.apartado_valid_days ?? 30),
        ai_keys_update,
      });
      setKeyDrafts({ gemini: '', openai: '', groq: '', cohere: '' });
      toastHelpers.success('Configuración y llaves guardadas correctamente');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la configuración');
    }
  });

  const handleSaveSingleKey = async (provider: AIProviderKey) => {
    const val = keyDrafts[provider].trim();
    if (!val) {
      toastHelpers.warning('Pega una API key antes de guardar');
      return;
    }
    try {
      await updateSettings.mutateAsync({
        ai_provider: form.getValues('ai_provider') ?? 'auto',
        ai_keys_update: { [provider]: val },
      });
      setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      toastHelpers.success(`Llave de ${provider.toUpperCase()} guardada de forma segura`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la llave');
    }
  };

  const handleClearSingleKey = async (provider: AIProviderKey) => {
    try {
      await updateSettings.mutateAsync({
        ai_keys_clear: [provider],
      });
      setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      toastHelpers.info(`Llave guardada en BD para ${provider.toUpperCase()} eliminada`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo eliminar la llave');
    }
  };

  const handleTestAI = async (provider?: AIProviderKey) => {
    setTestingProvider(provider ?? 'auto');
    try {
      // Auto-save draft key in that card before testing if the user typed one
      if (provider && keyDrafts[provider].trim()) {
        await updateSettings.mutateAsync({
          ai_provider: form.getValues('ai_provider') ?? 'auto',
          ai_keys_update: { [provider]: keyDrafts[provider].trim() },
        });
        setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      }
      const res = await testAI.mutateAsync(provider ? { provider } : undefined);
      toastHelpers.success(`Conexión OK · ${res.provider.toUpperCase()} (${res.model})`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo conectar con la IA');
    } finally {
      setTestingProvider(null);
    }
  };

  const statusBadge = (info?: AIProviderStatus) => {
    if (!info?.configured) {
      return (
        <Badge variant="neutral" size="sm" dot>
          Sin configurar
        </Badge>
      );
    }
    if (info.source === 'both') {
      return (
        <Badge variant="success" size="sm" dot>
          Guardada (BD + .env)
        </Badge>
      );
    }
    if (info.source === 'database') {
      return (
        <Badge variant="success" size="sm" dot>
          Guardada en sistema
        </Badge>
      );
    }
    return (
      <Badge variant="info" size="sm" dot>
        Activa por servidor (.env)
      </Badge>
    );
  };

  return (
    <div className="space-y-6 stagger-in">
      <PageHeader
        title="Configuración del sistema"
        description="Administra llaves de Inteligencia Artificial, identidad de la mueblería, reglas comerciales, cláusulas legales y actualizaciones de escritorio."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              leftIcon={<Rocket className="h-4 w-4" />}
              onClick={() => setUpdateModalOpen(true)}
            >
              Buscar actualizaciones
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <Card>
          <div className="h-72 rounded-2xl skeleton-shimmer" />
        </Card>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          <Tabs defaultValue="ia" value={tab} onChange={setTab}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="ia">
                <BrainCircuit className="mr-2 inline h-4 w-4" /> Llaves IA ({configuredCount}/4)
              </TabsTrigger>
              <TabsTrigger value="negocio">
                <Building2 className="mr-2 inline h-4 w-4" /> Negocio y Sucursal
              </TabsTrigger>
              <TabsTrigger value="reglas">
                <Sliders className="mr-2 inline h-4 w-4" /> Reglas y Contratos
              </TabsTrigger>
              <TabsTrigger value="desktop">
                <MonitorDown className="mr-2 inline h-4 w-4" /> Actualizaciones
              </TabsTrigger>
            </TabsList>

            <TabsContent value="ia" className="space-y-5">
              {/* Architectural AI Overview + Priority Chips */}
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-[#1f1916] via-[#2c211b] to-[#562a19] p-5 text-white flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 shrink-0">
                      <KeyRound className="h-6 w-6 text-amber-300" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-200">Centro de Llaves IA</p>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums">
                          {configuredCount}/4 activas
                        </span>
                      </div>
                      <h2 className="text-lg font-extrabold tracking-tight mt-0.5">
                        {configuredCount > 0 ? 'Motores inteligentes listos para operar' : 'Configura tu primera llave de IA'}
                      </h2>
                      <p className="text-xs text-neutral-300 mt-0.5">
                        Si un proveedor falla o se agota su cuota, el sistema cambia automáticamente al siguiente disponible.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={<Zap className="h-4 w-4 text-primary-700" />}
                    loading={testingProvider === 'auto'}
                    onClick={() => void handleTestAI()}
                  >
                    Probar conexión IA
                  </Button>
                </div>

                <div className="px-5 py-3.5 bg-neutral-50/70 dark:bg-neutral-950/50 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">Prioridad de ejecución</p>
                    <p className="text-[11px] text-neutral-500">Selección automática de modelos en Foto → 3D y Asistente.</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Proveedor prioritario">
                    {[
                      { value: 'auto', label: 'Automático' },
                      { value: 'gemini', label: 'Gemini' },
                      { value: 'openai', label: 'OpenAI' },
                      { value: 'groq', label: 'Groq' },
                      { value: 'cohere', label: 'Cohere' },
                    ].map((opt) => {
                      const active = (form.watch('ai_provider') ?? 'auto') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => form.setValue('ai_provider', opt.value as BusinessSettings['ai_provider'], { shouldDirty: true })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            active
                              ? 'bg-neutral-900 text-white dark:bg-[#b4532a] shadow-sm'
                              : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-neutral-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 4 Clean Provider Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 stagger-in">
                {PROVIDER_CARDS.map((card) => {
                  const info = providersStatus?.[card.id];
                  const isConfigured = Boolean(info?.configured);
                  const visible = showKey[card.id];
                  return (
                    <div
                      key={card.id}
                      className="relative overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between"
                    >
                      <div className={`h-1.5 w-full ${card.barClass}`} />
                      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className={`h-10 w-10 rounded-xl border grid place-items-center shrink-0 ${card.iconBg}`}>
                              <BrainCircuit className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-neutral-900 dark:text-neutral-50">{card.title}</h3>
                                <span className="rounded-md bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                                  {card.tag}
                                </span>
                                {statusBadge(info)}
                              </div>
                              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{card.subtitle}</p>
                            </div>
                          </div>
                          {isConfigured ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <ShieldAlert className="h-5 w-5 text-neutral-400 shrink-0" />
                          )}
                        </div>

                        <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 px-3.5 py-2.5 text-xs space-y-1">
                          {isConfigured ? (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-neutral-500 font-medium">Llave activa en servidor:</span>
                                <span className="font-mono font-bold text-neutral-900 dark:text-neutral-100">
                                  {info?.masked_key ?? '••••••••'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 text-[11px] text-neutral-500">
                                {info?.has_db_key && <span>• Guardada en base de datos ({info.db_masked_key})</span>}
                                {info?.has_env_key && <span>• Respaldo del servidor ({info.env_masked_key})</span>}
                              </div>
                            </>
                          ) : (
                            <p className="text-neutral-500 dark:text-neutral-400">
                              Sin llave configurada para {card.title}.
                            </p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type={visible ? 'text' : 'password'}
                                value={keyDrafts[card.id]}
                                onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))}
                                placeholder={info?.has_db_key ? 'Pegar nueva llave para actualizar...' : card.placeholder}
                                aria-label={`API Key de ${card.title}`}
                                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 pr-9 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#b4532a]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowKey((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                                aria-label={visible ? 'Ocultar llave' : 'Mostrar llave'}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                              >
                                {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!keyDrafts[card.id].trim() || updateSettings.isPending}
                              loading={updateSettings.isPending}
                              onClick={() => void handleSaveSingleKey(card.id)}
                            >
                              Guardar
                            </Button>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-neutral-400">{card.hint}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={(!isConfigured && !keyDrafts[card.id].trim()) || testingProvider === card.id}
                                loading={testingProvider === card.id}
                                leftIcon={<Zap className="h-3.5 w-3.5" />}
                                onClick={() => void handleTestAI(card.id)}
                              >
                                Probar
                              </Button>
                              {info?.has_db_key && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  className="text-error-DEFAULT"
                                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                  onClick={() => void handleClearSingleKey(card.id)}
                                >
                                  Quitar
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="negocio" className="space-y-5">
              <Card>
                <CardHeader
                  title="Identidad de la mueblería"
                  description="Logo oficial, nombre comercial y datos fiscales visibles en notas, contratos y recibos"
                  action={<BrandLogo size="md" />}
                />
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField control={form.control} name="name" label="Nombre comercial" required />
                    <FormField control={form.control} name="legalName" label="Razón social / Dueño (para Pagaré)" required />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField control={form.control} name="phone" label="Teléfono" required />
                    <FormField control={form.control} name="city" label="Ciudad y Estado" required />
                  </div>
                  <FormField control={form.control} name="address" label="Domicilio completo" required />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="schedule_hours"
                      label="Horario de atención (documentos)"
                      placeholder="Lunes a sábado 10:00am a 7:00pm"
                    />
                    <FormField
                      control={form.control}
                      name="public_catalog_url"
                      label="URL pública del catálogo web (QR en escritorio)"
                      placeholder="https://tu-tienda.vercel.app"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="branch_lat"
                      label="Latitud de sucursal (opcional)"
                      type="number"
                      step="any"
                      placeholder="Se calcula automáticamente del domicilio"
                    />
                    <FormField
                      control={form.control}
                      name="branch_lng"
                      label="Longitud de sucursal (opcional)"
                      type="number"
                      step="any"
                      placeholder="Se calcula automáticamente del domicilio"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                    <button
                      type="button"
                      onClick={() => {
                        form.setValue('branch_lat', null);
                        form.setValue('branch_lng', null);
                        toastHelpers.info('Coordenadas limpiadas: guarda para recalcular desde el domicilio');
                      }}
                      className="font-semibold text-primary-700 dark:text-primary-400 hover:underline"
                    >
                      Recalcular automáticamente desde el domicilio
                    </button>
                    {typeof form.watch('branch_lat') === 'number' && typeof form.watch('branch_lng') === 'number' && (
                      <a
                        href={`https://www.google.com/maps?q=${form.watch('branch_lat')},${form.watch('branch_lng')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-primary-700 dark:text-primary-400 hover:underline"
                      >
                        Ver ubicación actual en Google Maps
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="reglas" className="space-y-5">
              <Card>
                <CardHeader
                  title="Reglas comerciales"
                  description="Límites operativos para vendedores y WhatsApp"
                  action={<Sliders className="h-5 w-5 text-primary-700" />}
                />
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <FormField
                      control={form.control}
                      name="seller_max_discount_pct"
                      label="Descuento máx. vendedor (%)"
                      type="number"
                      min={0}
                      max={100}
                    />
                    <FormField
                      control={form.control}
                      name="quote_valid_days"
                      label="Vigencia cotizaciones (días)"
                      type="number"
                      min={1}
                      max={90}
                    />
                    <FormField
                      control={form.control}
                      name="apartado_valid_days"
                      label="Vigencia apartados (días)"
                      type="number"
                      min={1}
                      max={365}
                    />
                    <FormField
                      control={form.control}
                      name="late_fee_pct_monthly"
                      label="Moratorio mensual (%)"
                      type="number"
                      step={0.1}
                      min={0}
                      max={100}
                    />
                    <FormField
                      control={form.control}
                      name="whatsapp_prefix"
                      label="Prefijo WhatsApp"
                      placeholder="52"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader
                  title="Cláusulas legales e impresión"
                  description="Textos usados al imprimir contrato de crédito, pagaré, póliza y aviso de privacidad"
                  action={<FileText className="h-5 w-5 text-primary-700" />}
                />
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="lateInterest" label="Interés moratorio" />
                  <FormField control={form.control} name="creditTerms" label="Condiciones de crédito y cancelación" type="textarea" />
                  <FormField control={form.control} name="warranty" label="Póliza de garantía" type="textarea" />
                  <FormField control={form.control} name="privacy" label="Aviso de privacidad" type="textarea" />
                </CardContent>
              </Card>

              <Card>
                <CardHeader
                  title="Perfil fiscal CFDI 4.0 (Pre-comprobante)"
                  description="Genera XML borrador por venta; el timbrado oficial SAT requiere contratar un PAC y cargar tu CSD."
                  action={<FileText className="h-5 w-5 text-primary-700" />}
                />
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <FormField control={form.control} name="fiscal_profile.rfc" label="RFC Emisor" placeholder="XAXX010101000" />
                  <FormField control={form.control} name="fiscal_profile.razon_social" label="Razón Social" placeholder="Mueblería SA de CV" />
                  <FormField control={form.control} name="fiscal_profile.regimen_fiscal" label="Régimen Fiscal (SAT)" placeholder="601" />
                  <FormField control={form.control} name="fiscal_profile.cp_expedicion" label="C.P. Expedición" placeholder="88000" />
                  <FormField control={form.control} name="fiscal_profile.iva_pct" label="IVA (%)" type="number" min={0} max={16} />
                  <FormField control={form.control} name="fiscal_profile.pac_provider" label="PAC configurado (opcional)" placeholder="Facturama / SW Sapien" />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="desktop" className="space-y-5">
              <Card className="overflow-hidden border-primary-200 dark:border-primary-900/60">
                <div className="nova-gradient-hero p-6 text-white rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <BrandLogo size="xl" tone="light" animated />
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                          Actualización del sistema
                        </span>
                        <h3 className="mt-2 text-2xl font-extrabold tracking-tight">Nova Furniture · Escritorio</h3>
                        <p className="text-xs text-neutral-200 mt-0.5">
                          Versión instalada v{installedVersion} · Mantén tu sistema al día con mejoras de velocidad, visor 3D y funciones nuevas.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        leftIcon={<Download className="h-4 w-4 text-primary-700" />}
                        onClick={() =>
                          void api
                            .get<Record<string, unknown>>('/settings/backup')
                            .then((data) => {
                              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `respaldo-novafurniture-${new Date().toISOString().slice(0, 10)}.json`;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                              toastHelpers.success('Respaldo JSON descargado');
                            })
                            .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo exportar'))
                        }
                      >
                        Respaldo JSON
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        leftIcon={<Rocket className="h-4 w-4 text-primary-700" />}
                        onClick={() => setUpdateModalOpen(true)}
                      >
                        Buscar actualizaciones
                      </Button>
                    </div>
                  </div>
                </div>
                <CardContent className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">Instalación automática</p>
                    <p className="mt-1 text-neutral-500">
                      Cuando haya una versión nueva disponible podrás descargarla e instalarla directamente desde aquí sin perder tus datos.
                    </p>
                  </div>
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">Respaldo y compatibilidad</p>
                    <p className="mt-1 text-neutral-500">
                      Todas las actualizaciones conservan tu catálogo, clientes, créditos, contratos y licencia activa.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end">
            <Button type="submit" size="lg" leftIcon={<Save className="h-4 w-4" />} loading={updateSettings.isPending}>
              Guardar toda la configuración
            </Button>
          </div>
        </form>
      )}

      <UpdateModal
        isOpen={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
      />
    </div>
  );
}

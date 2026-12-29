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
import { CURRENT_APP_VERSION, GITHUB_REPO, UpdateModal } from '@components/updates/UpdateModal';
import { useSeedDemo, useSettings, useTestAI, useUpdateSettings } from '@hooks/useApi';
import type { AIProviderStatus, BusinessSettings } from '@lib/types';
import {
  BrainCircuit,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  KeyRound,
  MonitorDown,
  Rocket,
  Save,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';

type AIProviderKey = 'gemini' | 'openai' | 'groq' | 'cohere';

const PROVIDER_CARDS: {
  id: AIProviderKey;
  title: string;
  subtitle: string;
  placeholder: string;
  hint: string;
  accent: string;
}[] = [
  {
    id: 'gemini',
    title: 'Google Gemini',
    subtitle: 'Recomendado · Alta precisión en Foto → 3D y JSON',
    placeholder: 'AIzaSy...',
    hint: 'Obtén tu key en Google AI Studio (aistudio.google.com)',
    accent: 'from-blue-500/15 to-indigo-500/10 border-blue-200 dark:border-blue-900/60',
  },
  {
    id: 'openai',
    title: 'OpenAI GPT-4o',
    subtitle: 'Visión avanzada · gpt-4o-mini / gpt-4o',
    placeholder: 'sk-proj-...',
    hint: 'Disponible en platform.openai.com',
    accent: 'from-emerald-500/15 to-teal-500/10 border-emerald-200 dark:border-emerald-900/60',
  },
  {
    id: 'groq',
    title: 'Groq Cloud',
    subtitle: 'Inferencia ultrarrápida · Llama Vision',
    placeholder: 'gsk_...',
    hint: 'Disponible en console.groq.com',
    accent: 'from-orange-500/15 to-amber-500/10 border-orange-200 dark:border-orange-900/60',
  },
  {
    id: 'cohere',
    title: 'Cohere Command',
    subtitle: 'Command A · Análisis multimodal',
    placeholder: 'cohere-key...',
    hint: 'Disponible en dashboard.cohere.com',
    accent: 'from-purple-500/15 to-fuchsia-500/10 border-purple-200 dark:border-purple-900/60',
  },
];

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();
  const seedDemo = useSeedDemo();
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
  const [updateDemoMode, setUpdateDemoMode] = useState(false);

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
        creditTerms: settings.creditTerms,
        warranty: settings.warranty,
        privacy: settings.privacy,
        seller_max_discount_pct: settings.seller_max_discount_pct,
        quote_valid_days: settings.quote_valid_days,
        whatsapp_prefix: settings.whatsapp_prefix,
        ai_provider: settings.ai_provider ?? 'auto',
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

    try {
      await updateSettings.mutateAsync({
        ...values,
        seller_max_discount_pct: Number(values.seller_max_discount_pct ?? 10),
        quote_valid_days: Number(values.quote_valid_days ?? 15),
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

  const handleSeedDemo = async () => {
    try {
      const res = await seedDemo.mutateAsync();
      toastHelpers.success(`Catálogo demo listo: ${res.products_created} muebles 3D y ${res.customers_created} clientes nuevos`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'Error al cargar datos demo');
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
              onClick={() => {
                setUpdateDemoMode(false);
                setUpdateModalOpen(true);
              }}
            >
              Buscar actualizaciones
            </Button>
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => void handleSeedDemo()}
              loading={seedDemo.isPending}
            >
              Cargar catálogo demo 3D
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
                <MonitorDown className="mr-2 inline h-4 w-4" /> Escritorio &amp; GitHub
              </TabsTrigger>
            </TabsList>

            <TabsContent value="ia" className="space-y-5">
              {/* Summary banner */}
              <div className="rounded-2xl border border-primary-200/80 bg-gradient-to-r from-[#231c18] via-[#34231b] to-[#6a311c] p-5 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20">
                      <KeyRound className="h-6 w-6 text-amber-300" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-200">Centro de Llaves de IA</p>
                      <h2 className="text-lg font-bold">
                        {configuredCount} de 4 proveedores configurados
                      </h2>
                      <p className="text-xs text-neutral-300">
                        {configuredCount > 0
                          ? 'El modo Automático intenta primero tu proveedor preferido y usa los demás como respaldo.'
                          : 'Agrega al menos una API Key (por ejemplo Google Gemini) para activar Foto → 3D y Asistente.'}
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
                    Probar proveedor activo
                  </Button>
                </div>
              </div>

              {/* Priority card */}
              <Card>
                <CardHeader
                  title="Prioridad de proveedor"
                  description="Cada IA usa automáticamente su mejor modelo compatible (sin necesidad de escribir nombres de modelo)"
                />
                <CardContent>
                  <FormField
                    control={form.control}
                    name="ai_provider"
                    label="Proveedor prioritario"
                    type="select"
                    options={[
                      { value: 'auto', label: 'Automático (elige el mejor disponible)' },
                      { value: 'gemini', label: 'Google Gemini' },
                      { value: 'openai', label: 'OpenAI' },
                      { value: 'groq', label: 'Groq Cloud' },
                      { value: 'cohere', label: 'Cohere' },
                    ]}
                  />
                </CardContent>
              </Card>

              {/* 4 Provider Cards showing Saved vs Missing */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 stagger-in">
                {PROVIDER_CARDS.map((card) => {
                  const info = providersStatus?.[card.id];
                  const isConfigured = Boolean(info?.configured);
                  const visible = showKey[card.id];
                  return (
                    <Card
                      key={card.id}
                      className={`bg-gradient-to-br ${card.accent} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-50">{card.title}</h3>
                              {statusBadge(info)}
                            </div>
                            <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">{card.subtitle}</p>
                          </div>
                          {isConfigured ? (
                            <CheckCircle2 className="h-5 w-5 text-success-DEFAULT shrink-0" />
                          ) : (
                            <ShieldAlert className="h-5 w-5 text-neutral-400 shrink-0" />
                          )}
                        </div>

                        {/* Current Key State */}
                        <div className="rounded-xl border border-black/10 bg-white/80 px-3 py-2.5 text-xs dark:border-white/10 dark:bg-neutral-900/75 space-y-1">
                          {isConfigured ? (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-neutral-500">Llave activa:</span>
                                <span className="font-mono font-bold text-neutral-900 dark:text-neutral-100">
                                  {info?.masked_key ?? '••••••••'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 text-[11px] text-neutral-500">
                                {info?.has_db_key && <span>• Guardada en BD ({info.db_masked_key})</span>}
                                {info?.has_env_key && <span>• Variable .env ({info.env_masked_key})</span>}
                              </div>
                            </>
                          ) : (
                            <p className="text-neutral-500 dark:text-neutral-400">
                              No hay llave guardada ni configurada en el servidor para {card.title}.
                            </p>
                          )}
                        </div>

                        {/* Input to add / replace key */}
                        <div className="space-y-2">
                          <div className="relative flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type={visible ? 'text' : 'password'}
                                value={keyDrafts[card.id]}
                                onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))}
                                placeholder={
                                  info?.has_db_key
                                    ? 'Pegar nueva key para reemplazar...'
                                    : card.placeholder
                                }
                                aria-label={`API Key de ${card.title}`}
                                className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 pr-9 text-xs font-mono dark:border-neutral-700 dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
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
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{card.hint}</p>
                        </div>

                        {/* Card actions */}
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/5 dark:border-white/5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={(!isConfigured && !keyDrafts[card.id].trim()) || testingProvider === card.id}
                            loading={testingProvider === card.id}
                            leftIcon={<Zap className="h-3.5 w-3.5" />}
                            onClick={() => void handleTestAI(card.id)}
                          >
                            Probar {card.title.split(' ')[0]}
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
                              Borrar de BD
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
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
                      name="branch_lat"
                      label="Latitud de sucursal (opcional)"
                      type="number"
                      placeholder="Se calcula automáticamente del domicilio"
                    />
                    <FormField
                      control={form.control}
                      name="branch_lng"
                      label="Longitud de sucursal (opcional)"
                      type="number"
                      placeholder="Se calcula automáticamente del domicilio"
                    />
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
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                      label="Vigencia de cotizaciones (días)"
                      type="number"
                      min={1}
                      max={90}
                    />
                    <FormField
                      control={form.control}
                      name="whatsapp_prefix"
                      label="Prefijo telefónico WhatsApp"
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
            </TabsContent>

            <TabsContent value="desktop" className="space-y-5">
              <Card className="overflow-hidden border-primary-200 dark:border-primary-900/60">
                <div className="nova-gradient-hero p-6 text-white rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <BrandLogo size="xl" animated />
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                          <GitBranch className="h-3.5 w-3.5" /> {GITHUB_REPO}
                        </span>
                        <h3 className="mt-2 text-2xl font-extrabold tracking-tight">Nova Furniture Desktop (.exe)</h3>
                        <p className="text-xs text-neutral-200 mt-0.5">
                          Versión v{CURRENT_APP_VERSION} · Soporte nativo Electron + instalador Windows y actualizaciones automáticas desde GitHub Releases.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        leftIcon={<Rocket className="h-4 w-4 text-primary-700" />}
                        onClick={() => {
                          setUpdateDemoMode(false);
                          setUpdateModalOpen(true);
                        }}
                      >
                        Buscar en GitHub
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="border-white/30 text-white hover:bg-white/10"
                        leftIcon={<Sparkles className="h-4 w-4" />}
                        onClick={() => {
                          setUpdateDemoMode(true);
                          setUpdateModalOpen(true);
                        }}
                      >
                        Vista previa de actualización
                      </Button>
                    </div>
                  </div>
                </div>
                <CardContent className="pt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3.5">
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">Compilar instalador .exe</p>
                    <p className="mt-1 font-mono text-primary-700 dark:text-primary-300">npm run electron:exe</p>
                    <p className="mt-1 text-neutral-500">Genera instalador NSIS y ejecutable portátil en dist-electron/.</p>
                  </div>
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3.5">
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">Publicar Release en GitHub</p>
                    <p className="mt-1 font-mono text-primary-700 dark:text-primary-300">npm run electron:publish</p>
                    <p className="mt-1 text-neutral-500">Sube el .exe y latest.yml a GitHub Releases para auto-actualizar.</p>
                  </div>
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3.5">
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">Motor Python Integrado</p>
                    <p className="mt-1 font-mono text-emerald-700 dark:text-emerald-400">FastAPI + MongoDB</p>
                    <p className="mt-1 text-neutral-500">Al abrir la app de escritorio, verifica e inicia la API local en el puerto 8000.</p>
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
        demoTrigger={updateDemoMode}
      />
    </div>
  );
}

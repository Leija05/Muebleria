import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout';
import { Card, CardContent, CardHeader, Button, FormField, toastHelpers } from '@components/ui';
import { useSeedDemo, useSettings, useTestAI, useUpdateSettings } from '@hooks/useApi';
import type { BusinessSettings } from '@lib/types';
import { Save, Sparkles, Building2, FileText, Sliders, BrainCircuit, KeyRound, CheckCircle2 } from 'lucide-react';

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();
  const seedDemo = useSeedDemo();
  const testAI = useTestAI();

  const form = useForm<BusinessSettings>();

  useEffect(() => {
    if (settings) {
      form.reset(settings);
    }
  }, [settings, form]);

  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      await updateSettings.mutateAsync({
        ...values,
        iva_pct: Number(values.iva_pct ?? 16),
        seller_max_discount_pct: Number(values.seller_max_discount_pct ?? 10),
        quote_valid_days: Number(values.quote_valid_days ?? 15),
      });
      toastHelpers.success('Configuración de la mueblería guardada');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la configuración');
    }
  });

  const handleTestAI = async () => {
    try {
      const res = await testAI.mutateAsync();
      toastHelpers.success(`IA conectada: ${res.provider} (${res.model})`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo conectar con la IA');
    }
  };

  const handleSeedDemo = async () => {
    try {
      const res = await seedDemo.mutateAsync();
      toastHelpers.success(`Catálogo inicializado: ${res.products_created} muebles 3D y ${res.customers_created} clientes nuevos`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'Error al cargar datos demo');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuración del negocio"
        description="Personaliza identidad de la tienda, textos legales de contratos/pagarés y reglas comerciales"
        actions={
          <Button type="button" variant="outline" leftIcon={<Sparkles className="h-4 w-4" />} onClick={() => void handleSeedDemo()} loading={seedDemo.isPending}>
            Cargar catálogo demo 3D
          </Button>
        }
      />

      {isLoading ? (
        <Card><div className="h-64 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" /></Card>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          <Card>
            <CardHeader
              title="Identidad de la mueblería"
              description="Estos datos aparecen en el sistema, notas de venta, contratos y recibos"
              action={<Building2 className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField control={form.control} name="name" label="Nombre comercial" required />
                <FormField control={form.control} name="legalName" label="Razón social / Dueño (para Pagaré)" required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField control={form.control} name="phone" label="Teléfono" required />
                <FormField control={form.control} name="city" label="Ciudad y Estado" required />
                <FormField control={form.control} name="rfc" label="RFC Emisor (SAT)" placeholder="XAXX010101000" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <FormField control={form.control} name="regimen_fiscal" label="Régimen Fiscal SAT" placeholder="601" />
                <FormField control={form.control} name="cp_expedicion" label="CP Expedición" placeholder="88000" />
                <FormField control={form.control} name="iva_pct" label="IVA (%)" type="number" min={0} max={25} />
                <FormField
                  control={form.control}
                  name="pac_provider"
                  label="Conector PAC (CFDI)"
                  type="select"
                  options={[
                    { value: 'sandbox', label: 'Pre-CFDI / Pruebas' },
                    { value: 'facturama', label: 'Facturama' },
                    { value: 'finkok', label: 'Finkok' },
                    { value: 'sw_sapien', label: 'SW Sapien' },
                  ]}
                />
              </div>
              <FormField control={form.control} name="address" label="Domicilio completo" required />
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Reglas comerciales"
              description="Límites operativos y WhatsApp"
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

          <Card>
            <CardHeader
              title="Inteligencia artificial · Foto a modelo 3D"
              description="Conecta Gemini o OpenAI para analizar fotos de muebles, generar modelos 3D detallados, redactar descripciones y responder dudas del negocio"
              action={<BrainCircuit className="h-5 w-5 text-primary-700" />}
            />
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50/70 px-4 py-3 text-sm text-primary-900 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-200">
                <KeyRound className="h-4 w-4 shrink-0" />
                <span>
                  {settings?.has_ai_api_key
                    ? 'Llave configurada. Déjala en blanco para conservarla o guárdala de nuevo para reemplazarla.'
                    : 'Aún no hay llave configurada. Obtén una en Google AI Studio (Gemini) o en OpenAI Platform.'}
                </span>
                {settings?.has_ai_api_key && <CheckCircle2 className="ml-auto h-4 w-4 text-success-DEFAULT" />}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="ai_provider"
                  label="Proveedor de IA"
                  type="select"
                  options={[
                    { value: 'gemini', label: 'Google Gemini (recomendado, visión + JSON)' },
                    { value: 'openai', label: 'OpenAI (GPT-4o / GPT-4o mini)' },
                  ]}
                />
                <FormField
                  control={form.control}
                  name="ai_model"
                  label="Modelo"
                  placeholder="gemini-2.5-flash o gpt-4o-mini"
                  helperText="Deja el predeterminado o elige un modelo compatible con visión de tu proveedor"
                />
              </div>
              <FormField
                control={form.control}
                name="ai_api_key"
                label="API Key"
                type="password"
                placeholder={settings?.has_ai_api_key ? '•••••••• (guardada, escribe otra para cambiarla)' : 'Pega tu API key aquí'}
                helperText="La llave se guarda en el servidor y nunca se envía de vuelta al navegador en texto plano"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  Guarda la configuración antes de probar la conexión.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  loading={testAI.isPending}
                  onClick={() => void handleTestAI()}
                >
                  Probar conexión de IA
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" leftIcon={<Save className="h-4 w-4" />} loading={updateSettings.isPending}>
              Guardar configuración
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

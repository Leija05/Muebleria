import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout';
import { Card, CardContent, CardHeader, Button, FormField, toastHelpers } from '@components/ui';
import { useSeedDemo, useSettings, useUpdateSettings } from '@hooks/useApi';
import type { BusinessSettings } from '@lib/types';
import { Save, Sparkles, Building2, FileText, Sliders } from 'lucide-react';

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();
  const seedDemo = useSeedDemo();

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
        seller_max_discount_pct: Number(values.seller_max_discount_pct ?? 10),
        quote_valid_days: Number(values.quote_valid_days ?? 15),
      });
      toastHelpers.success('Configuración de la mueblería guardada');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la configuración');
    }
  });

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
                <FormField control={form.control} name="rfc" label="RFC (opcional)" />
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

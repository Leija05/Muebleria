import 'package:flutter/material.dart';

import '../design_system.dart';

enum FirstRunTutorialChoice { completed, fullGuide }

class _TutorialStep {
  final String title;
  final String description;
  final List<String> points;
  final IconData icon;

  const _TutorialStep(this.title, this.description, this.points, this.icon);
}

Future<FirstRunTutorialChoice?> showFirstRunTutorial(
  BuildContext context, {
  required String role,
}) async {
  final isDriver = role == 'repartidor';
  final isSeller = role == 'vendedor';
  final isCollector = role == 'cobrador';
  final isWarehouse = role == 'bodega';
  final steps = isDriver
      ? const [
          _TutorialStep(
            'Tu ruta del día',
            'Consulta entregas pendientes, teléfonos del cliente, croquis y muebles que llevas en la unidad.',
            ['Toca En ruta para iniciar rastreo GPS.', 'Al entregar, captura quién recibe y su firma digital.'],
            Icons.local_shipping_outlined,
          ),
          _TutorialStep(
            'Cobros y retorno a sucursal',
            'Si recibes abonos o liquidaciones en domicilio, repórtalos directo desde la app.',
            ['Indica monto exacto y forma de pago.', 'Al volver a sucursal, el rastreo GPS se detiene automáticamente.'],
            Icons.payments_outlined,
          ),
        ]
      : isCollector
          ? const [
              _TutorialStep(
                'Cobranza y vencidos',
                'Consulta cuentas con atraso ordenadas por prioridad y registra abonos en tienda o visita.',
                ['Aplica pagos totales o parciales al instante.', 'Concilia los cobros reportados por los repartidores.'],
                Icons.payments_outlined,
              ),
              _TutorialStep(
                'Historial y recordatorios',
                'Abre cualquier folio para revisar calendario de abonos, saldo restante y recibos.',
                ['Envía recordatorios claros al cliente.', 'Usa la capacitación práctica para probar sin tocar datos reales.'],
                Icons.receipt_long_outlined,
              ),
            ]
          : isWarehouse
              ? const [
                  _TutorialStep(
                    'Inventario y existencias',
                    'Monitorea stock físico, piezas apartadas y productos con existencia por debajo del mínimo.',
                    ['Registra entradas y salidas manuales con motivo.', 'Recibe órdenes de compra para sumar inventario automáticamente.'],
                    Icons.inventory_2_outlined,
                  ),
                  _TutorialStep(
                    'Compras CPP y entregas',
                    'Registra proveedores, genera pedidos de compra y supervisa evidencias firmadas.',
                    ['En práctica creamos un Proveedor y Cliente de Prueba temporales.', 'Al terminar todo vuelve exactamente a la normalidad.'],
                    Icons.storefront_outlined,
                  ),
                ]
              : isSeller
                  ? const [
                      _TutorialStep(
                        'Nueva venta rápida',
                        'Arma pedidos desde el catálogo calculando descuento automático de contado (hasta 20%) o planes a crédito.',
                        ['Preseleccionamos el Cliente de Prueba en modo capacitación.', 'Confirma carrito, enganche y abonos en segundos.'],
                        Icons.add_shopping_cart_outlined,
                      ),
                      _TutorialStep(
                        'Ventas y seguimiento',
                        'Revisa folios, abonos aplicados, saldos pendientes y el avance de cada entrega.',
                        ['Consulta el estado entregado o programado por venta.', 'Al salir de la práctica todo registro temporal se borra.'],
                        Icons.receipt_long_outlined,
                      ),
                      _TutorialStep(
                        'Estudio IA 3D',
                        'Toma o sube fotos de muebles para generar modelos 3D completos y textos comerciales para WhatsApp.',
                        ['Detecta muebles visibles en la foto automáticamente.', 'Comparte fichas atractivas con tus clientes.'],
                        Icons.auto_awesome_outlined,
                      ),
                    ]
                  : const [
                      _TutorialStep(
                        'Panel ejecutivo y alertas',
                        'El inicio resume ventas del día, cobranza, cuentas por pagar (CPP) y alertas en tiempo real.',
                        ['Supervisa KPIs diarios y vendedores destacados.', 'La campana notifica entregas confirmadas y pagos reportados.'],
                        Icons.space_dashboard_outlined,
                      ),
                      _TutorialStep(
                        'Ventas, crédito y Estudio IA 3D',
                        'Gestiona ventas de contado/crédito con descuento automático y modela muebles en 3D desde fotos.',
                        ['Abre cualquier folio para ver pagos, entregas y saldo.', 'La práctica usa un Cliente y Proveedor de Prueba aislados.'],
                        Icons.account_balance_wallet_outlined,
                      ),
                      _TutorialStep(
                        'Compras CPP, entregas y seguridad',
                        'Administra proveedores, órdenes CPP, rutas con GPS en vivo y control total de usuarios.',
                        ['Cada paso de la capacitación valida tus acciones reales.', 'Al concluir o salir, todo vuelve exactamente a la normalidad.'],
                        Icons.verified_user_outlined,
                      ),
                    ];

  final roleTitle = isDriver
      ? 'Capacitación · Repartidor'
      : isCollector
          ? 'Capacitación · Cobranza'
          : isWarehouse
              ? 'Capacitación · Bodega'
              : isSeller
                  ? 'Capacitación · Vendedor'
                  : 'Capacitación · Administrador';

  return showDialog<FirstRunTutorialChoice>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) {
      var index = 0;
      return StatefulBuilder(
        builder: (context, setDialogState) {
          final active = steps[index];
          final scheme = Theme.of(context).colorScheme;
          return PopScope(
            canPop: false,
            child: Dialog(
              insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(28),
                side: BorderSide(color: AppColors.gold.withValues(alpha: .35)),
              ),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(22, 20, 22, 18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: scheme.primaryContainer,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.school_outlined, size: 14, color: scheme.onPrimaryContainer),
                              const SizedBox(width: 6),
                              Text(
                                roleTitle,
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  color: scheme.onPrimaryContainer,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Spacer(),
                        Text(
                          '${index + 1} / ${steps.length}',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: scheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: (index + 1) / steps.length,
                        minHeight: 5,
                      ),
                    ),
                    const SizedBox(height: 18),
                    Flexible(
                      child: SingleChildScrollView(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            AnimatedSwitcher(
                              duration: MediaQuery.of(context).disableAnimations
                                  ? Duration.zero
                                  : const Duration(milliseconds: 240),
                      transitionBuilder: (child, anim) => FadeTransition(
                        opacity: anim,
                        child: SlideTransition(
                          position: Tween<Offset>(
                            begin: const Offset(0.03, 0),
                            end: Offset.zero,
                          ).animate(anim),
                          child: child,
                        ),
                      ),
                      child: Column(
                        key: ValueKey(active.title),
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 52,
                            height: 52,
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [AppColors.brand, AppColors.brandDark],
                              ),
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: [
                                BoxShadow(
                                  color: AppColors.brand.withValues(alpha: .28),
                                  blurRadius: 14,
                                  offset: const Offset(0, 6),
                                ),
                              ],
                            ),
                            child: Icon(active.icon, color: Colors.white),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            active.title,
                            style: Theme.of(context)
                                .textTheme
                                .headlineSmall
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            active.description,
                            style: Theme.of(context)
                                .textTheme
                                .bodyMedium
                                ?.copyWith(color: scheme.onSurfaceVariant, height: 1.4),
                          ),
                          const SizedBox(height: 12),
                          for (final point in active.points)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(Icons.check_circle_rounded, size: 18, color: AppColors.success),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      point,
                                      style: Theme.of(context).textTheme.bodySmall?.copyWith(height: 1.35),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.success.withValues(alpha: .08),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.success.withValues(alpha: .28)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              const Icon(Icons.science_outlined, size: 17, color: AppColors.success),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'Práctica guiada sin riesgo: al finalizar se borran todos los datos de prueba.',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: scheme.onSurface,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          FilledButton.tonalIcon(
                            onPressed: () =>
                                Navigator.of(dialogContext).pop(FirstRunTutorialChoice.fullGuide),
                            icon: const Icon(Icons.play_circle_outline_rounded, size: 19),
                            label: const Text('Iniciar capacitación paso a paso'),
                          ),
                        ],
                      ),
                    ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () =>
                              Navigator.of(dialogContext).pop(FirstRunTutorialChoice.completed),
                          child: const Text('Omitir'),
                        ),
                        const Spacer(),
                        if (index > 0)
                          TextButton.icon(
                            onPressed: () => setDialogState(() => index--),
                            icon: const Icon(Icons.arrow_back, size: 18),
                            label: const Text('Atrás'),
                          ),
                        const SizedBox(width: 6),
                        FilledButton.icon(
                          onPressed: () {
                            if (index == steps.length - 1) {
                              Navigator.of(dialogContext).pop(FirstRunTutorialChoice.completed);
                            } else {
                              setDialogState(() => index++);
                            }
                          },
                          icon: Icon(
                            index == steps.length - 1 ? Icons.check : Icons.arrow_forward,
                            size: 18,
                          ),
                          label: Text(index == steps.length - 1 ? 'Solo empezar' : 'Siguiente'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      );
    },
  );
}

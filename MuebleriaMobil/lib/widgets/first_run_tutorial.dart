import 'package:flutter/material.dart';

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
            'Tu inicio',
            'Aquí encuentras las entregas que tienes asignadas y accesos rápidos a tus tareas.',
            ['Revisa el cliente, el domicilio y los muebles del pedido.', 'Consulta tu lista durante el recorrido.'],
            Icons.home_outlined,
          ),
          _TutorialStep(
            'Ruta y entrega',
            'Abre la ubicación y actualiza el estado conforme avances con el pedido.',
            ['Pulsa En ruta para comenzar el recorrido.', 'Al entregar, indica quién recibió y guarda su firma.'],
            Icons.map_outlined,
          ),
          _TutorialStep(
            'Cobros y evidencia',
            'Si recibes dinero en domicilio, repórtalo para que la oficina pueda conciliarlo.',
            ['Indica el monto y la forma de pago.', 'La administración recibe el aviso junto con la entrega confirmada.'],
            Icons.payments_outlined,
          ),
        ]
      : isCollector
          ? const [
              _TutorialStep(
                'Cobranza y vencidos',
                'Consulta cuentas con atraso y registra abonos en tienda o visita.',
                ['Aplica pagos totales o parciales al instante.', 'Concilia los cobros que reportan los repartidores.'],
                Icons.payments_outlined,
              ),
              _TutorialStep(
                'Ventas y saldos',
                'Revisa el historial de abonos y calendario de cualquier venta.',
                ['Verifica el progreso pagado y fechas de corte.', 'Usa la guía completa para practicar sin afectar datos reales.'],
                Icons.receipt_long_outlined,
              ),
            ]
          : isWarehouse
              ? const [
                  _TutorialStep(
                    'Inventario y existencias',
                    'Monitorea stock físico, apartados y productos con existencia baja.',
                    ['Registra entradas y salidas manuales con motivo.', 'Recibe órdenes de compra para sumar inventario automáticamente.'],
                    Icons.inventory_2_outlined,
                  ),
                  _TutorialStep(
                    'Entregas y rutas',
                    'Revisa entregas pendientes, asignadas y sus evidencias firmadas.',
                    ['La guía completa crea datos de práctica y los borra al salir.', 'Todo regresa exactamente a la normalidad.'],
                    Icons.local_shipping_outlined,
                  ),
                ]
              : isSeller
                  ? const [
                      _TutorialStep(
                        'Nueva venta',
                        'Busca muebles en el catálogo y revisa el precio antes de agregarlos al pedido.',
                        ['Elige contado o crédito para ver el precio correcto.', 'Confirma cantidades y cliente antes de registrar.'],
                        Icons.add_shopping_cart_outlined,
                      ),
                      _TutorialStep(
                        'Ventas y clientes',
                        'Consulta folios, productos y datos de compradores desde los módulos de ventas y clientes.',
                        ['Abre una venta para revisar sus pagos y entregas.', 'La guía completa crea un Cliente de Prueba y lo elimina al terminar.'],
                        Icons.receipt_long_outlined,
                      ),
                      _TutorialStep(
                        'Estudio IA 3D',
                        'Captura fotos de muebles para generar modelos 3D completos y descripciones de venta.',
                        ['Detecta todos los muebles visibles en las fotos.', 'Guárdalos directo al catálogo.'],
                        Icons.auto_awesome_outlined,
                      ),
                    ]
                  : const [
                      _TutorialStep(
                        'Inicio y avisos',
                        'El inicio resume ventas, cobranza, CPP e inventario con alertas en tiempo real.',
                        ['Revisa ventas, saldos y entregas pendientes.', 'Las notificaciones informan de entregas y pagos nuevos.'],
                        Icons.space_dashboard_outlined,
                      ),
                      _TutorialStep(
                        'Ventas y Estudio IA 3D',
                        'Consulta operaciones de contado y crédito, y modela muebles en 3D desde fotografías.',
                        ['Abre un folio para ver productos, pagos y entregas.', 'La guía completa usa un Cliente de Prueba temporal.'],
                        Icons.account_balance_wallet_outlined,
                      ),
                      _TutorialStep(
                        'Inventario, compras y entregas',
                        'Administra proveedores, pedidos CPP, rutas, firmas y evidencias.',
                        ['Al terminar o salir de la guía se borra todo lo de práctica.', 'Los formularios prellenan solo los campos mínimos.'],
                        Icons.inventory_2_outlined,
                      ),
                    ];

  return showDialog<FirstRunTutorialChoice>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) {
      var index = 0;
      return StatefulBuilder(
        builder: (context, setDialogState) {
          final active = steps[index];
          return PopScope(
            canPop: false,
            child: Dialog(
              insetPadding: const EdgeInsets.symmetric(horizontal: 22, vertical: 28),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(22, 20, 22, 18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            isDriver
                                ? 'Guía del repartidor'
                                : isCollector
                                    ? 'Guía de cobranza'
                                    : isWarehouse
                                        ? 'Guía de bodega'
                                        : isSeller
                                            ? 'Guía del vendedor'
                                            : 'Guía del administrador',
                            style: Theme.of(context).textTheme.labelLarge?.copyWith(
                                  color: Theme.of(context).colorScheme.primary,
                                  fontWeight: FontWeight.w800,
                                ),
                          ),
                        ),
                        Text('${index + 1} / ${steps.length}'),
                      ],
                    ),
                    const SizedBox(height: 14),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(value: (index + 1) / steps.length, minHeight: 5),
                    ),
                    const SizedBox(height: 22),
                    AnimatedSwitcher(
                      duration: MediaQuery.of(context).disableAnimations
                          ? Duration.zero
                          : const Duration(milliseconds: 220),
                      child: Column(
                        key: ValueKey(active.title),
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 52,
                            height: 52,
                            decoration: BoxDecoration(
                              color: Theme.of(context).colorScheme.primaryContainer,
                              borderRadius: BorderRadius.circular(17),
                            ),
                            child: Icon(active.icon, color: Theme.of(context).colorScheme.primary),
                          ),
                          const SizedBox(height: 15),
                          Text(active.title, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                          const SizedBox(height: 7),
                          Text(active.description, style: Theme.of(context).textTheme.bodyMedium),
                          const SizedBox(height: 13),
                          for (final point in active.points)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(Icons.check_circle_rounded, size: 18, color: Theme.of(context).colorScheme.primary),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(point, style: Theme.of(context).textTheme.bodySmall)),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () => Navigator.of(dialogContext).pop(FirstRunTutorialChoice.fullGuide),
                        icon: const Icon(Icons.touch_app_outlined, size: 18),
                        label: const Text('Ver guía completa interactiva'),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () => Navigator.of(dialogContext).pop(FirstRunTutorialChoice.completed),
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
                          icon: Icon(index == steps.length - 1 ? Icons.check : Icons.arrow_forward, size: 18),
                          label: Text(index == steps.length - 1 ? 'Comenzar' : 'Siguiente'),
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

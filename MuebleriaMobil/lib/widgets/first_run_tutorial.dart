import 'package:flutter/material.dart';

class _TutorialStep {
  final String title;
  final String description;
  final List<String> points;
  final IconData icon;

  const _TutorialStep(this.title, this.description, this.points, this.icon);
}

Future<bool> showFirstRunTutorial(
  BuildContext context, {
  required bool isDriver,
}) async {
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
            ['Indica el monto y la forma de pago.', 'La administración recibirá el aviso junto con la entrega confirmada.'],
            Icons.payments_outlined,
          ),
        ]
      : const [
          _TutorialStep(
            'Inicio y avisos',
            'El inicio resume la operación y muestra los cambios importantes del negocio.',
            ['Revisa ventas, saldos y entregas pendientes.', 'Las notificaciones informan de entregas y pagos nuevos.'],
            Icons.space_dashboard_outlined,
          ),
          _TutorialStep(
            'Ventas y cobranza',
            'Consulta ventas de contado y crédito, sus pagos y el saldo de cada cliente.',
            ['Abre una venta para ver sus abonos y entregas.', 'Revisa en Cobranza los pagos reportados desde domicilio.'],
            Icons.account_balance_wallet_outlined,
          ),
          _TutorialStep(
            'Entregas e inventario',
            'Sigue los pedidos, consulta existencias y revisa las compras de muebles.',
            ['En Entregas verás rutas, firmas y evidencia.', 'Inventario muestra existencias y movimientos.'],
            Icons.inventory_2_outlined,
          ),
          _TutorialStep(
            'Usuarios y reportes',
            'Administra el acceso del equipo y consulta la actividad general.',
            ['Las cuentas nuevas son de administrador o repartidor.', 'Reportes y el asistente ayudan con consultas del negocio.'],
            Icons.manage_accounts_outlined,
          ),
        ];

  final result = await showDialog<bool>(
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
                            isDriver ? 'Guía del repartidor' : 'Guía del administrador',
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
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () => Navigator.of(dialogContext).pop(true),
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
                              Navigator.of(dialogContext).pop(true);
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
  return result == true;
}

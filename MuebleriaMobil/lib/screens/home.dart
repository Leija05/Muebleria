import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../offline_queue.dart';
import '../services/mobile_updater.dart';
import '../widgets/action_success.dart';
import '../widgets/first_run_tutorial.dart';
import '../widgets/nova_logo.dart';
import '../widgets/update_sheet.dart';
import 'ai_studio.dart';
import 'cash.dart';
import 'collections.dart';
import 'dashboard.dart';
import 'deliveries.dart';
import 'inventory.dart';
import 'profile.dart';
import 'sales.dart';
import 'warranties.dart';

class _TabItem {
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final Widget Function() builder;

  const _TabItem({
    required this.label,
    required this.icon,
    required this.selectedIcon,
    required this.builder,
  });
}

class _GuideStep {
  final String label;
  final String title;
  final String description;
  final String actionHint;
  final String? expectedAction;

  const _GuideStep({
    required this.label,
    required this.title,
    required this.description,
    required this.actionHint,
    this.expectedAction,
  });
}

class Home extends StatefulWidget {
  const Home({super.key});

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int _index = 0;
  Future<AlertsData>? _alertsFuture;
  AlertsData? _lastAlerts;
  Timer? _alertsTimer;
  bool _tutorialShown = false;
  bool _interactiveGuide = false;
  int _guideStep = 0;
  final Set<int> _completedGuideSteps = <int>{};

  List<_GuideStep> get _guideSteps {
    switch (Session.role) {
      case 'admin':
        return const [
          _GuideStep(
            label: 'Inicio',
            title: '1. Panel ejecutivo y KPIs',
            description: 'Supervisa ventas del día, cartera por cobrar, vencidos y stock bajo en tiempo real.',
            actionHint: 'Explora los indicadores de hoy o pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Ventas',
            title: '2. Registra una venta de práctica',
            description: 'El carrito ya viene listo con tu Cliente de Prueba y producto preseleccionado.',
            actionHint: 'Toca "+ Nueva venta", prueba Contado/Crédito y guarda para avanzar en automático.',
            expectedAction: 'sale_created',
          ),
          _GuideStep(
            label: 'Inventario',
            title: '3. Proveedores CPP',
            description: 'En Compras crea un proveedor temporal para luego registrar pedidos a Cuentas por Pagar.',
            actionHint: 'Entra a Inventario -> Compras y toca "Nuevo proveedor" para avanzar.',
            expectedAction: 'supplier_created',
          ),
          _GuideStep(
            label: 'Inventario',
            title: '4. Orden de compra de práctica',
            description: 'Registra una orden con el proveedor y mueble ya preseleccionados.',
            actionHint: 'Toca "Nueva compra" y guarda el pedido para avanzar.',
            expectedAction: 'purchase_created',
          ),
          _GuideStep(
            label: 'Entregas',
            title: '5. Rutas, GPS y firmas',
            description: 'Consulta pedidos asignados, abre mapa, activa seguimiento en vivo y recaba firma.',
            actionHint: 'Revisa los filtros de estado y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'IA 3D',
            title: '6. Estudio IA 3D',
            description: 'Toma o sube fotos de muebles para generar modelos 3D completos y textos comerciales.',
            actionHint: 'Explora la reconstrucción 3D o pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Cuenta',
            title: '7. Perfil, tema y cierre',
            description: 'Gestiona tu cuenta, licencia, tema claro/oscuro y actualizaciones.',
            actionHint: 'Pulsa Finalizar para borrar todos los registros de práctica.',
          ),
        ];
      case 'vendedor':
        return const [
          _GuideStep(
            label: 'Ventas',
            title: '1. Registra una venta de práctica',
            description: 'El Cliente de Prueba y producto ya están listos para que pruebes el punto de venta.',
            actionHint: 'Toca "+ Nueva venta" y guarda una venta de prueba para avanzar automáticamente.',
            expectedAction: 'sale_created',
          ),
          _GuideStep(
            label: 'Inventario',
            title: '2. Consulta existencias',
            description: 'Verifica disponibilidad real (stock menos apartados) antes de cerrar un pedido.',
            actionHint: 'Revisa filtros de stock y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Entregas',
            title: '3. Avance de entregas',
            description: 'Monitorea en tiempo real qué ventas ya fueron entregadas en domicilio.',
            actionHint: 'Consulta las entregas y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'IA 3D',
            title: '4. Estudio IA 3D y WhatsApp',
            description: 'Convierte fotos en modelos 3D y genera mensajes listos para enviar al cliente.',
            actionHint: 'Explora el estudio y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Cuenta',
            title: '5. Cierre de capacitación',
            description: 'Todo lo registrado en práctica se limpiará automáticamente.',
            actionHint: 'Pulsa Finalizar para limpiar y comenzar.',
          ),
        ];
      case 'repartidor':
        return const [
          _GuideStep(
            label: 'Entregas',
            title: '1. Ruta y rastreo GPS en vivo',
            description: 'Marca En ruta para enviar ubicación en tiempo real; al volver a sucursal se detiene solo.',
            actionHint: 'Revisa tus entregas programadas y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Entregas',
            title: '2. Firma digital y cobro en sitio',
            description: 'Al entregar, captura quién recibe, firma dentro del recuadro y reporta si hubo abono.',
            actionHint: 'Consulta las tarjetas de entrega y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Cuenta',
            title: '3. Tu cuenta de reparto',
            description: 'Revisa tu sesión, tema y actualizaciones disponibles.',
            actionHint: 'Pulsa Finalizar para completar la guía.',
          ),
        ];
      case 'cobrador':
        return const [
          _GuideStep(
            label: 'Cobranza',
            title: '1. Cartera vencida y abonos',
            description: 'Registra abonos en visita o concilia los pagos reportados por el repartidor.',
            actionHint: 'Revisa las cuentas pendientes y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Ventas',
            title: '2. Detalle de folios y saldos',
            description: 'Abre cualquier folio para revisar su historial de pagos y recibos.',
            actionHint: 'Consulta el historial y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Cuenta',
            title: '3. Cierre de capacitación',
            description: 'Tu perfil y sesión quedan listos para trabajar sin datos temporales.',
            actionHint: 'Pulsa Finalizar para limpiar y empezar.',
          ),
        ];
      default:
        return const [
          _GuideStep(
            label: 'Inventario',
            title: '1. Control de existencias',
            description: 'Consulta stock físico, apartados y ajusta entradas o salidas manuales.',
            actionHint: 'Revisa el catálogo y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Inventario',
            title: '2. Proveedor y orden CPP',
            description: 'En la pestaña Compras registra una orden de práctica con el proveedor preseleccionado.',
            actionHint: 'Ve a Compras y crea un pedido de prueba para avanzar automáticamente.',
            expectedAction: 'purchase_created',
          ),
          _GuideStep(
            label: 'Entregas',
            title: '3. Despacho y evidencias',
            description: 'Supervisa qué ventas ya tienen ruta asignada o firma de entrega.',
            actionHint: 'Consulta entregas y pulsa Siguiente.',
          ),
          _GuideStep(
            label: 'Cuenta',
            title: '4. Cierre de capacitación',
            description: 'Al finalizar se eliminarán la orden y los datos de prueba.',
            actionHint: 'Pulsa Finalizar para limpiar todo.',
          ),
        ];
    }
  }

  static const _aiTab = _TabItem(
    label: 'IA 3D',
    icon: Icons.auto_awesome_outlined,
    selectedIcon: Icons.auto_awesome,
    builder: AIStudioPage.new,
  );

  static const _accountTab = _TabItem(
    label: 'Cuenta',
    icon: Icons.person_outline,
    selectedIcon: Icons.person,
    builder: ProfilePage.new,
  );

  List<_TabItem> get _tabs {
    final role = Session.role;
    if (role == 'admin') {
      return [
        _TabItem(
          label: 'Inicio',
          icon: Icons.space_dashboard_outlined,
          selectedIcon: Icons.space_dashboard,
          builder: () => DashboardPage(onOpenTab: _openTabByLabel),
        ),
        const _TabItem(
          label: 'Ventas',
          icon: Icons.receipt_long_outlined,
          selectedIcon: Icons.receipt_long,
          builder: SalesPage.new,
        ),
        const _TabItem(
          label: 'Inventario',
          icon: Icons.inventory_2_outlined,
          selectedIcon: Icons.inventory_2,
          builder: InventoryPage.new,
        ),
        const _TabItem(
          label: 'Entregas',
          icon: Icons.local_shipping_outlined,
          selectedIcon: Icons.local_shipping,
          builder: DeliveriesPage.new,
        ),
        _aiTab,
        _accountTab,
      ];
    }
    if (role == 'vendedor') {
      return [
        const _TabItem(
          label: 'Ventas',
          icon: Icons.receipt_long_outlined,
          selectedIcon: Icons.receipt_long,
          builder: SalesPage.new,
        ),
        const _TabItem(
          label: 'Inventario',
          icon: Icons.inventory_2_outlined,
          selectedIcon: Icons.inventory_2,
          builder: InventoryPage.new,
        ),
        const _TabItem(
          label: 'Entregas',
          icon: Icons.local_shipping_outlined,
          selectedIcon: Icons.local_shipping,
          builder: DeliveriesPage.new,
        ),
        _aiTab,
        _accountTab,
      ];
    }
    if (role == 'cobrador') {
      return [
        const _TabItem(
          label: 'Cobranza',
          icon: Icons.payments_outlined,
          selectedIcon: Icons.payments,
          builder: CollectionsPage.new,
        ),
        const _TabItem(
          label: 'Ventas',
          icon: Icons.receipt_long_outlined,
          selectedIcon: Icons.receipt_long,
          builder: SalesPage.new,
        ),
        _aiTab,
        _accountTab,
      ];
    }
    if (role == 'repartidor') {
      return [
        const _TabItem(
          label: 'Entregas',
          icon: Icons.local_shipping_outlined,
          selectedIcon: Icons.local_shipping,
          builder: DeliveriesPage.new,
        ),
        _accountTab,
      ];
    }
    return [
      const _TabItem(
        label: 'Inventario',
        icon: Icons.inventory_2_outlined,
        selectedIcon: Icons.inventory_2,
        builder: InventoryPage.new,
      ),
      const _TabItem(
        label: 'Entregas',
        icon: Icons.local_shipping_outlined,
        selectedIcon: Icons.local_shipping,
        builder: DeliveriesPage.new,
      ),
      _aiTab,
      _accountTab,
    ];
  }

  @override
  void initState() {
    super.initState();
    _alertsFuture = _loadAlerts();
    unawaited(OfflineQueue.init().then((_) => OfflineQueue.flushAll()));
    Session.tourActionNotifier.addListener(_onTourAction);
    if (Session.tutorialPending) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _showFirstRunTutorial());
    } else if (!MobileUpdater.startupCheckAttempted) {
      MobileUpdater.startupCheckAttempted = true;
      Future<void>.delayed(const Duration(milliseconds: 1500), _checkStartupUpdate);
    }
    _alertsTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted && Session.isLoggedIn) {
        _refreshAlerts();
        if (OfflineQueue.countNotifier.value > 0) {
          unawaited(OfflineQueue.flushAll());
        }
      }
    });
  }

  Future<void> _checkStartupUpdate() async {
    if (!mounted || !Session.isLoggedIn) return;
    try {
      final info = await MobileUpdater.checkForApkUpdate();
      if (!mounted || !info.hasUpdate) return;
      if (await MobileUpdater.isVersionDismissed(info.latestVersion)) return;
      if (mounted) {
        await showUpdateCenterSheet(
          context,
          initialUpdate: info,
          autoStartDownload: !kIsWeb,
        );
      }
    } catch (_) {
      // Verificación silenciosa en inicio
    }
  }

  void _onTourAction() {
    if (!mounted || !_interactiveGuide || _guideStep >= _guideSteps.length) return;
    final raw = Session.tourActionNotifier.value;
    if (raw == null || raw.isEmpty) return;
    final action = raw.split('|').first;
    final current = _guideSteps[_guideStep];
    if (current.expectedAction == action) {
      setState(() {
        _completedGuideSteps.add(_guideStep);
        if (_guideStep + 1 < _guideSteps.length) {
          _guideStep++;
          final nextTab = _tabs.indexWhere((t) => t.label == _guideSteps[_guideStep].label);
          if (nextTab >= 0) _index = nextTab;
        }
      });
      toast(context, '¡Paso práctico completado!');
      if (_guideStep == _guideSteps.length - 1 && _completedGuideSteps.contains(_guideStep)) {
        unawaited(_completeTutorial(showSummary: true));
      }
    }
  }

  Future<void> _showFirstRunTutorial() async {
    if (!mounted || _tutorialShown || !Session.tutorialPending) return;
    _tutorialShown = true;
    await _openTutorialFlow();
  }

  Future<void> _openTutorialFlow() async {
    final choice = await showFirstRunTutorial(context, role: Session.role);
    if (!mounted || choice == null) return;
    if (choice == FirstRunTutorialChoice.fullGuide) {
      try {
        final session = await Api.post('/tutorial/session/start', {});
        if (session is Map) {
          Session.setTutorialSession(Map<String, dynamic>.from(session));
        }
      } catch (_) {}
      if (!mounted) return;
      final firstTab = _guideSteps.isNotEmpty
          ? _tabs.indexWhere((t) => t.label == _guideSteps.first.label)
          : 0;
      setState(() {
        _interactiveGuide = true;
        _guideStep = 0;
        _completedGuideSteps.clear();
        if (firstTab >= 0) _index = firstTab;
      });
      return;
    }
    await _completeTutorial(showSummary: false);
  }

  Future<void> _completeTutorial({bool showSummary = true}) async {
    final wasInteractive = _interactiveGuide;
    if (mounted) {
      setState(() {
        _interactiveGuide = false;
        _completedGuideSteps.clear();
      });
    }
    final sid = Session.tutorialSessionId;
    try {
      await Api.post('/tutorial/session/cleanup', sid != null && sid.isNotEmpty ? {'session_id': sid} : {});
      if (Session.tutorialPending) {
        await Api.post('/tutorial/complete', {});
        await Session.completeTutorialLocally();
      }
      if (mounted && wasInteractive && showSummary) {
        await showActionSuccess(
          context,
          title: '¡Capacitación completada!',
          detail: 'Todos los registros de prueba se eliminaron y tu sistema quedó limpio.',
        );
      }
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    } finally {
      Session.setTutorialSession(null);
    }
  }

  @override
  void dispose() {
    Session.tourActionNotifier.removeListener(_onTourAction);
    _alertsTimer?.cancel();
    super.dispose();
  }

  Future<AlertsData> _loadAlerts() async {
    if (!Session.isLoggedIn) {
      return _lastAlerts ?? AlertsData.fromJson({});
    }
    try {
      final map = await Api.getMap('/alerts');
      final parsed = AlertsData.fromJson(map);
      _lastAlerts = parsed;
      return parsed;
    } catch (_) {
      return _lastAlerts ?? AlertsData.fromJson({});
    }
  }

  void _openTabByLabel(String label) {
    final idx = _tabs.indexWhere((t) => t.label == label);
    if (idx >= 0 && mounted) setState(() => _index = idx);
  }

  void _refreshAlerts() {
    if (!mounted) return;
    setState(() {
      _alertsFuture = _loadAlerts();
    });
  }

  Future<void> _showAlertsSheet() async {
    final data = await _alertsFuture ?? await _loadAlerts();
    if (!mounted) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(ctx).height * .82),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
            Text(
              'Alertas del día',
              style: Theme.of(ctx)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 16),
            _AlertTile(Icons.inventory_2_outlined, 'Productos con stock bajo',
                data.lowStock, AppColors.warning),
            _AlertTile(Icons.payments_outlined, 'Pagos por capturar',
                data.pendingPayments, AppColors.info),
            _AlertTile(Icons.warning_amber_outlined, 'Cobros vencidos',
                data.overdue, AppColors.error),
            _AlertTile(Icons.local_shipping_outlined, 'Entregas pendientes',
                data.pendingDeliveries, AppColors.brand),
            const SizedBox(height: 12),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: () {
                  Navigator.pop(ctx);
                  _refreshAlerts();
                },
                icon: const Icon(Icons.refresh),
                label: const Text('Actualizar'),
              ),
            ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _changePassword() async {
    final current = await textPrompt(context,
        title: 'Cambiar contraseña', label: 'Contraseña actual', obscure: true);
    if (current == null || !mounted) return;
    final next = await textPrompt(context,
        title: 'Nueva contraseña',
        label: 'Nueva contraseña (mínimo 8 caracteres)',
        obscure: true);
    if (next == null || !mounted) return;
    if (next.length < 8) {
      toast(context, 'La contraseña debe tener al menos 8 caracteres', error: true);
      return;
    }
    try {
      await Api.put('/auth/password', {
        'current_password': current,
        'new_password': next,
      });
      if (mounted) toast(context, 'Contraseña actualizada');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _tabs;
    final selected = _index.clamp(0, tabs.length - 1);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 18,
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const NovaLogo(size: 86),
            const SizedBox(width: 8),
            Flexible(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text(
                    'Nova Furniture',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 15, letterSpacing: -.2, fontWeight: FontWeight.w800),
                  ),
                  AnimatedSwitcher(
                    duration: MediaQuery.of(context).disableAnimations
                        ? Duration.zero
                        : const Duration(milliseconds: 220),
                    switchInCurve: Curves.easeOutCubic,
                    switchOutCurve: Curves.easeInCubic,
                    transitionBuilder: (child, animation) => FadeTransition(
                      opacity: animation,
                      child: SlideTransition(
                        position: Tween<Offset>(
                          begin: const Offset(0, .18),
                          end: Offset.zero,
                        ).animate(animation),
                        child: child,
                      ),
                    ),
                    child: Text(
                      '${tabs[selected].label} · ${Session.roleLabel}',
                      key: ValueKey(tabs[selected].label),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w500,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          if (Session.can(['vendedor', 'bodega']))
            IconButton(
              tooltip: 'Garantías',
              icon: const Icon(Icons.verified_user_outlined),
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const WarrantiesSheet()),
              ),
            ),
          if (Session.role == 'admin' || Session.role == 'cobrador')
            IconButton(
              tooltip: 'Caja del día',
              icon: const Icon(Icons.point_of_sale_outlined),
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const CashSheet()),
              ),
            ),
          FutureBuilder<AlertsData>(
            future: _alertsFuture,
            builder: (context, snap) {
              final count = snap.hasData ? snap.data!.total : 0;
              return IconButton(
                tooltip: 'Alertas',
                onPressed: _showAlertsSheet,
                icon: Badge(
                  isLabelVisible: count > 0,
                  label: Text(count > 99 ? '99+' : '$count'),
                  child: const Icon(Icons.notifications_outlined),
                ),
              );
            },
          ),
          ValueListenableBuilder<ThemeMode>(
            valueListenable: Session.themeNotifier,
            builder: (context, mode, _) => IconButton(
              tooltip: 'Cambiar tema',
              onPressed: () {
                final next = mode == ThemeMode.light
                    ? ThemeMode.dark
                    : ThemeMode.light;
                Session.setTheme(next);
              },
              icon: Icon(
                mode == ThemeMode.dark
                    ? Icons.light_mode_outlined
                    : Icons.dark_mode_outlined,
              ),
            ),
          ),
          PopupMenuButton<String>(
            tooltip: 'Opciones',
            onSelected: (value) async {
              if (value == 'guide') {
                await _openTutorialFlow();
              } else if (value == 'updates') {
                await showUpdateCenterSheet(context);
              } else if (value == 'password') {
                _changePassword();
              } else if (value == 'logout') {
                final ok = await confirmDialog(
                  context,
                  title: 'Cerrar sesión',
                  message: '¿Deseas salir de la aplicación?',
                  confirmLabel: 'Salir',
                  danger: true,
                );
                if (ok) await Session.clear();
              }
            },
            itemBuilder: (context) => const [
              PopupMenuItem(
                value: 'guide',
                child: Row(
                  children: [
                    Icon(Icons.menu_book_outlined, size: 20),
                    SizedBox(width: 10),
                    Text('Guía rápida y completa'),
                  ],
                ),
              ),
              PopupMenuItem(
                value: 'updates',
                child: Row(
                  children: [
                    Icon(Icons.rocket_launch_outlined, size: 20),
                    SizedBox(width: 10),
                    Text('Actualizaciones'),
                  ],
                ),
              ),
              PopupMenuItem(
                value: 'password',
                child: Row(
                  children: [
                    Icon(Icons.key_outlined, size: 20),
                    SizedBox(width: 10),
                    Text('Cambiar contraseña'),
                  ],
                ),
              ),
              PopupMenuItem(
                value: 'logout',
                child: Row(
                  children: [
                    Icon(Icons.logout_outlined, size: 20),
                    SizedBox(width: 10),
                    Text('Cerrar sesión'),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          ValueListenableBuilder<int>(
            valueListenable: OfflineQueue.countNotifier,
            builder: (ctx, pendingCount, _) {
              if (pendingCount <= 0) return const SizedBox.shrink();
              return Container(
                width: double.infinity,
                margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.warning.withValues(alpha: .16),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.warning.withValues(alpha: .45)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.cloud_off_rounded, size: 18, color: AppColors.warning),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '$pendingCount acción${pendingCount == 1 ? '' : 'es'} pendiente${pendingCount == 1 ? '' : 's'} de sincronizar',
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                      ),
                    ),
                    TextButton.icon(
                      onPressed: () async {
                        final messengerContext = context;
                        final sent = await OfflineQueue.flushAll();
                        if (!mounted || !messengerContext.mounted) return;
                        if (sent > 0) {
                          toast(messengerContext, 'Se sincronizaron $sent registro(s)');
                          _refreshAlerts();
                        } else {
                          toast(messengerContext, 'Aún sin conexión; se reintentará automáticamente');
                        }
                      },
                      icon: const Icon(Icons.sync_rounded, size: 16),
                      label: const Text('Sincronizar'),
                    ),
                  ],
                ),
              );
            },
          ),
          if (_interactiveGuide && _guideStep < _guideSteps.length)
            _InteractiveGuideCard(
              step: _guideSteps[_guideStep],
              steps: _guideSteps,
              completedSteps: _completedGuideSteps,
              index: _guideStep,
              total: _guideSteps.length,
              onExit: () => _completeTutorial(showSummary: false),
              onPrevious: _guideStep > 0
                  ? () {
                      final prev = _guideStep - 1;
                      final idx = _tabs.indexWhere((t) => t.label == _guideSteps[prev].label);
                      setState(() {
                        _guideStep = prev;
                        if (idx >= 0) _index = idx;
                      });
                    }
                  : null,
              onSelectStep: (targetStep) {
                final idx = _tabs.indexWhere((t) => t.label == _guideSteps[targetStep].label);
                setState(() {
                  _guideStep = targetStep;
                  if (idx >= 0) _index = idx;
                });
              },
              onNext: () {
                setState(() => _completedGuideSteps.add(_guideStep));
                if (_guideStep + 1 >= _guideSteps.length) {
                  unawaited(_completeTutorial(showSummary: true));
                  return;
                }
                final next = _guideStep + 1;
                final idx = _tabs.indexWhere((t) => t.label == _guideSteps[next].label);
                setState(() {
                  _guideStep = next;
                  if (idx >= 0) _index = idx;
                });
              },
            ),
          Expanded(
            child: _TabTransition(
              tabIndex: selected,
              child: IndexedStack(
                index: selected,
                children: [
                  for (int i = 0; i < tabs.length; i++)
                    KeyedSubtree(key: ValueKey('tab_$i'), child: tabs[i].builder()),
                ],
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: scheme.surface,
          border: Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: .65))),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: .045),
              blurRadius: 16,
              offset: const Offset(0, -5),
            ),
          ],
        ),
        child: NavigationBar(
          selectedIndex: selected,
          onDestinationSelected: (i) {
            if (_interactiveGuide && _guideStep < _guideSteps.length) {
              final expected = _guideSteps[_guideStep];
              if (tabs[i].label != expected.label) {
                toast(context, 'Para continuar, toca ${expected.label} en la barra inferior.');
                return;
              }
              if (expected.expectedAction != null) {
                setState(() => _index = i);
                if (i == 0) _refreshAlerts();
                return;
              }
              final finished = _guideStep + 1 >= _guideSteps.length;
              setState(() {
                _completedGuideSteps.add(_guideStep);
                _index = i;
                _guideStep++;
                if (finished) _interactiveGuide = false;
              });
              if (finished) unawaited(_completeTutorial(showSummary: true));
              if (i == 0) _refreshAlerts();
              return;
            }
            setState(() => _index = i);
            if (i == 0) _refreshAlerts();
          },
          destinations: [
            for (final tab in tabs)
              NavigationDestination(
                icon: _interactiveGuide && _guideStep < _guideSteps.length && _guideSteps[_guideStep].label == tab.label
                    ? _GuideTargetIcon(icon: tab.icon)
                    : Icon(tab.icon),
                selectedIcon: Icon(tab.selectedIcon),
                label: tab.label,
              ),
          ],
        ),
      ),
    );
  }
}

class _InteractiveGuideCard extends StatelessWidget {
  final _GuideStep step;
  final List<_GuideStep> steps;
  final Set<int> completedSteps;
  final int index;
  final int total;
  final Future<void> Function() onExit;
  final VoidCallback? onPrevious;
  final ValueChanged<int> onSelectStep;
  final VoidCallback onNext;

  const _InteractiveGuideCard({
    required this.step,
    required this.steps,
    required this.completedSteps,
    required this.index,
    required this.total,
    required this.onExit,
    required this.onPrevious,
    required this.onSelectStep,
    required this.onNext,
  });

  void _openSyllabus(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          children: [
            Text(
              'Temario de capacitación',
              style: Theme.of(ctx).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(
              'Toca cualquier paso para ir directo a ese módulo.',
              style: Theme.of(ctx).textTheme.bodySmall,
            ),
            const SizedBox(height: 14),
            for (var i = 0; i < steps.length; i++)
              ListTile(
                leading: Icon(
                  completedSteps.contains(i)
                      ? Icons.check_circle_rounded
                      : i == index
                          ? Icons.play_circle_filled_rounded
                          : Icons.radio_button_unchecked_rounded,
                  color: completedSteps.contains(i)
                      ? AppColors.success
                      : i == index
                          ? AppColors.brand
                          : Theme.of(ctx).colorScheme.outline,
                ),
                title: Text(
                  steps[i].title,
                  style: TextStyle(fontWeight: i == index ? FontWeight.w800 : FontWeight.w600),
                ),
                subtitle: Text(steps[i].actionHint, maxLines: 2, overflow: TextOverflow.ellipsis),
                onTap: () {
                  Navigator.pop(ctx);
                  onSelectStep(i);
                },
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final customer = Session.tutorialCustomerName;
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 10, 12, 8),
      color: scheme.primaryContainer.withValues(alpha: .72),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 10, 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'CAPACITACIÓN · ${index + 1}/$total',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: scheme.onPrimaryContainer,
                          fontWeight: FontWeight.w800,
                          letterSpacing: .8,
                        ),
                  ),
                ),
                TextButton.icon(
                  onPressed: () => _openSyllabus(context),
                  icon: const Icon(Icons.checklist_rounded, size: 16),
                  label: const Text('Temario'),
                ),
                TextButton(onPressed: onExit, child: const Text('Salir')),
              ],
            ),
            if (customer != null && customer.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: StatusChip(
                  label: 'Práctica: $customer (se borrará al salir)',
                  color: AppColors.success,
                  icon: Icons.science_outlined,
                  compact: true,
                ),
              ),
            Text(step.title, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 3),
            Text(step.description, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
              decoration: BoxDecoration(
                color: scheme.surface.withValues(alpha: .85),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                children: [
                  Icon(
                    step.expectedAction != null
                        ? Icons.bolt_rounded
                        : Icons.touch_app_outlined,
                    size: 16,
                    color: scheme.primary,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      step.actionHint,
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 9),
            Row(
              children: [
                if (onPrevious != null)
                  TextButton(onPressed: onPrevious, child: const Text('Anterior')),
                const Spacer(),
                FilledButton.tonal(
                  onPressed: onNext,
                  child: Text(index + 1 >= total ? 'Finalizar y limpiar' : 'Siguiente'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: LinearProgressIndicator(value: (index + 1) / total, minHeight: 5),
            ),
          ],
        ),
      ),
    );
  }
}

class _GuideTargetIcon extends StatelessWidget {
  final IconData icon;

  const _GuideTargetIcon({required this.icon});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(
        border: Border.all(color: scheme.primary, width: 2),
        borderRadius: BorderRadius.circular(12),
        color: scheme.primaryContainer,
      ),
      child: Icon(icon, color: scheme.onPrimaryContainer),
    );
  }
}

class _TabTransition extends StatefulWidget {
  final int tabIndex;
  final Widget child;

  const _TabTransition({required this.tabIndex, required this.child});

  @override
  State<_TabTransition> createState() => _TabTransitionState();
}

class _TabTransitionState extends State<_TabTransition>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _opacity;
  late final Animation<Offset> _offset;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 250),
      value: 1,
    );
    final curve = CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);
    _opacity = curve;
    _offset = Tween<Offset>(begin: const Offset(0, .018), end: Offset.zero)
        .animate(curve);
  }

  @override
  void didUpdateWidget(covariant _TabTransition oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tabIndex == widget.tabIndex) return;
    if (MediaQuery.of(context).disableAnimations) {
      _controller.value = 1;
    } else {
      _controller.forward(from: 0);
    }
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
        opacity: _opacity,
        child: SlideTransition(position: _offset, child: widget.child),
      );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }
}

class _AlertTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final int count;
  final Color color;

  const _AlertTile(this.icon, this.label, this.count, this.color);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: color.withValues(alpha: .13),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, size: 20, color: color),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(label,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
            ),
            StatusChip(label: '$count', color: color, compact: true),
          ],
        ),
      );
}

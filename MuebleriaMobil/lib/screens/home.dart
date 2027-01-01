import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../widgets/first_run_tutorial.dart';
import '../widgets/nova_logo.dart';
import '../widgets/update_sheet.dart';
import 'ai_studio.dart';
import 'collections.dart';
import 'dashboard.dart';
import 'deliveries.dart';
import 'inventory.dart';
import 'profile.dart';
import 'sales.dart';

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
  final String description;

  const _GuideStep(this.label, this.description);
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

  List<_GuideStep> get _guideSteps {
    switch (Session.role) {
      case 'admin':
        return const [
          _GuideStep('Inicio', 'Revisa el resumen general y vuelve aquí para tener una vista rápida del negocio.'),
          _GuideStep('Ventas', 'Consulta folios, pagos, saldos y productos de las operaciones.'),
          _GuideStep('Inventario', 'En Productos revisa existencias; en Compras usa Nueva compra para pedir muebles y Nuevo proveedor para registrar a quien los surte.'),
          _GuideStep('Entregas', 'Sigue pedidos, rutas, firmas y comprobantes de recepción.'),
          _GuideStep('IA 3D', 'Abre el estudio para trabajar con fotos y modelos de muebles.'),
          _GuideStep('Cuenta', 'Administra tus datos y preferencias de la aplicación.'),
        ];
      case 'vendedor':
        return const [
          _GuideStep('Ventas', 'Busca ventas, abre folios y consulta pagos y saldos.'),
          _GuideStep('Inventario', 'Confirma existencias antes de armar un pedido.'),
          _GuideStep('Entregas', 'Sigue el avance de los pedidos asociados a tus ventas.'),
          _GuideStep('IA 3D', 'Abre el estudio para revisar las herramientas de fotos y modelos.'),
          _GuideStep('Cuenta', 'Administra tus datos y preferencias de la aplicación.'),
        ];
      case 'repartidor':
        return const [
          _GuideStep('Entregas', 'Revisa el domicilio, inicia la ruta y confirma quién recibió el pedido.'),
          _GuideStep('Cuenta', 'Administra tus datos y preferencias de la aplicación.'),
        ];
      case 'cobrador':
        return const [
          _GuideStep('Cobranza', 'Registra abonos y concilia los pagos que reporta el reparto.'),
          _GuideStep('Ventas', 'Abre folios para revisar el saldo y los pagos aplicados.'),
          _GuideStep('IA 3D', 'Consulta las herramientas de fotos y modelos de muebles.'),
          _GuideStep('Cuenta', 'Administra tus datos y preferencias de la aplicación.'),
        ];
      default:
        return const [
          _GuideStep('Inventario', 'Consulta existencias y movimientos de muebles.'),
          _GuideStep('Entregas', 'Revisa el avance de los pedidos y sus comprobantes.'),
          _GuideStep('IA 3D', 'Consulta las herramientas de fotos y modelos de muebles.'),
          _GuideStep('Cuenta', 'Administra tus datos y preferencias de la aplicación.'),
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
    if (Session.tutorialPending) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _showFirstRunTutorial());
    }
    _alertsTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted && Session.isLoggedIn) _refreshAlerts();
    });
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
      setState(() {
        _interactiveGuide = true;
        _guideStep = 0;
      });
      return;
    }
    await _completeTutorial();
  }

  Future<void> _completeTutorial() async {
    if (mounted) setState(() => _interactiveGuide = false);
    final sid = Session.tutorialSessionId;
    try {
      if (sid != null && sid.isNotEmpty) {
        await Api.post('/tutorial/session/cleanup', {'session_id': sid});
      }
      if (Session.tutorialPending) {
        await Api.post('/tutorial/complete', {});
        await Session.completeTutorialLocally();
      }
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    } finally {
      Session.setTutorialSession(null);
    }
  }

  @override
  void dispose() {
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
            const NovaLogo(size: 120),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('Nova Furniture',
                    style: TextStyle(fontSize: 16, letterSpacing: -.2, fontWeight: FontWeight.w800)),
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
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
        actions: [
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
          if (_interactiveGuide && _guideStep < _guideSteps.length)
            _InteractiveGuideCard(
              step: _guideSteps[_guideStep],
              index: _guideStep,
              total: _guideSteps.length,
              onExit: _completeTutorial,
              onNext: () {
                final expected = _guideSteps[_guideStep];
                final idx = tabs.indexWhere((t) => t.label == expected.label);
                if (idx >= 0) {
                  setState(() {
                    _index = idx;
                    if (_guideStep + 1 >= _guideSteps.length) {
                      _interactiveGuide = false;
                      unawaited(_completeTutorial());
                    } else {
                      _guideStep++;
                    }
                  });
                } else {
                  unawaited(_completeTutorial());
                }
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
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('Para continuar, toca ${expected.label} en la barra inferior.')),
                );
                return;
              }
              final finished = _guideStep + 1 >= _guideSteps.length;
              setState(() {
                _index = i;
                _guideStep++;
                if (finished) _interactiveGuide = false;
              });
              if (finished) unawaited(_completeTutorial());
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
  final int index;
  final int total;
  final Future<void> Function() onExit;
  final VoidCallback onNext;

  const _InteractiveGuideCard({
    required this.step,
    required this.index,
    required this.total,
    required this.onExit,
    required this.onNext,
  });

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
                    'GUÍA COMPLETA · ${index + 1}/$total',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: scheme.onPrimaryContainer,
                          fontWeight: FontWeight.w800,
                          letterSpacing: .8,
                        ),
                  ),
                ),
                TextButton(onPressed: onExit, child: const Text('Salir y limpiar')),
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
            Text(step.label, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 3),
            Text(step.description, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 9),
            Row(
              children: [
                Icon(Icons.touch_app_outlined, size: 17, color: scheme.primary),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'Toca “${step.label}” abajo o pulsa Avanzar.',
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                ),
                FilledButton.tonal(
                  onPressed: onNext,
                  child: Text(index + 1 >= total ? 'Finalizar' : 'Avanzar'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            LinearProgressIndicator(value: (index + 1) / total, minHeight: 4),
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

import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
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

class Home extends StatefulWidget {
  const Home({super.key});

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int _index = 0;
  Future<AlertsData>? _alertsFuture;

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
        _aiTab,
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
  }

  Future<AlertsData> _loadAlerts() async {
    final map = await Api.getMap('/alerts');
    return AlertsData.fromJson(map);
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
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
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
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: scheme.primaryContainer,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(
                Icons.bed_outlined,
                size: 20,
                color: scheme.onPrimaryContainer,
              ),
            ),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('Nova Furniture',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                Text(
                  '${tabs[selected].label} · ${Session.roleLabel}',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                    color: scheme.onSurfaceVariant,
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
              if (value == 'password') {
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
          Container(
            height: 3,
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [scheme.primary, AppColors.brandLight, AppColors.warning],
              ),
            ),
          ),
          Expanded(
            child: IndexedStack(
              index: selected,
              children: [
                for (int i = 0; i < tabs.length; i++)
                  KeyedSubtree(key: ValueKey('tab_$i'), child: tabs[i].builder()),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: selected,
        onDestinationSelected: (i) {
          setState(() => _index = i);
          if (i == 0) _refreshAlerts();
        },
        destinations: [
          for (final tab in tabs)
            NavigationDestination(
              icon: Icon(tab.icon),
              selectedIcon: Icon(tab.selectedIcon),
              label: tab.label,
            ),
        ],
      ),
    );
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

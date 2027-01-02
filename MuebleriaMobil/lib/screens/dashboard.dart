import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../widgets/nova_logo.dart';

class DashboardPage extends StatefulWidget {
  final void Function(String label)? onOpenTab;

  const DashboardPage({super.key, this.onOpenTab});

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  Future<DashboardData>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    final request = Api.getMap('/dashboard').then(DashboardData.fromJson);
    setState(() {
      _future = request;
    });
    try {
      await request;
    } catch (_) {}
  }

  void _go(String label) => widget.onOpenTab?.call(label);

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<DashboardData>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return SingleChildScrollView(
                child: ErrorState(error: snap.error!, onRetry: _reload),
              );
            }
            return const LoadingView(message: 'Cargando resumen...');
          }
          final d = snap.data!;
          return ListView(
            primary: false,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: [
              StaggeredReveal(index: 0, child: _Hero(name: Session.name)),
              const SizedBox(height: 16),
              StaggeredReveal(
                index: 1,
                child: _AttentionStrip(
                  overdue: d.overdue,
                  pendingDeliveries: d.pendingDeliveries,
                  lowStock: d.lowStock.length,
                  onOpenTab: _go,
                ),
              ),
              const SizedBox(height: 22),
              const SectionHeader(
                title: 'Indicadores de hoy',
                subtitle: 'Vista rápida del pulso del negocio',
              ),
              const SizedBox(height: 10),
              StaggeredReveal(
                index: 2,
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    final wide = constraints.maxWidth >= 600;
                    return GridView.count(
                      crossAxisCount: wide ? 4 : 2,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      childAspectRatio: wide ? 1.25 : 1.12,
                      primary: false,
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      children: [
                        _FeatureKpi(
                          label: 'Ventas de hoy',
                          value: compactMoney(d.salesToday),
                          caption: d.salesToday > 0 ? 'Actividad registrada' : 'Sin ventas aún',
                          icon: Icons.trending_up_rounded,
                          color: AppColors.brand,
                        ),
                        _FeatureKpi(
                          label: 'Cobrado hoy',
                          value: compactMoney(d.collectedToday),
                          caption: 'Ingresos confirmados',
                          icon: Icons.payments_rounded,
                          color: AppColors.success,
                        ),
                        _FeatureKpi(
                          label: 'Por cobrar',
                          value: compactMoney(d.receivable),
                          caption: 'Saldo de crédito activo',
                          icon: Icons.account_balance_wallet_outlined,
                          color: AppColors.info,
                          onTap: () => _go('Ventas'),
                        ),
                        _FeatureKpi(
                          label: 'Vencido',
                          value: compactMoney(d.overdue),
                          caption: d.overdue > 0 ? 'Requiere cobranza' : 'Al corriente',
                          icon: Icons.warning_amber_rounded,
                          color: d.overdue > 0 ? AppColors.error : AppColors.success,
                          onTap: () => _go('Ventas'),
                        ),
                      ],
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
              StaggeredReveal(
                index: 3,
                child: _SecondaryStats(d: d, onOpenTab: _go),
              ),
              const SizedBox(height: 22),
              const SectionHeader(title: 'Accesos rápidos'),
              const SizedBox(height: 10),
              StaggeredReveal(
                index: 4,
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    final wide = constraints.maxWidth >= 620;
                    return GridView.count(
                      crossAxisCount: wide ? 4 : 2,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      childAspectRatio: wide ? 1.65 : 1.5,
                      primary: false,
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      children: [
                        QuickActionTile(
                          icon: Icons.auto_awesome_rounded,
                          label: 'Foto → 3D',
                          color: AppColors.brand,
                          onTap: () => _go('IA 3D'),
                        ),
                        QuickActionTile(
                          icon: Icons.receipt_long_outlined,
                          label: 'Ventas',
                          color: AppColors.info,
                          onTap: () => _go('Ventas'),
                        ),
                        QuickActionTile(
                          icon: Icons.inventory_2_outlined,
                          label: 'Inventario',
                          color: AppColors.warning,
                          onTap: () => _go('Inventario'),
                        ),
                        QuickActionTile(
                          icon: Icons.local_shipping_outlined,
                          label: 'Entregas',
                          color: AppColors.success,
                          onTap: () => _go('Entregas'),
                        ),
                      ],
                    );
                  },
                ),
              ),
              const SizedBox(height: 22),
              SectionHeader(
                title: 'Stock bajo',
                subtitle: '${d.lowStock.length} productos requieren atención',
                trailing: TextButton(
                  onPressed: () => _go('Inventario'),
                  child: const Text('Ver inventario'),
                ),
              ),
              const SizedBox(height: 8),
              if (d.lowStock.isEmpty)
                AppCard(
                  child: Row(
                    children: [
                      const Icon(Icons.check_circle_outline_rounded, color: AppColors.success),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Todos los productos tienen stock suficiente',
                          style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
                        ),
                      ),
                    ],
                  ),
                )
              else
                ...d.lowStock.take(6).toList().asMap().entries.map(
                      (entry) {
                        final idx = entry.key;
                        final p = entry.value;
                        return StaggeredReveal(
                          index: 5 + idx,
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: AppCard(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              p.name,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                  fontWeight: FontWeight.w700, fontSize: 14),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              '${p.sku} · Mínimo ${p.minStock}',
                                              style: TextStyle(
                                                  fontSize: 12,
                                                  color: Theme.of(context).colorScheme.onSurfaceVariant),
                                            ),
                                          ],
                                        ),
                                      ),
                                      StatusChip(
                                        label: 'Disp: ${p.available}',
                                        color: p.stockColor,
                                        compact: true,
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(4),
                                    child: LinearProgressIndicator(
                                      value: p.minStock > 0
                                          ? (p.available / (p.minStock * 2)).clamp(0.0, 1.0)
                                          : 0,
                                      minHeight: 5,
                                      backgroundColor: p.stockColor.withValues(alpha: .15),
                                      valueColor: AlwaysStoppedAnimation(p.stockColor),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
              if (d.bySeller.isNotEmpty) ...[
                const SizedBox(height: 20),
                const SectionHeader(title: 'Ventas por vendedor'),
                const SizedBox(height: 8),
                ...d.bySeller.map((row) {
                  final seller = '${row['seller'] ?? 'Sin vendedor'}';
                  final total = row['total'] ?? 0;
                  final maxTotal = d.bySeller
                      .map((r) => (r['total'] as num?)?.toDouble() ?? 0)
                      .fold(0.0, math.max);
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              CircleAvatar(
                                backgroundColor: Theme.of(context).colorScheme.primaryContainer,
                                child: Text(
                                  seller.isNotEmpty ? seller[0].toUpperCase() : '?',
                                  style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                      color: Theme.of(context).colorScheme.onPrimaryContainer),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(seller,
                                        style: const TextStyle(fontWeight: FontWeight.w700)),
                                    Text('${row['sales'] ?? 0} ventas',
                                        style: TextStyle(
                                            fontSize: 12,
                                            color: Theme.of(context).colorScheme.onSurfaceVariant)),
                                  ],
                                ),
                              ),
                              Text(money(total),
                                  style: const TextStyle(fontWeight: FontWeight.w800)),
                            ],
                          ),
                          const SizedBox(height: 9),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: LinearProgressIndicator(
                              value: maxTotal > 0 ? (total / maxTotal).clamp(0.05, 1.0) : 0,
                              minHeight: 5,
                              backgroundColor: AppColors.brand.withValues(alpha: .12),
                              valueColor: const AlwaysStoppedAnimation(AppColors.brand),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  final String name;

  const _Hero({required this.name});

  @override
  Widget build(BuildContext context) {
    final hour = DateTime.now().hour;
    final greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
    final now = DateTime.now();
    final dateLabel = '${now.day} de ${_meses[now.month - 1]} de ${now.year}';
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(20, 20, 12, 20),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppColors.brand, AppColors.brandDark],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(22),
      ),
      child: Stack(
        children: [
          Positioned(
            right: 4,
            bottom: -8,
            child: Opacity(
              opacity: 0.16,
              child: ColorFiltered(
                colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
                child: NovaLogo(size: 150),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(Icons.wb_sunny_outlined,
                      size: 15, color: Colors.white.withValues(alpha: .85)),
                  const SizedBox(width: 6),
                  Text(
                    '$greeting · $dateLabel',
                    style: TextStyle(
                        color: Colors.white.withValues(alpha: .88), fontSize: 12.5),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                name.isEmpty ? 'Bienvenido' : name,
                style: const TextStyle(
                    color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800, height: 1.15),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: .18),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      Session.roleLabel,
                      style: const TextStyle(
                          color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: .18),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Text(
                      'Panel de operación',
                      style: TextStyle(
                          color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }
}

const List<String> _meses = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

class _AttentionStrip extends StatelessWidget {
  final double overdue;
  final int pendingDeliveries;
  final int lowStock;
  final void Function(String label)? onOpenTab;

  const _AttentionStrip({
    required this.overdue,
    required this.pendingDeliveries,
    required this.lowStock,
    required this.onOpenTab,
  });

  @override
  Widget build(BuildContext context) {
    final alerts = <_AttentionItem>[
      if (overdue > 0)
        _AttentionItem(
          icon: Icons.schedule_outlined,
          label: 'Cobros vencidos',
          value: compactMoney(overdue),
          color: AppColors.error,
          tab: 'Ventas',
        ),
      if (pendingDeliveries > 0)
        _AttentionItem(
          icon: Icons.local_shipping_outlined,
          label: 'Entregas pendientes',
          value: '$pendingDeliveries',
          color: AppColors.warning,
          tab: 'Entregas',
        ),
      if (lowStock > 0)
        _AttentionItem(
          icon: Icons.inventory_2_outlined,
          label: 'Productos con stock bajo',
          value: '$lowStock',
          color: AppColors.info,
          tab: 'Inventario',
        ),
    ];
    if (alerts.isEmpty) {
      return AppCard(
        child: Row(
          children: [
            const Icon(Icons.verified_outlined, color: AppColors.success, size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Todo al día: sin cobros vencidos ni pendientes críticos',
                style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
            ),
          ],
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 2, bottom: 8),
          child: Text(
            'REQUIERE ATENCIÓN',
            style: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.0,
                color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ),
        SizedBox(
          height: 72,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: alerts.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (_, i) {
              final a = alerts[i];
              return SizedBox(
                width: 196,
                child: Material(
                  color: a.color.withValues(alpha: .10),
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => onOpenTab?.call(a.tab),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      child: Row(
                        children: [
                          Icon(a.icon, color: a.color, size: 22),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(
                                  a.label,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                      fontSize: 11.5,
                                      color: Theme.of(context).colorScheme.onSurfaceVariant),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  a.value,
                                  style: TextStyle(
                                      fontSize: 17, fontWeight: FontWeight.w800, color: a.color),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _AttentionItem {
  final IconData icon;
  final String label;
  final String value;
  final Color color;
  final String tab;

  const _AttentionItem({
    required this.icon,
    required this.label,
    required this.value,
    required this.color,
    required this.tab,
  });
}

class _FeatureKpi extends StatelessWidget {
  final String label;
  final String value;
  final String caption;
  final IconData icon;
  final Color color;
  final VoidCallback? onTap;

  const _FeatureKpi({
    required this.label,
    required this.value,
    required this.caption,
    required this.icon,
    required this.color,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return AppCard(
      padding: const EdgeInsets.all(14),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: .12),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: Icon(icon, color: color, size: 19),
              ),
              const Spacer(),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.end,
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: scheme.onSurfaceVariant),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(
              value,
              style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: scheme.onSurface),
            ),
          ),
          const SizedBox(height: 2),
          Text(
            caption,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

class _SecondaryStats extends StatelessWidget {
  final DashboardData d;
  final void Function(String label)? onOpenTab;

  const _SecondaryStats({required this.d, required this.onOpenTab});

  @override
  Widget build(BuildContext context) {
    final rows = <_MiniStat>[
      _MiniStat('Entregas pendientes', '${d.pendingDeliveries}', Icons.local_shipping_outlined,
          AppColors.warning, 'Entregas'),
      _MiniStat('Valor inventario', compactMoney(d.inventoryValue), Icons.inventory_2_outlined,
          AppColors.brandDark, 'Inventario'),
      _MiniStat('Por pagar (CPP)', compactMoney(d.payable), Icons.account_balance_outlined,
          d.payable > 0 ? AppColors.error : AppColors.success, 'Inventario'),
    ];
    return AppCard(
      padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 6),
      child: Row(
        children: [
          for (int i = 0; i < rows.length; i++) ...[
            if (i > 0)
              Container(width: 1, height: 44, color: Theme.of(context).colorScheme.outlineVariant),
            Expanded(
              child: _MiniStatTile(item: rows[i], onTap: () => onOpenTab?.call(rows[i].tab)),
            ),
          ],
        ],
      ),
    );
  }
}

class _MiniStat {
  final String label;
  final String value;
  final IconData icon;
  final Color color;
  final String tab;

  const _MiniStat(this.label, this.value, this.icon, this.color, this.tab);
}

class _MiniStatTile extends StatelessWidget {
  final _MiniStat item;
  final VoidCallback? onTap;

  const _MiniStatTile({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(item.icon, size: 17, color: item.color),
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(item.value,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
            ),
            const SizedBox(height: 2),
            Text(
              item.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: TextStyle(
                  fontSize: 10,
                  color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';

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
    } catch (_) {
      // FutureBuilder muestra el error y permite reintentar.
    }
  }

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
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              StaggeredReveal(index: 0, child: _Greeting(name: Session.name)),
              const SizedBox(height: 16),
              const SectionHeader(title: 'Accesos rápidos'),
              const SizedBox(height: 10),
              StaggeredReveal(
                index: 1,
                child: LayoutBuilder(
                builder: (context, constraints) {
                  final wide = constraints.maxWidth >= 620;
                  return GridView.count(
                    crossAxisCount: wide ? 4 : 2,
                    crossAxisSpacing: 10,
                    mainAxisSpacing: 10,
                    childAspectRatio: wide ? 1.55 : 1.65,
                    primary: false,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    children: [
                      QuickActionTile(
                        icon: Icons.auto_awesome,
                        label: 'Foto → 3D',
                        color: AppColors.brand,
                        onTap: () => widget.onOpenTab?.call('IA 3D'),
                      ),
                      QuickActionTile(
                        icon: Icons.receipt_long_outlined,
                        label: 'Ventas',
                        color: AppColors.info,
                        onTap: () => widget.onOpenTab?.call('Ventas'),
                      ),
                      QuickActionTile(
                        icon: Icons.inventory_2_outlined,
                        label: 'Inventario',
                        color: AppColors.warning,
                        onTap: () => widget.onOpenTab?.call('Inventario'),
                      ),
                      QuickActionTile(
                        icon: Icons.local_shipping_outlined,
                        label: 'Entregas',
                        color: AppColors.success,
                        onTap: () => widget.onOpenTab?.call('Entregas'),
                      ),
                    ],
                  );
                },
              ),
              ),
              const SizedBox(height: 20),
              StaggeredReveal(
                index: 2,
                child: LayoutBuilder(
                builder: (context, constraints) {
                  final wide = constraints.maxWidth >= 520;
                  return GridView(
                    primary: false,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: wide ? 3 : 2,
                      mainAxisSpacing: 10,
                      crossAxisSpacing: 10,
                      childAspectRatio: wide ? 1.55 : 1.25,
                    ),
                    children: [
                      StatTile(
                        label: 'Ventas de hoy',
                        value: compactMoney(d.salesToday),
                        icon: Icons.trending_up,
                        color: AppColors.brand,
                      ),
                      StatTile(
                        label: 'Cobrado hoy',
                        value: compactMoney(d.collectedToday),
                        icon: Icons.payments_outlined,
                        color: AppColors.success,
                      ),
                      StatTile(
                        label: 'Por cobrar',
                        value: compactMoney(d.receivable),
                        icon: Icons.account_balance_wallet_outlined,
                        color: AppColors.info,
                      ),
                      StatTile(
                        label: 'Vencido',
                        value: compactMoney(d.overdue),
                        icon: Icons.warning_amber_outlined,
                        color: AppColors.error,
                      ),
                      StatTile(
                        label: 'Entregas pendientes',
                        value: '${d.pendingDeliveries}',
                        icon: Icons.local_shipping_outlined,
                        color: AppColors.warning,
                      ),
                      StatTile(
                        label: 'Valor inventario',
                        value: compactMoney(d.inventoryValue),
                        icon: Icons.inventory_2_outlined,
                        color: AppColors.brandDark,
                      ),
                      StatTile(
                        label: 'Por pagar (CPP)',
                        value: compactMoney(d.payable),
                        icon: Icons.account_balance_outlined,
                        color: d.payable > 0 ? AppColors.error : AppColors.success,
                      ),
                    ],
                  );
                },
              ),
              ),
              const SizedBox(height: 24),
              SectionHeader(
                title: 'Stock bajo',
                subtitle: '${d.lowStock.length} productos requieren atención',
                trailing: IconButton(
                  icon: const Icon(Icons.refresh),
                  onPressed: _reload,
                ),
              ),
              const SizedBox(height: 10),
              if (d.lowStock.isEmpty)
                const AppCard(
                  child: Row(
                    children: [
                      Icon(Icons.check_circle_outline, color: AppColors.success),
                      SizedBox(width: 10),
                      Text('Todos los productos tienen stock suficiente'),
                    ],
                  ),
                )
              else
                ...d.lowStock.take(8).map(
                      (p) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: AppCard(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 12),
                          child: Row(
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
                                          fontWeight: FontWeight.w700,
                                          fontSize: 14),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      '${p.sku} · Mínimo ${p.minStock}',
                                      style: TextStyle(
                                          fontSize: 12,
                                          color: Theme.of(context)
                                              .colorScheme
                                              .onSurfaceVariant),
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
                        ),
                      ),
                    ),
              if (d.bySeller.isNotEmpty) ...[
                const SizedBox(height: 24),
                const SectionHeader(title: 'Ventas por vendedor'),
                const SizedBox(height: 10),
                ...d.bySeller.map((row) {
                  final seller = '${row['seller'] ?? 'Sin vendedor'}';
                  final total = row['total'] ?? 0;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 12),
                      child: Row(
                        children: [
                          CircleAvatar(
                            backgroundColor:
                                Theme.of(context).colorScheme.primaryContainer,
                            child: Text(
                              seller.isNotEmpty ? seller[0].toUpperCase() : '?',
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: Theme.of(context)
                                    .colorScheme
                                    .onPrimaryContainer,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(seller,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w700)),
                                Text('${row['sales'] ?? 0} ventas',
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant)),
                              ],
                            ),
                          ),
                          Text(
                            money(total),
                            style: const TextStyle(fontWeight: FontWeight.w800),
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

class _Greeting extends StatelessWidget {
  final String name;

  const _Greeting({required this.name});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final hour = DateTime.now().hour;
    final greeting = hour < 12
        ? 'Buenos días'
        : hour < 19
            ? 'Buenas tardes'
            : 'Buenas noches';
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [scheme.primary, AppColors.brandDark],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            greeting,
            style: TextStyle(
                color: Colors.white.withValues(alpha: .85), fontSize: 13),
          ),
          const SizedBox(height: 4),
          Text(
            name.isEmpty ? 'Bienvenido' : name,
            style: const TextStyle(
                color: Colors.white,
                fontSize: 22,
                fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          StatusChip(
            label: Session.roleLabel,
            color: Colors.white,
            compact: true,
          ),
        ],
      ),
    );
  }
}

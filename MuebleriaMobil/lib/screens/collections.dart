import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../widgets/action_success.dart';

class CollectionsPage extends StatefulWidget {
  const CollectionsPage({super.key});

  @override
  State<CollectionsPage> createState() => _CollectionsPageState();
}

class _CollectionsPageState extends State<CollectionsPage>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  Future<List<SaleSummary>>? _overdueFuture;
  Future<List<PendingPayment>>? _pendingFuture;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
    _reload();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    final overdue = Api.getList('/collections')
        .then((rows) => rows.map(SaleSummary.fromJson).toList());
    final pending = Api.getList('/pending-payments')
        .then((rows) => rows.map(PendingPayment.fromJson).toList());
    setState(() {
      _overdueFuture = overdue;
      _pendingFuture = pending;
    });
    await Future.wait([
      overdue.catchError((_) => <SaleSummary>[]),
      pending.catchError((_) => <PendingPayment>[]),
    ]);
  }

  Future<void> _paySale(SaleSummary sale) async {
    final amount = TextEditingController(text: sale.overdue.toStringAsFixed(2));
    String method = 'efectivo';
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setState) => AlertDialog(
            title: Text('Cobrar venta #${sale.id}'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Saldo pendiente: ${money(sale.balance)} · Vencido: ${money(sale.overdue)}'),
                const SizedBox(height: 12),
                TextField(
                  controller: amount,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: fieldDecoration('Monto a cobrar',
                      prefix: const Icon(Icons.attach_money)),
                  autofocus: true,
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration: fieldDecoration('Método'),
                  items: const [
                    DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                    DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                    DropdownMenuItem(
                        value: 'transferencia', child: Text('Transferencia')),
                  ],
                  onChanged: (v) => setState(() => method = v ?? 'efectivo'),
                ),
              ],
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Cancelar')),
              FilledButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  child: const Text('Registrar')),
            ],
          ),
        ),
      );
      if (ok != true || !mounted) return;
      final value = double.tryParse(amount.text.trim());
      if (value == null || value <= 0) {
        toast(context, 'Ingresa un monto válido', error: true);
        return;
      }
      await Api.post('/sales/${sale.id}/payments', {
        'amount': value,
        'method': method,
      });
      if (mounted) {
        await showActionSuccess(
          context,
          title: '¡Cobro completado!',
          detail: 'Venta #${sale.id} · $method',
          amount: money(value),
          icon: Icons.payments_rounded,
        );
      }
      if (mounted) {
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      amount.dispose();
    }
  }

  Future<void> _capture(PendingPayment p) async {
    final amount = TextEditingController(text: p.reportedAmount.toStringAsFixed(2));
    String method = p.reportedMethod.isNotEmpty ? p.reportedMethod : 'efectivo';
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setState) => AlertDialog(
            title: Text('Capturar pago · Entrega #${p.id}'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: amount,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: fieldDecoration('Monto recibido',
                      prefix: const Icon(Icons.attach_money)),
                  autofocus: true,
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration: fieldDecoration('Método'),
                  items: const [
                    DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                    DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                    DropdownMenuItem(
                        value: 'transferencia', child: Text('Transferencia')),
                  ],
                  onChanged: (v) => setState(() => method = v ?? 'efectivo'),
                ),
              ],
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Cancelar')),
              FilledButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  child: const Text('Capturar')),
            ],
          ),
        ),
      );
      if (ok != true || !mounted) return;
      final value = double.tryParse(amount.text.trim());
      if (value == null || value <= 0) {
        toast(context, 'Ingresa un monto válido', error: true);
        return;
      }
      final result = await Api.post('/pending-payments/${p.id}/capture', {
        'amount': value,
        'method': method,
      });
      if (mounted) {
        final reconciled = result['reconciled'] == true;
        await showActionSuccess(
          context,
          title: reconciled ? 'Pago conciliado' : '¡Pago confirmado!',
          detail: reconciled
              ? 'La venta #${p.saleId} ya estaba liquidada; no se duplicó el cargo.'
              : 'Venta #${p.saleId} · $method',
          amount: money(value),
          icon: Icons.payments_rounded,
        );
      }
      if (mounted) {
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      amount.dispose();
    }
  }

  Future<void> _dismiss(PendingPayment p) async {
    final reason = await textPrompt(context,
        title: 'Descartar reporte', label: 'Motivo');
    if (reason == null) return;
    try {
      await Api.post('/pending-payments/${p.id}/dismiss', {'reason': reason});
      if (mounted) {
        toast(context, 'Reporte descartado');
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
        children: [
          TabBar(
            controller: _tabs,
            labelStyle: const TextStyle(fontWeight: FontWeight.w700),
            tabs: const [
              Tab(text: 'Vencidas'),
              Tab(text: 'Pagos reportados'),
            ],
          ),
          Expanded(
            child: TabBarView(
              controller: _tabs,
              children: [_overdueTab(), _pendingTab()],
            ),
          ),
        ],
      );

  Widget _overdueTab() => RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<List<SaleSummary>>(
          future: _overdueFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                    child: ErrorState(error: snap.error!, onRetry: _reload));
              }
              return const LoadingView(message: 'Cargando cobranza...');
            }
            final rows = snap.data!;
            final total = rows.fold<double>(0, (a, s) => a + s.overdue);
            if (rows.isEmpty) {
              return const EmptyState(
                icon: Icons.task_alt_outlined,
                title: 'Sin cobros vencidos',
                message: 'No hay saldos vencidos pendientes.',
              );
            }
            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                StatTile(
                  label: 'Total vencido',
                  value: money(total),
                  icon: Icons.warning_amber_outlined,
                  color: AppColors.error,
                  wide: true,
                ),
                const SizedBox(height: 14),
                SectionHeader(title: 'Cuentas por cobrar', subtitle: '${rows.length} ventas'),
                const SizedBox(height: 10),
                ...rows.map(
                  (s) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text('Venta #${s.id}',
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w800, fontSize: 15)),
                              ),
                              StatusChip(
                                  label: 'Vencido ${money(s.overdue)}',
                                  color: AppColors.error,
                                  compact: true),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(s.customer,
                              style: const TextStyle(fontWeight: FontWeight.w700)),
                          if (s.phone.isNotEmpty)
                            Text(s.phone,
                                style: TextStyle(
                                    fontSize: 12,
                                    color: Theme.of(context)
                                        .colorScheme
                                        .onSurfaceVariant)),
                          const SizedBox(height: 8),
                          const Divider(height: 1),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text('Saldo ${money(s.balance)}',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700)),
                              FilledButton.icon(
                                onPressed: () => _paySale(s),
                                icon: const Icon(Icons.payments_outlined, size: 18),
                                label: const Text('Cobrar'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      );

  Widget _pendingTab() => RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<List<PendingPayment>>(
          future: _pendingFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                    child: ErrorState(error: snap.error!, onRetry: _reload));
              }
              return const LoadingView(message: 'Cargando pagos reportados...');
            }
            final rows = snap.data!;
            if (rows.isEmpty) {
              return const EmptyState(
                icon: Icons.payments_outlined,
                title: 'Sin pagos por capturar',
                message: 'No hay reportes de pago pendientes de los repartidores.',
              );
            }
            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                SectionHeader(
                    title: 'Pagos reportados', subtitle: '${rows.length} pendientes'),
                const SizedBox(height: 10),
                ...rows.map(
                  (p) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  p.customer.isEmpty ? 'Venta #${p.saleId}' : p.customer,
                                  style: const TextStyle(fontWeight: FontWeight.w700),
                                ),
                              ),
                              Text(money(p.reportedAmount),
                                  style: const TextStyle(
                                      fontSize: 16, fontWeight: FontWeight.w800)),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Entrega #${p.id} · ${p.driver} · ${formatDateTime(p.deliveredAt)}',
                            style: TextStyle(
                                fontSize: 12,
                                color: Theme.of(context).colorScheme.onSurfaceVariant),
                          ),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: () => _dismiss(p),
                                  child: const Text('Descartar'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: FilledButton.icon(
                                  onPressed: () => _capture(p),
                                  icon: const Icon(Icons.check, size: 18),
                                  label: const Text('Capturar'),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      );
}

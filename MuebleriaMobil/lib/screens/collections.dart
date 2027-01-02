import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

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
  String _filter = 'overdue';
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
    final endpoint = _filter == 'overdue' ? '/collections' : '/collections?filter=$_filter';
    final overdue = Api.getList(endpoint)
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

  Future<void> _sendWhatsAppReminder(SaleSummary sale) async {
    final digits = sale.phone.replaceAll(RegExp(r'\D'), '');
    if (digits.isEmpty) {
      toast(context, 'Este cliente no tiene teléfono registrado', error: true);
      return;
    }
    final normalized = digits.length == 10 ? '52$digits' : digits;
    final parts = [
      'Hola ${sale.customer}, te saludamos de Nova Furniture.',
      sale.daysOverdue > 0
          ? 'Te recordamos tu cuenta folio #${sale.id} con ${sale.daysOverdue} días de atraso y saldo vencido de ${money(sale.overdue)} (saldo total ${money(sale.balance)}).'
          : 'Te recordamos tu cuenta folio #${sale.id} con saldo vencido de ${money(sale.overdue)} (saldo total ${money(sale.balance)}).',
      if (sale.lateFee > 0 && !sale.lateFeeCondoned)
        'Moratorio acumulado: ${money(sale.lateFee)}.',
      'Quedamos atentos para confirmar tu abono. ¡Gracias!',
    ];
    final uri = Uri.parse('https://wa.me/$normalized?text=${Uri.encodeComponent(parts.join('\n'))}');
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      if (mounted) toast(context, 'No se pudo abrir WhatsApp', error: true);
    }
  }

  Future<void> _addCollectionNote(SaleSummary sale) async {
    final noteCtrl = TextEditingController();
    final dateCtrl = TextEditingController(text: sale.promisedDate);
    final amtCtrl = TextEditingController(
        text: sale.promisedAmount != null ? sale.promisedAmount!.toStringAsFixed(2) : '');
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('Promesa / Nota · Venta #${sale.id}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: noteCtrl,
                decoration: fieldDecoration('Detalle de llamada o visita'),
                maxLines: 2,
              ),
              const SizedBox(height: 10),
              TextField(
                controller: dateCtrl,
                decoration: fieldDecoration('Fecha promesa (AAAA-MM-DD)', hint: 'Ej. 2027-01-15'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: amtCtrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: fieldDecoration('Monto promesa (opcional)'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
          ],
        ),
      );
      if (ok != true || noteCtrl.text.trim().isEmpty) return;
      final amt = double.tryParse(amtCtrl.text.trim());
      final res = await Api.postQueuedIfOffline(
        '/sales/${sale.id}/collection-note',
        {
          'note': noteCtrl.text.trim(),
          if (dateCtrl.text.trim().isNotEmpty) 'promised_date': dateCtrl.text.trim(),
          if (amt != null && amt > 0) 'promised_amount': amt,
        },
        label: 'Nota cobranza #${sale.id}',
      );
      if (mounted) {
        toast(context, res['queued'] == true ? 'Sin señal: nota encolada para sincronizar' : 'Gestión de cobranza registrada');
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      noteCtrl.dispose();
      dateCtrl.dispose();
      amtCtrl.dispose();
    }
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
      final res = await Api.postQueuedIfOffline(
        '/sales/${sale.id}/payments',
        {
          'amount': value,
          'method': method,
        },
        label: 'Abono venta #${sale.id} (${money(value)})',
      );
      if (mounted) {
        await showActionSuccess(
          context,
          title: res['queued'] == true ? 'Abono guardado offline' : '¡Cobro completado!',
          detail: res['queued'] == true ? 'Se enviará al recuperar señal · #$method' : 'Venta #${sale.id} · $method',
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
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final opt in const [
                        ('overdue', 'Vencidas'),
                        ('promises_today', 'Promesas hoy'),
                        ('all', 'Todas'),
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(opt.$2),
                            selected: _filter == opt.$1,
                            onSelected: (_) {
                              setState(() => _filter = opt.$1);
                              _reload();
                            },
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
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
                          if (s.daysOverdue > 0 || s.lateFee > 0) ...[
                            const SizedBox(height: 4),
                            Text(
                              '${s.daysOverdue}d atraso${s.lateFee > 0 ? ' · Moratorio: ${money(s.lateFee)}' : ''}',
                              style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.error,
                                  fontWeight: FontWeight.w600),
                            ),
                          ],
                          if (s.promisedDate.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              'Promesa: ${s.promisedToday ? 'HOY' : formatDay(s.promisedDate)}${s.promisedAmount != null ? ' · ${money(s.promisedAmount!)}' : ''}',
                              style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.warning,
                                  fontWeight: FontWeight.w700),
                            ),
                          ],
                          if (s.latestNote.isNotEmpty)
                            Text(s.latestNote,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                    fontSize: 12,
                                    color: Theme.of(context)
                                        .colorScheme
                                        .onSurfaceVariant)),
                          const SizedBox(height: 8),
                          const Divider(height: 1),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            alignment: WrapAlignment.spaceBetween,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Text('Saldo ${money(s.balance)}',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700)),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  IconButton(
                                    tooltip: 'Registrar promesa / nota',
                                    icon: const Icon(Icons.event_note_outlined, size: 20),
                                    onPressed: () => _addCollectionNote(s),
                                  ),
                                  IconButton(
                                    tooltip: 'Recordar por WhatsApp',
                                    icon: const Icon(Icons.chat_outlined, size: 20, color: AppColors.success),
                                    onPressed: () => _sendWhatsAppReminder(s),
                                  ),
                                  FilledButton.icon(
                                    onPressed: () => _paySale(s),
                                    icon: const Icon(Icons.payments_outlined, size: 18),
                                    label: const Text('Cobrar'),
                                  ),
                                ],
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

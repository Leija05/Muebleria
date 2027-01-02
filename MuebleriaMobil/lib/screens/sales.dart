import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../services/pdf_receipt.dart';
import '../widgets/action_success.dart';
import '../widgets/nova_dialog.dart';

class SalesPage extends StatefulWidget {
  const SalesPage({super.key});

  @override
  State<SalesPage> createState() => _SalesPageState();
}

class _SalesPageState extends State<SalesPage> {
  final _search = TextEditingController();
  String _section = 'ventas';
  String _filter = 'todas';
  Future<List<SaleSummary>>? _future;
  Future<List<Map<String, dynamic>>>? _quotesFuture;
  Future<List<Customer>>? _customersFuture;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    final q = _search.text.trim();
    final salesFuture = Api.getList('/sales', q.isEmpty ? null : {'q': q})
        .then((rows) => rows.map(SaleSummary.fromJson).toList());
    final quotesFuture = Api.getList('/quotes')
        .then((rows) => rows.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList());
    final customersFuture = Api.getList('/customers', q.isEmpty ? null : {'q': q})
        .then((rows) => rows.map(Customer.fromJson).toList());
    setState(() {
      _future = salesFuture;
      _quotesFuture = quotesFuture;
      _customersFuture = customersFuture;
    });
    await Future.wait([
      salesFuture.catchError((_) => <SaleSummary>[]),
      quotesFuture.catchError((_) => <Map<String, dynamic>>[]),
      customersFuture.catchError((_) => <Customer>[]),
    ]);
  }

  List<SaleSummary> _applyFilter(List<SaleSummary> rows) {
    switch (_filter) {
      case 'activas':
        return rows.where((s) => s.status == 'activa').toList();
      case 'apartados':
        return rows.where((s) => s.status == 'apartado').toList();
      case 'liquidadas':
        return rows.where((s) => s.status == 'liquidada').toList();
      case 'vencidas':
        return rows.where((s) => s.overdue > 0).toList();
      default:
        return rows;
    }
  }

  Future<void> _openDetail(SaleSummary sale) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => SaleDetailSheet(saleId: sale.id, onChanged: _reload),
    );
    if (mounted) _reload();
  }

  Future<void> _newSale([Map<String, dynamic>? quoteSeed]) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => NewSaleSheet(onCreated: _reload, quoteSeed: quoteSeed),
    );
    if (mounted) _reload();
  }

  Future<void> _newCustomerDialog() async {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final addrCtrl = TextEditingController();
    final colCtrl = TextEditingController();
    final cityCtrl = TextEditingController(text: 'Nuevo Laredo, Tamps.');
    final curpCtrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Nuevo cliente'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: nameCtrl, decoration: fieldDecoration('Nombre completo *')),
                const SizedBox(height: 10),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: fieldDecoration('Teléfono *')),
                const SizedBox(height: 10),
                TextField(controller: addrCtrl, decoration: fieldDecoration('Domicilio (calle y número)')),
                const SizedBox(height: 10),
                TextField(controller: colCtrl, decoration: fieldDecoration('Colonia')),
                const SizedBox(height: 10),
                TextField(controller: cityCtrl, decoration: fieldDecoration('Ciudad / Estado')),
                const SizedBox(height: 10),
                TextField(controller: curpCtrl, decoration: fieldDecoration('CURP / Folio INE (opcional)')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
          ],
        ),
      );
      if (ok != true || nameCtrl.text.trim().isEmpty || phoneCtrl.text.trim().isEmpty) return;
      await Api.post('/customers', {
        'name': nameCtrl.text.trim(),
        'phone': phoneCtrl.text.trim(),
        if (addrCtrl.text.trim().isNotEmpty) 'address': addrCtrl.text.trim(),
        if (colCtrl.text.trim().isNotEmpty) 'neighborhood': colCtrl.text.trim(),
        if (cityCtrl.text.trim().isNotEmpty) 'city': cityCtrl.text.trim(),
        if (curpCtrl.text.trim().isNotEmpty) 'curp': curpCtrl.text.trim().toUpperCase(),
      });
      if (mounted) {
        toast(context, 'Cliente registrado');
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      nameCtrl.dispose();
      phoneCtrl.dispose();
      addrCtrl.dispose();
      colCtrl.dispose();
      cityCtrl.dispose();
      curpCtrl.dispose();
    }
  }

  Future<void> _editCreditDialog(Customer c) async {
    bool approved = c.creditApproved;
    final limitCtrl = TextEditingController(text: c.creditLimit.toStringAsFixed(0));
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: Text('Crédito · ${c.name}'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                SwitchListTile(
                  value: approved,
                  onChanged: (v) => setS(() => approved = v),
                  title: const Text('Crédito aprobado'),
                  contentPadding: EdgeInsets.zero,
                ),
                TextField(
                  controller: limitCtrl,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: fieldDecoration('Límite de crédito (MXN)'),
                ),
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
            ],
          ),
        ),
      );
      if (ok != true) return;
      await Api.put('/customers/${c.id}/credit', {
        'id_checked': true,
        'credit_approved': approved,
        'credit_limit': double.tryParse(limitCtrl.text.trim()) ?? 0,
      });
      if (mounted) {
        toast(context, 'Límite crediticio actualizado');
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      limitCtrl.dispose();
    }
  }

  Future<void> _shareQuoteWhatsApp(Map<String, dynamic> q) async {
    final items = (q['items'] as List? ?? []).whereType<Map>().toList();
    final lines = items.map((i) => '• ${i['qty']}x ${i['name']}').join('\n');
    final msg = [
      'Hola ${q['customer'] ?? ''}, te compartimos tu cotización #${q['id']} de *Nova Furniture*:',
      lines,
      'Contado: ${money(q['total_cash'])} | Crédito: ${money(q['total_credit'])}',
      'Vigencia hasta: ${formatDay('${q['valid_until'] ?? ''}')}',
    ].join('\n\n');
    final uri = Uri.parse('https://wa.me/?text=${Uri.encodeComponent(msg)}');
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      if (mounted) toast(context, 'No se pudo abrir WhatsApp', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canCreate = Session.can(['vendedor']);
    return Scaffold(
      floatingActionButton: _section == 'clientes'
          ? (canCreate
              ? FloatingActionButton.extended(
                  onPressed: _newCustomerDialog,
                  icon: const Icon(Icons.person_add_outlined),
                  label: const Text('Nuevo cliente'),
                )
              : null)
          : (canCreate
              ? FloatingActionButton.extended(
                  onPressed: () => _newSale(),
                  icon: const Icon(Icons.add),
                  label: const Text('Nueva venta'),
                )
              : null),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
            child: SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'ventas', label: Text('Ventas'), icon: Icon(Icons.receipt_long_outlined, size: 17)),
                ButtonSegment(value: 'cotizaciones', label: Text('Cotizac.'), icon: Icon(Icons.request_quote_outlined, size: 17)),
                ButtonSegment(value: 'clientes', label: Text('Clientes'), icon: Icon(Icons.people_outline, size: 17)),
              ],
              selected: {_section},
              onSelectionChanged: (s) => setState(() => _section = s.first),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _reload,
              child: _section == 'cotizaciones'
                  ? _buildQuotesList()
                  : _section == 'clientes'
                      ? _buildCustomersList()
                      : FutureBuilder<List<SaleSummary>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                  child: ErrorState(error: snap.error!, onRetry: _reload),
                );
              }
              return const LoadingView(message: 'Cargando ventas...');
            }
            final all = snap.data!;
            final rows = _applyFilter(all);
            final total = all.fold<double>(0, (a, s) => a + s.total);
            final balance = all.fold<double>(0, (a, s) => a + s.balance);
            final overdue = all.fold<double>(0, (a, s) => a + s.overdue);

            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
              children: [
                TextField(
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  onChanged: (_) => setState(() {}),
                  onSubmitted: (_) => _reload(),
                  decoration: fieldDecoration(
                    'Buscar por cliente, teléfono o folio',
                    hint: 'Escribe y pulsa buscar',
                    prefix: const Icon(Icons.search),
                  ).copyWith(
                    suffixIcon: _search.text.isEmpty
                        ? null
                        : IconButton(
                            icon: const Icon(Icons.clear),
                            onPressed: () {
                              _search.clear();
                              _reload();
                            },
                          ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: StatTile(
                        label: 'Total',
                        value: compactMoney(total),
                        icon: Icons.receipt_long_outlined,
                        color: AppColors.brand,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: StatTile(
                        label: 'Saldo',
                        value: compactMoney(balance),
                        icon: Icons.account_balance_wallet_outlined,
                        color: AppColors.info,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: StatTile(
                        label: 'Vencido',
                        value: compactMoney(overdue),
                        icon: Icons.warning_amber_outlined,
                        color: AppColors.error,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final f in [
                        ['todas', 'Todas'],
                        ['activas', 'Activas'],
                        ['apartados', 'Apartados'],
                        ['liquidadas', 'Liquidadas'],
                        ['vencidas', 'Vencidas'],
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(f[1]),
                            selected: _filter == f[0],
                            onSelected: (_) => setState(() => _filter = f[0]),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                SectionHeader(title: 'Historial de ventas', subtitle: '${rows.length} registros'),
                const SizedBox(height: 10),
                if (rows.isEmpty)
                  EmptyState(
                    icon: Icons.receipt_long_outlined,
                    title: 'Sin ventas',
                    message: 'No hay ventas que coincidan con los filtros.',
                  )
                else
                  ...rows.map(
                    (s) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        onTap: () => _openDetail(s),
                        child: _SaleCard(sale: s),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuotesList() => FutureBuilder<List<Map<String, dynamic>>>(
        future: _quotesFuture,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return SingleChildScrollView(child: ErrorState(error: snap.error!, onRetry: _reload));
            }
            return const LoadingView(message: 'Cargando cotizaciones...');
          }
          final quotes = snap.data!;
          if (quotes.isEmpty) {
            return const EmptyState(
              icon: Icons.request_quote_outlined,
              title: 'Sin cotizaciones',
              message: 'Arma un carrito en Nueva venta y guárdalo como cotización.',
            );
          }
          return ListView(
            primary: false,
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 96),
            children: [
              SectionHeader(title: 'Cotizaciones', subtitle: '${quotes.length} registradas'),
              const SizedBox(height: 10),
              ...quotes.map((q) {
                final converted = q['status'] == 'convertida';
                final items = (q['items'] as List? ?? []).whereType<Map>().toList();
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                'Cotización #${q['id']} · ${q['customer'] ?? 'Cliente'}',
                                style: const TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                            StatusChip(
                              label: converted ? 'Convertida' : 'Hasta ${formatDay('${q['valid_until'] ?? ''}')}',
                              color: converted ? AppColors.info : AppColors.success,
                              compact: true,
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          items.map((i) => '${i['qty']}x ${i['name']}').join(', '),
                          style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Contado ${money(q['total_cash'])} · Créd. ${money(q['total_credit'])}',
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  tooltip: 'Enviar por WhatsApp',
                                  icon: const Icon(Icons.chat_outlined, size: 20, color: AppColors.success),
                                  onPressed: () => _shareQuoteWhatsApp(q),
                                ),
                                if (!converted)
                                  FilledButton.tonal(
                                    onPressed: () => _newSale(q),
                                    child: const Text('Vender'),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ],
          );
        },
      );

  Widget _buildCustomersList() => FutureBuilder<List<Customer>>(
        future: _customersFuture,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return SingleChildScrollView(child: ErrorState(error: snap.error!, onRetry: _reload));
            }
            return const LoadingView(message: 'Cargando clientes...');
          }
          final customers = snap.data!;
          final q = _search.text.trim().toLowerCase();
          final filtered = customers
              .where((c) => q.isEmpty || c.name.toLowerCase().contains(q) || c.phone.contains(q))
              .toList();
          return ListView(
            primary: false,
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 96),
            children: [
              TextField(
                controller: _search,
                onChanged: (_) => setState(() {}),
                decoration: fieldDecoration('Buscar cliente o teléfono', prefix: const Icon(Icons.search)),
              ),
              const SizedBox(height: 12),
              SectionHeader(title: 'Directorio y crédito', subtitle: '${filtered.length} clientes'),
              const SizedBox(height: 10),
              ...filtered.map(
                (c) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AppCard(
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(c.name, style: const TextStyle(fontWeight: FontWeight.w800)),
                              if (c.phone.isNotEmpty)
                                Text(c.phone, style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                              if (c.address.isNotEmpty)
                                Text(c.address, style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                              const SizedBox(height: 6),
                              StatusChip(
                                label: c.creditApproved ? 'Crédito ${money(c.creditLimit)}' : 'Solo contado',
                                color: c.creditApproved ? AppColors.success : AppColors.outline,
                                compact: true,
                              ),
                            ],
                          ),
                        ),
                        if (Session.role == 'admin')
                          IconButton(
                            tooltip: 'Aprobar o ajustar crédito',
                            icon: const Icon(Icons.credit_score_outlined),
                            onPressed: () => _editCreditDialog(c),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      );
}

class _SaleCard extends StatelessWidget {
  final SaleSummary sale;

  const _SaleCard({required this.sale});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 6,
          runSpacing: 6,
          children: [
            Text(
              'Venta #${sale.id}',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: scheme.onSurface,
              ),
            ),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [
                StatusChip(
                  label: sale.statusLabel,
                  color: sale.statusColor,
                  icon: sale.statusIcon,
                  compact: true,
                ),
                StatusChip(
                  label: sale.deliveryLabel,
                  color: sale.deliveryColor,
                  icon: Icons.local_shipping_outlined,
                  compact: true,
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Icon(Icons.person_outline, size: 15, color: scheme.onSurfaceVariant),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                sale.customer,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
              ),
            ),
            Text(
              formatDay(sale.day),
              style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
            ),
          ],
        ),
        if (sale.items.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: sale.items.take(3).map((item) {
              return Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: scheme.primaryContainer.withValues(alpha: .5),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  '${item['qty']}x ${item['name'] ?? ''}',
                  style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: scheme.onPrimaryContainer),
                ),
              );
            }).toList(),
          ),
        ],
        const SizedBox(height: 12),
        const Divider(height: 1),
        const SizedBox(height: 10),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Total', style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
            Text(
              money(sale.total),
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
            ),
          ],
        ),
        const SizedBox(height: 6),
        ProgressLine(value: sale.progress, color: sale.statusColor),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Pagado ${money(sale.paid)}',
              style: TextStyle(fontSize: 12, color: AppColors.success),
            ),
            Text(
              sale.status == 'cancelada'
                  ? 'Cancelada'
                  : 'Saldo ${money(sale.balance)}',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: sale.overdue > 0 ? AppColors.error : scheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
        if (sale.overdue > 0) ...[
          const SizedBox(height: 8),
          StatusChip(
            label: 'Vencido: ${money(sale.overdue)}',
            color: AppColors.error,
            icon: Icons.warning_amber_outlined,
            compact: true,
          ),
        ],
      ],
    );
  }
}

class SaleDetailSheet extends StatefulWidget {
  final int saleId;
  final VoidCallback onChanged;

  const SaleDetailSheet({super.key, required this.saleId, required this.onChanged});

  @override
  State<SaleDetailSheet> createState() => _SaleDetailSheetState();
}

class _SaleDetailSheetState extends State<SaleDetailSheet> {
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = Api.getMap('/sales/${widget.saleId}');
    });
  }

  Future<void> _registerPayment(double balance) async {
    final amountCtrl = TextEditingController(text: balance.toStringAsFixed(2));
    String method = 'efectivo';
    try {
      final ok = await showNovaDialog<bool>(
        context: context,
        title: 'Registrar pago',
        subtitle: 'Venta #${widget.saleId} · Saldo pendiente ${money(balance)}',
        icon: Icons.payments_rounded,
        tone: NovaDialogTone.success,
        children: [
          StatefulBuilder(
            builder: (ctx, setDialogState) => Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                NovaDialogField(
                  controller: amountCtrl,
                  label: 'Monto a abonar',
                  icon: Icons.attach_money_rounded,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  autofocus: true,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration: fieldDecoration('Forma de pago'),
                  items: const [
                    DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                    DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                    DropdownMenuItem(value: 'transferencia', child: Text('Transferencia')),
                  ],
                  onChanged: (v) => setDialogState(() => method = v ?? 'efectivo'),
                ),
              ],
            ),
          ),
        ],
        actionsBuilder: (ctx) => [
          NovaDialogAction(
            label: 'Cancelar',
            onPressed: () => Navigator.pop(ctx, false),
          ),
          NovaDialogAction(
            label: 'Registrar pago',
            icon: Icons.check_rounded,
            filled: true,
            onPressed: () => Navigator.pop(ctx, true),
          ),
        ],
      );
      if (ok != true || !mounted) return;
      final amount = double.tryParse(amountCtrl.text.trim());
      if (amount == null || amount <= 0) {
        toast(context, 'Ingresa un monto válido', error: true);
        return;
      }
      final res = await Api.postQueuedIfOffline(
        '/sales/${widget.saleId}/payments',
        {
          'amount': amount,
          'method': method,
        },
        label: 'Abono Venta #${widget.saleId}',
      );
      final isQueued = res['queued'] == true;
      if (mounted) {
        await showActionSuccess(
          context,
          title: isQueued ? 'Guardado sin conexión' : '¡Pago registrado!',
          detail: isQueued
              ? 'Venta #${widget.saleId} · Se sincronizará al recuperar señal'
              : 'Venta #${widget.saleId} · $method',
          amount: money(amount),
          icon: isQueued ? Icons.cloud_upload_outlined : Icons.payments_rounded,
        );
      }
      if (mounted) {
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      amountCtrl.dispose();
    }
  }

  Future<void> _voidPayment(int paymentId) async {
    final reasonCtrl = TextEditingController();
    final confirmed = await showNovaDialog<bool>(
      context: context,
      title: 'Anular pago',
      subtitle: 'Pago #$paymentId · Venta #${widget.saleId}',
      icon: Icons.undo_rounded,
      tone: NovaDialogTone.warning,
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.warning.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.warning.withValues(alpha: 0.25)),
          ),
          child: const Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.info_outline_rounded, size: 18, color: AppColors.warning),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'El pago quedará marcado como anulado y el saldo de la venta volverá a recalcularse.',
                  style: TextStyle(fontSize: 12.5, height: 1.4),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        NovaDialogField(
          controller: reasonCtrl,
          label: 'Motivo de la anulación',
          hint: 'Ej. Pago duplicado o error de captura',
          icon: Icons.edit_note_rounded,
          maxLines: 3,
          autofocus: true,
        ),
      ],
      actionsBuilder: (ctx) => [
        NovaDialogAction(label: 'Conservar pago', onPressed: () => Navigator.pop(ctx, false)),
        NovaDialogAction(
          label: 'Anular pago',
          icon: Icons.undo_rounded,
          filled: true,
          danger: true,
          onPressed: () {
            if (reasonCtrl.text.trim().isEmpty) {
              toast(ctx, 'Indica el motivo de la anulación', error: true);
              return;
            }
            Navigator.pop(ctx, true);
          },
        ),
      ],
    );
    final reason = reasonCtrl.text.trim();
    reasonCtrl.dispose();
    if (confirmed != true || !mounted) return;
    try {
      await Api.post('/payments/$paymentId/void', {'reason': reason});
      if (mounted) {
        toast(context, 'Pago anulado');
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  Future<void> _cancelSale() async {
    final reasonCtrl = TextEditingController();
    final confirmed = await showNovaDialog<bool>(
      context: context,
      title: 'Cancelar venta',
      subtitle: 'Venta #${widget.saleId} · Esta acción no se puede deshacer',
      icon: Icons.cancel_outlined,
      tone: NovaDialogTone.danger,
      children: [
        const NovaDialogSection(
          title: 'Efecto al cancelar',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _CancelBullet('Se restaurará el stock de los artículos ya entregados.'),
              _CancelBullet('Se cancelarán las entregas pendientes o fallidas.'),
              _CancelBullet('Se anulará la comisión asociada a esta venta.'),
            ],
          ),
        ),
        NovaDialogField(
          controller: reasonCtrl,
          label: 'Motivo de cancelación',
          hint: 'Ej. Cliente desistió de la compra',
          icon: Icons.edit_note_rounded,
          maxLines: 3,
          autofocus: true,
        ),
      ],
      actionsBuilder: (ctx) => [
        NovaDialogAction(label: 'Mantener venta', onPressed: () => Navigator.pop(ctx, false)),
        NovaDialogAction(
          label: 'Cancelar venta',
          icon: Icons.warning_amber_rounded,
          filled: true,
          danger: true,
          onPressed: () {
            if (reasonCtrl.text.trim().isEmpty) {
              toast(ctx, 'Indica el motivo de cancelación', error: true);
              return;
            }
            Navigator.pop(ctx, true);
          },
        ),
      ],
    );
    final reason = reasonCtrl.text.trim();
    reasonCtrl.dispose();
    if (confirmed != true || !mounted) return;
    try {
      await Api.post('/sales/${widget.saleId}/cancel', {'reason': reason});
      if (mounted) {
        toast(context, 'Venta cancelada');
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  Future<void> _convertApartado() async {
    String targetType = 'contado';
    String freq = 'quincenal';
    final numCtrl = TextEditingController(text: '12');
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: const Text('Convertir apartado'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: targetType,
                  decoration: fieldDecoration('Modalidad destino'),
                  items: const [
                    DropdownMenuItem(value: 'contado', child: Text('Contado')),
                    DropdownMenuItem(value: 'credito', child: Text('Crédito')),
                  ],
                  onChanged: (v) => setS(() => targetType = v ?? 'contado'),
                ),
                if (targetType == 'credito') ...[
                  const SizedBox(height: 10),
                  TextField(
                    controller: numCtrl,
                    keyboardType: TextInputType.number,
                    decoration: fieldDecoration('N° de pagos'),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: freq,
                    decoration: fieldDecoration('Frecuencia'),
                    items: const [
                      DropdownMenuItem(value: 'semanal', child: Text('Semanal')),
                      DropdownMenuItem(value: 'quincenal', child: Text('Quincenal')),
                      DropdownMenuItem(value: 'mensual', child: Text('Mensual')),
                    ],
                    onChanged: (v) => setS(() => freq = v ?? 'quincenal'),
                  ),
                ],
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Convertir')),
            ],
          ),
        ),
      );
      if (ok != true) return;
      await Api.post('/sales/${widget.saleId}/convert-apartado', {
        'type': targetType,
        if (targetType == 'credito') 'num_payments': int.tryParse(numCtrl.text) ?? 12,
        if (targetType == 'credito') 'frequency': freq,
      });
      if (mounted) {
        toast(context, 'Apartado convertido correctamente');
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      numCtrl.dispose();
    }
  }

  Future<void> _restructureCredit() async {
    String freq = 'quincenal';
    final numCtrl = TextEditingController(text: '12');
    final reasonCtrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: const Text('Reestructurar crédito'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: numCtrl,
                  keyboardType: TextInputType.number,
                  decoration: fieldDecoration('Nuevo N° de pagos (1–104)'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: freq,
                  decoration: fieldDecoration('Frecuencia'),
                  items: const [
                    DropdownMenuItem(value: 'semanal', child: Text('Semanal')),
                    DropdownMenuItem(value: 'quincenal', child: Text('Quincenal')),
                    DropdownMenuItem(value: 'mensual', child: Text('Mensual')),
                  ],
                  onChanged: (v) => setS(() => freq = v ?? 'quincenal'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: reasonCtrl,
                  decoration: fieldDecoration('Motivo del convenio *'),
                ),
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Aplicar convenio')),
            ],
          ),
        ),
      );
      if (ok != true) return;
      await Api.post('/sales/${widget.saleId}/restructure', {
        'num_payments': int.tryParse(numCtrl.text) ?? 12,
        'frequency': freq,
        'reason': reasonCtrl.text.trim().isEmpty ? 'Convenio de pago desde móvil' : reasonCtrl.text.trim(),
      });
      if (mounted) {
        toast(context, 'Calendario de crédito reestructurado');
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      numCtrl.dispose();
      reasonCtrl.dispose();
    }
  }

  Future<void> _condoneLateFee() async {
    final reason = await textPrompt(
      context,
      title: 'Condonar moratorio',
      label: 'Motivo de condonación',
      hint: 'Ej. Convenio con cliente',
    );
    if (reason == null || !mounted) return;
    try {
      await Api.post('/sales/${widget.saleId}/condone-late-fee', {'reason': reason});
      if (mounted) {
        toast(context, 'Moratorio condonado');
        widget.onChanged();
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canPay = Session.can(['vendedor', 'cobrador']);
    final canCancel = Session.role == 'admin';
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: .9,
      maxChildSize: .95,
      minChildSize: .5,
      builder: (context, scrollCtrl) => FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return ErrorState(error: snap.error!, onRetry: _reload);
            }
            return const LoadingView(message: 'Cargando venta...');
          }
          final d = snap.data!;
          final sale = SaleSummary.fromJson(d);
          final items = (d['items'] as List? ?? [])
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final payments = (d['payments'] as List? ?? [])
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final installments = (d['installments'] as List? ?? [])
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final deliveries = (d['deliveries'] as List? ?? [])
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          final customer = asMap(d['customerData']);

          return ListView(
            controller: scrollCtrl,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Venta #${sale.id}',
                      style: Theme.of(context)
                          .textTheme
                          .headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w800),
                    ),
                  ),
                  StatusChip(
                      label: sale.statusLabel,
                      color: sale.statusColor,
                      icon: sale.statusIcon),
                ],
              ),
              const SizedBox(height: 16),
              if (canPay && (sale.status == 'activa' || sale.status == 'apartado') && sale.balance > 0)
                FilledButton.icon(
                  onPressed: () => _registerPayment(sale.balance),
                  icon: const Icon(Icons.payments_outlined),
                  label: Text('Registrar pago · ${money(sale.balance)}'),
                ),
              if (canPay && sale.status == 'apartado') ...[
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _convertApartado,
                  icon: const Icon(Icons.swap_horiz_rounded),
                  label: const Text('Convertir apartado a venta'),
                ),
              ],
              if (Session.role == 'admin' && sale.type == 'credito' && sale.status == 'activa' && sale.balance > 0) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: _restructureCredit,
                      icon: const Icon(Icons.calendar_month_outlined, size: 18),
                      label: const Text('Reestructurar'),
                    ),
                    if (sale.lateFee > 0 && !sale.lateFeeCondoned)
                      OutlinedButton.icon(
                        onPressed: _condoneLateFee,
                        icon: const Icon(Icons.money_off_outlined, size: 18),
                        label: const Text('Condonar mora'),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: () async {
                      await PdfReceiptBuilder.shareStatementWhatsApp(
                        saleId: sale.id,
                        customerName: sale.customer,
                        phone: sale.phone,
                        total: sale.total,
                        paid: sale.paid,
                        balance: sale.balance,
                      );
                    },
                    icon: const Icon(Icons.chat_outlined, size: 18),
                    label: const Text('Estado por WhatsApp'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      final pdfBytes = PdfReceiptBuilder.buildSaleStatementPdf(
                        saleId: sale.id,
                        customerName: sale.customer,
                        phone: sale.phone,
                        status: sale.status,
                        saleType: sale.type,
                        total: sale.total,
                        paid: sale.paid,
                        balance: sale.balance,
                        payments: payments,
                      );
                      toast(context, 'Recibo PDF vectorial generado (${pdfBytes.length} bytes)');
                    },
                    icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                    label: const Text('Recibo PDF'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (canCancel && sale.status != 'cancelada')
                OutlinedButton.icon(
                  onPressed: _cancelSale,
                  icon: const Icon(Icons.cancel_outlined),
                  label: const Text('Cancelar venta'),
                  style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.error,
                      side: const BorderSide(color: AppColors.error)),
                ),
              const SizedBox(height: 16),
              AppCard(
                child: Column(
                  children: [
                    DetailRow(label: 'Cliente', value: sale.customer),
                    if (sale.phone.isNotEmpty)
                      DetailRow(label: 'Teléfono', value: sale.phone),
                    if (customer['address'] != null)
                      DetailRow(label: 'Dirección', value: '${customer['address']}'),
                    DetailRow(label: 'Vendedor', value: sale.seller),
                    DetailRow(label: 'Fecha', value: formatDay(sale.day)),
                    DetailRow(
                        label: 'Tipo',
                        value: sale.type == 'credito'
                            ? 'Crédito'
                            : sale.type == 'apartado'
                                ? 'Apartado'
                                : 'Contado'),
                    if (sale.apartadoExpiresAt.isNotEmpty && sale.status == 'apartado')
                      DetailRow(
                          label: 'Vigencia',
                          value: formatDay(sale.apartadoExpiresAt),
                          valueStyle: TextStyle(
                              color: sale.apartadoExpired ? AppColors.error : AppColors.warning,
                              fontWeight: FontWeight.w700)),
                    if (sale.lateFee > 0 && !sale.lateFeeCondoned)
                      DetailRow(
                          label: 'Moratorio',
                          value: '${money(sale.lateFee)} (${sale.daysOverdue}d)',
                          valueStyle: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w700)),
                    DetailRow(
                        label: 'Entrega',
                        value: sale.deliveryLabel,
                        valueStyle: TextStyle(
                            color: sale.deliveryColor,
                            fontWeight: FontWeight.w700)),
                    DetailRow(label: 'Total', value: money(sale.total)),
                    DetailRow(
                        label: 'Pagado',
                        value: money(sale.paid),
                        valueStyle: const TextStyle(
                            color: AppColors.success,
                            fontWeight: FontWeight.w700)),
                    DetailRow(
                        label: 'Saldo',
                        value: money(sale.balance),
                        valueStyle: TextStyle(
                            color: sale.overdue > 0
                                ? AppColors.error
                                : Theme.of(context).colorScheme.onSurface,
                            fontWeight: FontWeight.w700)),
                    if (sale.overdue > 0)
                      DetailRow(
                          label: 'Vencido',
                          value: money(sale.overdue),
                          valueStyle: const TextStyle(
                              color: AppColors.error,
                              fontWeight: FontWeight.w700)),
                    if (d['notes'] != null && '${d['notes']}'.isNotEmpty)
                      DetailRow(label: 'Notas', value: '${d['notes']}'),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              const SectionHeader(title: 'Artículos'),
              const SizedBox(height: 8),
              ...items.map((i) => AppCard(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${i['name'] ?? ''}',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700)),
                              Text(
                                  '${i['sku'] ?? ''} · ${i['qty']} pza(s) · Entregado: ${i['delivered_qty'] ?? 0}/${i['qty']} · ${money(i['unit_price'])}',
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant)),
                            ],
                          ),
                        ),
                        Text(
                          money((i['qty'] as num? ?? 0) * (i['unit_price'] as num? ?? 0)),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ],
                    ),
                  )),
              if (installments.isNotEmpty) ...[
                const SizedBox(height: 20),
                SectionHeader(title: 'Abonos', subtitle: '${installments.length} parcialidades'),
                const SizedBox(height: 8),
                ...installments.map((i) {
                  final paid = (i['paid'] as num? ?? 0).toDouble();
                  final amount = (i['amount'] as num? ?? 0).toDouble();
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Abono #${i['number']} · ${formatDay('${i['due_date']}')}',
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                          ),
                          StatusChip(
                            label: paid >= amount ? 'Pagado' : 'Pendiente',
                            color: paid >= amount ? AppColors.success : AppColors.warning,
                            compact: true,
                          ),
                          const SizedBox(width: 10),
                          Text(money(amount),
                              style: const TextStyle(fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                  );
                }),
              ],
              if (payments.isNotEmpty) ...[
                const SizedBox(height: 20),
                const SectionHeader(title: 'Pagos registrados'),
                const SizedBox(height: 8),
                ...payments.map((p) {
                  final voided = p['voided'] == true;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  money(p['amount']),
                                  style: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    decoration: voided
                                        ? TextDecoration.lineThrough
                                        : null,
                                  ),
                                ),
                                Text(
                                  '${p['method']} · ${formatDay('${p['day']}')} · ${p['user_name'] ?? ''}',
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant),
                                ),
                              ],
                            ),
                          ),
                          if (voided)
                            const StatusChip(
                                label: 'Anulado',
                                color: AppColors.outline,
                                compact: true)
                          else if (Session.role == 'admin')
                            IconButton(
                              tooltip: 'Anular pago',
                              icon: const Icon(Icons.undo_outlined, size: 18),
                              onPressed: () => _voidPayment((p['id'] as num).toInt()),
                            ),
                        ],
                      ),
                    ),
                  );
                }),
              ],
              if (deliveries.isNotEmpty) ...[
                const SizedBox(height: 20),
                const SectionHeader(title: 'Entregas'),
                const SizedBox(height: 8),
                ...deliveries.map((del) => AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Entrega #${del['id']} · ${formatDay('${del['scheduled_date']}')}',
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                          ),
                          StatusChip(
                              label: '${del['status']}',
                              color: AppColors.info,
                              compact: true),
                        ],
                      ),
                    )),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _SaleLine {
  final Product product;
  final TextEditingController qty;

  _SaleLine(this.product) : qty = TextEditingController(text: '1');

  int get quantity => int.tryParse(qty.text) ?? 0;
  void dispose() => qty.dispose();
}

class NewSaleSheet extends StatefulWidget {
  final VoidCallback onCreated;
  final Map<String, dynamic>? quoteSeed;

  const NewSaleSheet({super.key, required this.onCreated, this.quoteSeed});

  @override
  State<NewSaleSheet> createState() => _NewSaleSheetState();
}

class _NewSaleSheetState extends State<NewSaleSheet> {
  final _form = GlobalKey<FormState>();
  Future<List<Customer>>? _customersFuture;
  Future<List<Product>>? _productsFuture;
  Customer? _customer;
  String _type = 'contado';
  String _method = 'efectivo';
  String _frequency = 'quincenal';
  final _numPayments = TextEditingController(text: '6');
  final _discount = TextEditingController(text: '0');
  final _downPayment = TextEditingController(text: '0');
  final _notes = TextEditingController();
  final _productSearch = TextEditingController();
  final List<_SaleLine> _lines = [];
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _reloadData();
  }

  void _reloadData() {
    final seedCustId = widget.quoteSeed?['customer_id'];
    final seedItems = (widget.quoteSeed?['items'] as List? ?? []).whereType<Map>().toList();
    setState(() {
      _customersFuture = Api.getList('/customers').then((rows) {
        final list = rows.map(Customer.fromJson).toList();
        if (_customer == null && seedCustId != null) {
          for (final c in list) {
            if (c.id == (seedCustId as num).toInt()) {
              _customer = c;
              break;
            }
          }
        }
        return list;
      });
      _productsFuture = Api.getList('/products').then((rows) {
        final list = rows.map(Product.fromJson).toList();
        if (_lines.isEmpty && seedItems.isNotEmpty) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted || _lines.isNotEmpty) return;
            setState(() {
              for (final si in seedItems) {
                final pid = (si['product_id'] as num?)?.toInt();
                final match = list.cast<Product?>().firstWhere((p) => p?.id == pid, orElse: () => null);
                if (match != null) {
                  final line = _SaleLine(match);
                  line.qty.text = '${si['qty'] ?? 1}';
                  _lines.add(line);
                }
              }
            });
          });
          return list;
        }
        if (Session.tutorialSessionId != null && _lines.isEmpty && list.isNotEmpty) {
              Product? candidate;
              for (final p in list) {
                if (Session.tutorialProductId != null && p.id == Session.tutorialProductId && p.available > 0) {
                  candidate = p;
                  break;
                }
              }
              candidate ??= list.cast<Product?>().firstWhere(
                    (p) => p != null && p.available > 0,
                    orElse: () => null,
                  );
              if (candidate != null && mounted) {
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (mounted && _lines.isEmpty) {
                    setState(() => _lines.add(_SaleLine(candidate!)));
                  }
                });
              }
            }
            return list;
          });
    });
  }

  @override
  void dispose() {
    for (final l in _lines) {
      l.dispose();
    }
    _numPayments.dispose();
    _discount.dispose();
    _downPayment.dispose();
    _notes.dispose();
    _productSearch.dispose();
    super.dispose();
  }

  void _addOrIncrementProduct(Product p) {
    final idx = _lines.indexWhere((l) => l.product.id == p.id);
    setState(() {
      if (idx >= 0) {
        final next = _lines[idx].quantity + 1;
        if (next <= p.available) {
          _lines[idx].qty.text = '$next';
        } else {
          toast(context, 'Stock máximo disponible: ${p.available}', error: true);
        }
      } else {
        _lines.add(_SaleLine(p));
      }
    });
  }

  double get _subtotal => _lines.fold<double>(
        0,
        (sum, l) => sum + l.quantity * (_type == 'credito' ? l.product.priceCredit : l.product.priceCash),
      );

  double get _discountValue => double.tryParse(_discount.text) ?? 0;
  double get _downValue => double.tryParse(_downPayment.text) ?? 0;
  double get _total => (_subtotal - _discountValue).clamp(0, double.infinity);

  double get _eligibleCashDiscount {
    if (_type != 'contado' || _lines.isEmpty) return 0;
    int totalEligibleCents = 0;
    for (final line in _lines) {
      final qty = line.quantity;
      if (qty <= 0) continue;
      final lineCashCents = (line.product.priceCash * 100).round() * qty;
      final twentyCents = (lineCashCents * 0.20).round();
      final costCents = ((line.product.cost ?? 0) * 100).round() * qty;
      final pctCap = line.product.maxCashDiscountPct;
      if (costCents > 0) {
        final marginCents = (lineCashCents - costCents).clamp(0, lineCashCents);
        totalEligibleCents += twentyCents < marginCents ? twentyCents : marginCents;
      } else if (pctCap != null) {
        final capCents = (lineCashCents * (pctCap / 100.0)).round();
        totalEligibleCents += twentyCents < capCents ? twentyCents : capCents;
      } else {
        totalEligibleCents += twentyCents;
      }
    }
    return totalEligibleCents / 100.0;
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (_customer == null) {
      toast(context, 'Selecciona un cliente', error: true);
      return;
    }
    if (_lines.isEmpty) {
      toast(context, 'Agrega al menos un producto', error: true);
      return;
    }
    final items = _lines
        .where((l) => l.quantity > 0)
        .map((l) => {'product_id': l.product.id, 'qty': l.quantity})
        .toList();
    if (items.isEmpty) {
      toast(context, 'Las cantidades deben ser mayores a 0', error: true);
      return;
    }
    final body = <String, dynamic>{
      'customer_id': _customer!.id,
      'type': _type,
      'items': items,
      'discount': _discountValue,
      'down_payment': _downValue,
      'method': _method,
      if (widget.quoteSeed?['id'] != null) 'quote_id': widget.quoteSeed!['id'],
      if (Session.tutorialSessionId != null) 'tutorial_session_id': Session.tutorialSessionId,
    };
    if (_type == 'credito') {
      body['num_payments'] = int.tryParse(_numPayments.text) ?? 1;
      body['frequency'] = _frequency;
    }
    if (_notes.text.trim().isNotEmpty) body['notes'] = _notes.text.trim();

    setState(() => _saving = true);
    try {
      final res = await Api.post('/sales', body);
      if (!mounted) return;
      Navigator.pop(context);
      widget.onCreated();
      if (Session.tutorialSessionId != null) {
        Session.emitTourAction('sale_created');
      }
      toast(context, 'Venta #${res is Map ? res['id'] : ''} registrada');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _saveQuote() async {
    if (_customer == null) {
      toast(context, 'Selecciona un cliente', error: true);
      return;
    }
    final items = _lines
        .where((l) => l.quantity > 0)
        .map((l) => {'product_id': l.product.id, 'qty': l.quantity})
        .toList();
    if (items.isEmpty) {
      toast(context, 'Agrega al menos un producto', error: true);
      return;
    }
    setState(() => _saving = true);
    try {
      final res = await Api.post('/quotes', {
        'customer_id': _customer!.id,
        'items': items,
        if (Session.tutorialSessionId != null) 'tutorial_session_id': Session.tutorialSessionId,
      });
      if (!mounted) return;
      Navigator.pop(context);
      widget.onCreated();
      toast(context, 'Cotización #${res is Map ? res['id'] : ''} guardada');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: .92,
      maxChildSize: .96,
      minChildSize: .6,
      builder: (context, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.viewInsetsOf(context).bottom + 28),
        children: [
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: AppColors.brand.withValues(alpha: .12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.point_of_sale_rounded, color: AppColors.brand),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Nueva venta',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                    ),
                    Text(
                      'Arma el carrito y define contado o plan a crédito.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Cerrar',
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Form(
            key: _form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                FutureBuilder<List<Customer>>(
                  future: _customersFuture,
                  builder: (context, snap) {
                    final customers = snap.data ?? [];
                    if (_customer == null && Session.tutorialCustomerId != null) {
                      for (final c in customers) {
                        if (c.id == Session.tutorialCustomerId) {
                          _customer = c;
                          break;
                        }
                      }
                    }
                    return DropdownButtonFormField<Customer>(
                      isExpanded: true,
                      initialValue: _customer,
                      decoration: fieldDecoration(
                        'Cliente *',
                        prefix: const Icon(Icons.person_outline),
                      ),
                      items: customers
                          .map(
                            (c) => DropdownMenuItem(
                              value: c,
                              child: Text(
                                '${c.name}${c.creditApproved ? ' · Crédito activo' : ' (sin crédito)'}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (v) => setState(() => _customer = v),
                      validator: (v) => v == null ? 'Selecciona un cliente' : null,
                    );
                  },
                ),
                const SizedBox(height: 14),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'contado', icon: Icon(Icons.payments_outlined, size: 18), label: Text('Contado')),
                    ButtonSegment(value: 'credito', icon: Icon(Icons.credit_score_outlined, size: 18), label: Text('Crédito')),
                    ButtonSegment(value: 'apartado', icon: Icon(Icons.bookmark_add_outlined, size: 18), label: Text('Apartado')),
                  ],
                  selected: {_type},
                  onSelectionChanged: (s) => setState(() {
                    _type = s.first;
                    if (_type != 'contado') {
                      _discount.clear();
                    }
                    if (_type == 'contado') {
                      _downPayment.clear();
                    }
                  }),
                ),
                const SizedBox(height: 16),
                const SectionHeader(
                  title: 'Catálogo disponible',
                  subtitle: 'Toca un mueble para agregarlo al pedido',
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _productSearch,
                  decoration: fieldDecoration(
                    'Filtrar mueble o SKU',
                    prefix: const Icon(Icons.search, size: 18),
                  ),
                  onChanged: (_) => setState(() {}),
                ),
                const SizedBox(height: 10),
                FutureBuilder<List<Product>>(
                  future: _productsFuture,
                  builder: (context, snap) {
                    if (snap.connectionState != ConnectionState.done) {
                      return const LinearProgressIndicator();
                    }
                    final q = _productSearch.text.trim().toLowerCase();
                    final products = (snap.data ?? [])
                        .where((p) => p.available > 0)
                        .where((p) => q.isEmpty || p.name.toLowerCase().contains(q) || p.sku.toLowerCase().contains(q))
                        .toList();
                    if (products.isEmpty) {
                      return AppCard(
                        child: Text(
                          q.isEmpty ? 'No hay productos disponibles en stock.' : 'Sin coincidencias para "$q".',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      );
                    }
                    return LayoutBuilder(
                      builder: (context, box) {
                        final cols = box.maxWidth >= 460 ? 2 : 2;
                        final cardW = (box.maxWidth - 10 * (cols - 1)) / cols;
                        return Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: products.map((p) {
                            final price = _type == 'credito' ? p.priceCredit : p.priceCash;
                            final inCart = _lines
                                .where((l) => l.product.id == p.id)
                                .fold<int>(0, (sum, l) => sum + l.quantity);
                            final selected = inCart > 0;
                            return SizedBox(
                              width: cardW,
                              child: Material(
                                color: selected
                                    ? AppColors.brand.withValues(alpha: .08)
                                    : Theme.of(context).colorScheme.surfaceContainerLowest,
                                borderRadius: BorderRadius.circular(14),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(14),
                                  onTap: () => _addOrIncrementProduct(p),
                                  child: Container(
                                    padding: const EdgeInsets.all(11),
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(14),
                                      border: Border.all(
                                        color: selected
                                            ? AppColors.brand
                                            : Theme.of(context).colorScheme.outlineVariant,
                                        width: selected ? 1.5 : 1,
                                      ),
                                    ),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(
                                                p.name,
                                                maxLines: 2,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontWeight: FontWeight.w700,
                                                  fontSize: 12.5,
                                                  height: 1.2,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                                              decoration: BoxDecoration(
                                                color: selected
                                                    ? AppColors.brand
                                                    : AppColors.brand.withValues(alpha: .12),
                                                borderRadius: BorderRadius.circular(999),
                                              ),
                                              child: Text(
                                                selected ? '×$inCart' : '+',
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w800,
                                                  color: selected ? Colors.white : AppColors.brand,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 8),
                                        Row(
                                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                          children: [
                                            Flexible(
                                              child: Text(
                                                money(price),
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontWeight: FontWeight.w800,
                                                  fontSize: 13,
                                                  color: AppColors.brand,
                                                ),
                                              ),
                                            ),
                                            Text(
                                              '${p.available} disp',
                                              style: TextStyle(
                                                fontSize: 10.5,
                                                fontWeight: FontWeight.w600,
                                                color: Theme.of(context).colorScheme.onSurfaceVariant,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            );
                          }).toList(),
                        );
                      },
                    );
                  },
                ),
                if (_lines.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  SectionHeader(
                    title: 'Artículos seleccionados',
                    subtitle: '${_lines.length} mueble(s)',
                  ),
                ],
                const SizedBox(height: 8),
                ..._lines.asMap().entries.map((entry) {
                  final i = entry.key;
                  final line = entry.value;
                  final price = _type == 'credito'
                      ? line.product.priceCredit
                      : line.product.priceCash;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  line.product.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                                ),
                                Text(
                                  '${money(price)} c/u · Subtotal ${money(price * line.quantity)}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: const Icon(Icons.remove_circle_outline, size: 20),
                            onPressed: () {
                              if (line.quantity > 1) {
                                setState(() => line.qty.text = '${line.quantity - 1}');
                              } else {
                                line.dispose();
                                setState(() => _lines.removeAt(i));
                              }
                            },
                          ),
                          SizedBox(
                            width: 42,
                            child: TextFormField(
                              controller: line.qty,
                              keyboardType: TextInputType.number,
                              textAlign: TextAlign.center,
                              decoration: const InputDecoration(
                                isDense: true,
                                contentPadding: EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                              ),
                              onChanged: (_) => setState(() {}),
                            ),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: const Icon(Icons.add_circle_outline, size: 20),
                            onPressed: () {
                              if (line.quantity < line.product.available) {
                                setState(() => line.qty.text = '${line.quantity + 1}');
                              } else {
                                toast(context, 'Stock máximo: ${line.product.available}', error: true);
                              }
                            },
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            icon: const Icon(Icons.delete_outline, size: 19),
                            onPressed: () {
                              line.dispose();
                              setState(() => _lines.removeAt(i));
                            },
                          ),
                        ],
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 12),
                if (_type == 'contado' && _eligibleCashDiscount > 0)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: ActionChip(
                        avatar: Icon(Icons.percent_rounded, size: 16, color: AppColors.brand),
                        label: Text(
                          'Aplicar 20% contado (- ${money(_eligibleCashDiscount)})',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                        ),
                        onPressed: () {
                          setState(() {
                            _discount.text = _eligibleCashDiscount.toStringAsFixed(2);
                          });
                        },
                      ),
                    ),
                  )
                else if (_type == 'credito' && _lines.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Text(
                      'Venta a crédito: no aplica descuento del 20% de contado.',
                      style: TextStyle(fontSize: 11.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
                    ),
                  ),
                Row(
                  children: [
                    if (_type == 'contado' || Session.role == 'admin') ...[
                      Expanded(
                        child: TextFormField(
                          controller: _discount,
                          keyboardType:
                              const TextInputType.numberWithOptions(decimal: true),
                          decoration: fieldDecoration('Descuento', prefix: const Icon(Icons.local_offer_outlined, size: 18)),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                    ],
                    if ((_type == 'contado' || Session.role == 'admin') && (_type == 'credito' || _type == 'apartado'))
                      const SizedBox(width: 10),
                    if (_type == 'credito' || _type == 'apartado')
                      Expanded(
                        child: TextFormField(
                          controller: _downPayment,
                          keyboardType:
                              const TextInputType.numberWithOptions(decimal: true),
                          decoration: fieldDecoration(
                            _type == 'apartado' ? 'Anticipo' : 'Enganche',
                            prefix: const Icon(Icons.savings_outlined, size: 18),
                          ),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _method,
                  decoration: fieldDecoration('Método de pago', prefix: const Icon(Icons.account_balance_wallet_outlined, size: 18)),
                  items: const [
                    DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                    DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                    DropdownMenuItem(
                        value: 'transferencia', child: Text('Transferencia')),
                  ],
                  onChanged: (v) => setState(() => _method = v ?? 'efectivo'),
                ),
                if (_type == 'credito') ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          controller: _numPayments,
                          keyboardType: TextInputType.number,
                          decoration: fieldDecoration('N° de pagos'),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _frequency,
                          decoration: fieldDecoration('Frecuencia'),
                          items: const [
                            DropdownMenuItem(value: 'semanal', child: Text('Semanal')),
                            DropdownMenuItem(
                                value: 'quincenal', child: Text('Quincenal')),
                            DropdownMenuItem(
                                value: 'mensual', child: Text('Mensual')),
                          ],
                          onChanged: (v) =>
                              setState(() => _frequency = v ?? 'quincenal'),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 12),
                TextFormField(
                  controller: _notes,
                  decoration: fieldDecoration('Notas (opcional)'),
                  maxLines: 2,
                ),
                const SizedBox(height: 16),
                AppCard(
                  backgroundColor:
                      Theme.of(context).colorScheme.primaryContainer.withValues(alpha: .42),
                  child: Column(
                    children: [
                      if (_discountValue > 0) ...[
                        DetailRow(label: 'Subtotal', value: money(_subtotal)),
                        DetailRow(label: 'Descuento', value: '- ${money(_discountValue)}'),
                      ],
                      if (_type == 'credito' && _total > 0) ...[
                        DetailRow(label: 'Enganche hoy', value: money(_downValue)),
                        DetailRow(
                          label: 'Saldo (${int.tryParse(_numPayments.text) ?? 1} pagos ${_frequency}es)',
                          value: money((_total - _downValue).clamp(0, double.infinity)),
                        ),
                      ],
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('Total estimado',
                              style: TextStyle(fontWeight: FontWeight.w800)),
                          Text(
                            money(_total),
                            style: const TextStyle(
                                fontSize: 21, fontWeight: FontWeight.w900, color: AppColors.brand),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _saving ? null : _submit,
                  icon: _saving
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                              strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.save_outlined),
                  label: Text(_saving ? 'Guardando...' : 'Registrar venta'),
                  style: FilledButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 16)),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _saving ? null : _saveQuote,
                  icon: const Icon(Icons.request_quote_outlined),
                  label: const Text('Guardar como cotización'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CancelBullet extends StatelessWidget {
  final String text;

  const _CancelBullet(this.text);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(Icons.remove_circle_outline, size: 15, color: AppColors.error),
            const SizedBox(width: 8),
            Expanded(
              child: Text(text, style: const TextStyle(fontSize: 12.5, height: 1.35)),
            ),
          ],
        ),
      );
}

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';

class DeliveriesPage extends StatefulWidget {
  const DeliveriesPage({super.key});

  @override
  State<DeliveriesPage> createState() => _DeliveriesPageState();
}

class _DeliveriesPageState extends State<DeliveriesPage> {
  String? _date;
  String _status = 'abiertas';
  Future<List<Delivery>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = Api.getList('/deliveries', _date == null ? null : {'date': _date!})
          .then((rows) => rows.map(Delivery.fromJson).toList());
    });
  }

  List<Delivery> _filter(List<Delivery> rows) {
    switch (_status) {
      case 'abiertas':
        return rows
            .where((d) => d.status == 'programada' || d.status == 'en_ruta')
            .toList();
      case 'fallidas':
        return rows.where((d) => d.status == 'fallida').toList();
      case 'entregadas':
        return rows.where((d) => d.status == 'entregada').toList();
      default:
        return rows;
    }
  }

  Future<void> _pickDate() async {
    final initial = _date == null
        ? DateTime.now()
        : DateTime.tryParse(_date!) ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2035),
      helpText: 'Selecciona la fecha de entrega',
    );
    if (picked != null) {
      setState(() {
        _date =
            '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
      });
      _reload();
    }
  }

  Future<void> _changeStatus(Delivery d, String status,
      {String? receivedBy, bool? paid, double? paidAmount, String? paidMethod, String? notes}) async {
    final body = <String, dynamic>{'status': status};
    if (status == 'entregada') {
      body['received_by'] = receivedBy;
      if (paid == true) {
        body['paid'] = true;
        if (paidMethod != null) body['paid_method'] = paidMethod;
      }
      if (paid == true && paidAmount != null) body['paid_amount'] = paidAmount;
      if (notes != null && notes.trim().isNotEmpty) body['notes'] = notes.trim();
    }
    if (status == 'fallida') body['notes'] = notes;
    try {
      await Api.post('/deliveries/${d.id}/status', body);
      if (mounted) {
        toast(context, 'Entrega #${d.id} actualizada');
        _reload();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  Future<void> _startRoute(Delivery d) => _changeStatus(d, 'en_ruta');

  Future<void> _openMaps(String address) async {
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(address)}');
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && mounted) {
      toast(context, 'No se pudo abrir Maps', error: true);
    }
  }

  Future<void> _callPhone(String phone) async {
    final clean = phone.replaceAll(RegExp(r'[^0-9+]'), '');
    final uri = Uri.parse('tel:$clean');
    if (!await launchUrl(uri) && mounted) {
      toast(context, 'No se pudo iniciar la llamada', error: true);
    }
  }

  Future<void> _deliver(Delivery d) async {
    final received = TextEditingController();
    final amount = TextEditingController();
    final notesCtrl = TextEditingController();
    bool paid = false;
    String paidMethod = 'efectivo';
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setState) => AlertDialog(
            title: Text('Entregar #${d.id}'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: received,
                    decoration: fieldDecoration('Recibido por (nombre y firma)'),
                    autofocus: true,
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: notesCtrl,
                    decoration: fieldDecoration('Notas de entrega (opcional)'),
                  ),
                  const SizedBox(height: 8),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: paid,
                    title: const Text('Se recibió pago en domicilio'),
                    onChanged: (v) => setState(() => paid = v ?? false),
                  ),
                  if (paid) ...[
                    TextField(
                      controller: amount,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration:
                          fieldDecoration('Monto reportado', prefix: const Icon(Icons.attach_money)),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      initialValue: paidMethod,
                      decoration: fieldDecoration('Forma de pago'),
                      items: const [
                        DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                        DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                        DropdownMenuItem(value: 'transferencia', child: Text('Transferencia')),
                      ],
                      onChanged: (v) => setState(() => paidMethod = v ?? 'efectivo'),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Cancelar')),
              FilledButton(
                onPressed: () {
                  if (received.text.trim().isEmpty) {
                    toast(ctx, 'Indica quién recibió la entrega', error: true);
                    return;
                  }
                  Navigator.pop(ctx, true);
                },
                child: const Text('Confirmar entrega'),
              ),
            ],
          ),
        ),
      );
      if (ok != true || !mounted) return;
      final parsed = paid ? double.tryParse(amount.text.trim()) : null;
      if (paid && (parsed == null || parsed <= 0)) {
        toast(context, 'Ingresa un monto válido', error: true);
        return;
      }
      await _changeStatus(
        d,
        'entregada',
        receivedBy: received.text.trim(),
        paid: paid,
        paidAmount: parsed,
        paidMethod: paidMethod,
        notes: notesCtrl.text,
      );
    } finally {
      received.dispose();
      amount.dispose();
      notesCtrl.dispose();
    }
  }

  Future<void> _fail(Delivery d) async {
    final reason = await textPrompt(context,
        title: 'Entrega fallida', label: 'Motivo', hint: 'Ej. Cliente ausente');
    if (reason == null) return;
    await _changeStatus(d, 'fallida', notes: reason);
  }

  @override
  Widget build(BuildContext context) {
    final canManage = Session.can(['repartidor', 'bodega']);

    return RefreshIndicator(
      onRefresh: () async => _reload(),
      child: FutureBuilder<List<Delivery>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return SingleChildScrollView(
                child: ErrorState(error: snap.error!, onRetry: _reload),
              );
            }
            return const LoadingView(message: 'Cargando entregas...');
          }
          final rows = _filter(snap.data!);
          final pending = snap.data!
              .where((d) => d.status == 'programada' || d.status == 'en_ruta')
              .length;

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _pickDate,
                      icon: const Icon(Icons.calendar_today_outlined, size: 18),
                      label: Text(_date == null ? 'Todas las fechas' : formatDay(_date!)),
                    ),
                  ),
                  if (_date != null) ...[
                    const SizedBox(width: 8),
                    IconButton.filledTonal(
                      tooltip: 'Quitar fecha',
                      onPressed: () {
                        setState(() => _date = null);
                        _reload();
                      },
                      icon: const Icon(Icons.clear),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 14),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final f in [
                      ['abiertas', 'Pendientes'],
                      ['todas', 'Todas'],
                      ['entregadas', 'Entregadas'],
                      ['fallidas', 'Fallidas'],
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(f[1]),
                          selected: _status == f[0],
                          onSelected: (_) => setState(() => _status = f[0]),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              SectionHeader(
                title: 'Entregas',
                subtitle: '$pending pendientes · ${rows.length} mostradas',
              ),
              const SizedBox(height: 10),
              if (rows.isEmpty)
                EmptyState(
                  icon: Icons.local_shipping_outlined,
                  title: 'Sin entregas',
                  message: 'No hay entregas para este filtro.',
                )
              else
                ...rows.map(
                  (d) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'Entrega #${d.id}',
                                  style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w800),
                                ),
                              ),
                              StatusChip(
                                label: d.statusLabel,
                                color: d.statusColor,
                                icon: d.statusIcon,
                                compact: true,
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            d.customer.isEmpty ? 'Sin cliente' : d.customer,
                            style: const TextStyle(
                                fontSize: 14, fontWeight: FontWeight.w700),
                          ),
                          if (d.address.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.place_outlined,
                                    size: 15,
                                    color: Theme.of(context)
                                        .colorScheme
                                        .onSurfaceVariant),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    d.address,
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          if (d.address.isNotEmpty || d.phone.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              children: [
                                if (d.address.isNotEmpty)
                                  ActionChip(
                                    avatar: const Icon(Icons.map_outlined, size: 16),
                                    label: const Text('Abrir Maps', style: TextStyle(fontSize: 12)),
                                    onPressed: () => _openMaps(d.address),
                                  ),
                                if (d.phone.isNotEmpty)
                                  ActionChip(
                                    avatar: const Icon(Icons.phone_outlined, size: 16),
                                    label: Text(d.phone, style: const TextStyle(fontSize: 12)),
                                    onPressed: () => _callPhone(d.phone),
                                  ),
                              ],
                            ),
                          ],
                          if (d.detail.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 8),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .colorScheme
                                    .surfaceContainerHighest
                                    .withValues(alpha: .45),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                d.detail,
                                style: const TextStyle(
                                    fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 12,
                            runSpacing: 4,
                            children: [
                              _Meta(Icons.event_outlined, formatDay(d.scheduledDate)),
                              if (d.route.isNotEmpty)
                                _Meta(Icons.route_outlined, d.route),
                              if (d.driver.isNotEmpty)
                                _Meta(Icons.person_outline, d.driver),
                              if (d.stopOrder > 0)
                                _Meta(Icons.numbers, 'Parada ${d.stopOrder}'),
                            ],
                          ),
                          if (d.notes != null && d.notes!.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Text(
                              'Nota: ${d.notes}',
                              style: TextStyle(
                                  fontSize: 12,
                                  fontStyle: FontStyle.italic,
                                  color: Theme.of(context)
                                      .colorScheme
                                      .onSurfaceVariant),
                            ),
                          ],
                          if (canManage &&
                              (d.status == 'programada' || d.status == 'en_ruta')) ...[
                            const SizedBox(height: 12),
                            const Divider(height: 1),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                if (d.status == 'programada')
                                  OutlinedButton.icon(
                                    onPressed: () => _startRoute(d),
                                    icon: const Icon(Icons.play_arrow_outlined, size: 18),
                                    label: const Text('Iniciar ruta'),
                                  ),
                                FilledButton.icon(
                                  onPressed: () => _deliver(d),
                                  icon: const Icon(Icons.check, size: 18),
                                  label: const Text('Entregar'),
                                ),
                                TextButton.icon(
                                  onPressed: () => _fail(d),
                                  icon: const Icon(Icons.close, size: 18),
                                  label: const Text('Fallida'),
                                  style: TextButton.styleFrom(
                                      foregroundColor: AppColors.error),
                                ),
                              ],
                            ),
                          ],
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
}

class _Meta extends StatelessWidget {
  final IconData icon;
  final String text;

  const _Meta(this.icon, this.text);

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: Theme.of(context).colorScheme.onSurfaceVariant),
          const SizedBox(width: 4),
          Text(
            text,
            style: TextStyle(
                fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ],
      );
}

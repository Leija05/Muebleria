import 'package:flutter/material.dart';
import '../api.dart';
import '../design_system.dart';

class WarrantiesSheet extends StatefulWidget {
  const WarrantiesSheet({super.key});

  @override
  State<WarrantiesSheet> createState() => _WarrantiesSheetState();
}

class _WarrantiesSheetState extends State<WarrantiesSheet> {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    _future = Api.getList('/warranties');
  }

  Future<void> _refresh() async {
    setState(_reload);
    await _future.catchError((_) => <Map<String, dynamic>>[]);
  }

  Future<void> _createWarranty() async {
    final saleCtrl = TextEditingController();
    final issueCtrl = TextEditingController();
    List<Map<String, dynamic>> saleItems = [];
    int? selectedItemId;
    bool loadingSale = false;

    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: const Text('Levantar garantía'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: saleCtrl,
                          keyboardType: TextInputType.number,
                          decoration: fieldDecoration('Folio de venta #'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.tonal(
                        onPressed: loadingSale
                            ? null
                            : () async {
                                final sid = int.tryParse(saleCtrl.text.trim());
                                if (sid == null || sid <= 0) return;
                                setS(() => loadingSale = true);
                                try {
                                  final detail = await Api.get('/sales/$sid');
                                  final raw = (detail['items'] as List? ?? [])
                                      .whereType<Map>()
                                      .map((e) => Map<String, dynamic>.from(e))
                                      .toList();
                                  setS(() {
                                    saleItems = raw;
                                    selectedItemId = raw.isNotEmpty ? (raw.first['id'] as num?)?.toInt() : null;
                                  });
                                } catch (e) {
                                  if (ctx.mounted) toast(ctx, e, error: true);
                                } finally {
                                  setS(() => loadingSale = false);
                                }
                              },
                        child: Text(loadingSale ? '...' : 'Buscar'),
                      ),
                    ],
                  ),
                  if (saleItems.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    DropdownButtonFormField<int>(
                      isExpanded: true,
                      initialValue: selectedItemId,
                      decoration: fieldDecoration('Mueble de la venta *'),
                      items: saleItems
                          .map((it) => DropdownMenuItem<int>(
                                value: (it['id'] as num?)?.toInt() ?? 0,
                                child: Text('${it['qty']}x ${it['name'] ?? 'Mueble'}'),
                              ))
                          .toList(),
                      onChanged: (v) => setS(() => selectedItemId = v),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    controller: issueCtrl,
                    maxLines: 3,
                    decoration: fieldDecoration('Falla o defecto reportado *'),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(
                onPressed: selectedItemId == null ? null : () => Navigator.pop(ctx, true),
                child: const Text('Registrar'),
              ),
            ],
          ),
        ),
      );
      if (ok != true || selectedItemId == null) return;
      final issue = issueCtrl.text.trim();
      if (issue.isEmpty) return;
      await Api.post('/warranties', {'sale_item_id': selectedItemId, 'issue': issue});
      if (mounted) {
        toast(context, 'Garantía registrada');
        await _refresh();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      saleCtrl.dispose();
      issueCtrl.dispose();
    }
  }

  Future<void> _updateWarranty(Map<String, dynamic> w) async {
    String status = '${w['status'] ?? 'abierta'}';
    final resCtrl = TextEditingController(text: '${w['resolution'] ?? ''}');
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: Text('Garantía #${w['id']} · Folio #${w['folio'] ?? ''}'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: status,
                  decoration: fieldDecoration('Estado'),
                  items: const [
                    DropdownMenuItem(value: 'abierta', child: Text('Abierta')),
                    DropdownMenuItem(value: 'en_proveedor', child: Text('En proveedor')),
                    DropdownMenuItem(value: 'resuelta', child: Text('Resuelta')),
                    DropdownMenuItem(value: 'rechazada', child: Text('Rechazada')),
                  ],
                  onChanged: (v) => setS(() => status = v ?? 'abierta'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: resCtrl,
                  maxLines: 3,
                  decoration: fieldDecoration('Solución / dictamen *'),
                ),
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Actualizar')),
            ],
          ),
        ),
      );
      if (ok != true) return;
      await Api.put('/warranties/${w['id']}', {
        'status': status,
        'resolution': resCtrl.text.trim().isEmpty ? 'Actualizada desde móvil' : resCtrl.text.trim(),
      });
      if (mounted) {
        toast(context, 'Garantía actualizada');
        await _refresh();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      resCtrl.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final canCreate = Session.can(['vendedor', 'bodega']);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Garantías y postventa'),
        actions: [
          if (canCreate)
            IconButton(
              tooltip: 'Nueva garantía',
              onPressed: _createWarranty,
              icon: const Icon(Icons.add_circle_outline),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) return ErrorState(error: snap.error!, onRetry: _refresh);
              return const LoadingView(message: 'Cargando garantías...');
            }
            final rows = snap.data!;
            if (rows.isEmpty) {
              return ListView(
                children: const [
                  SizedBox(height: 40),
                  EmptyState(
                    icon: Icons.verified_user_outlined,
                    title: 'Sin garantías registradas',
                    message: 'Pulsa + para levantar una garantía desde cualquier folio de venta.',
                  ),
                ],
              );
            }
            return ListView.builder(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              itemCount: rows.length,
              itemBuilder: (_, i) {
                final w = rows[i];
                final st = '${w['status'] ?? 'abierta'}';
                final color = st == 'resuelta'
                    ? AppColors.success
                    : (st == 'rechazada' ? AppColors.error : AppColors.warning);
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AppCard(
                    onTap: () => _updateWarranty(w),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${w['product'] ?? 'Mueble'} · Venta #${w['folio'] ?? ''}',
                                style: const TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                            StatusChip(label: st.toUpperCase(), color: color),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text('${w['customer'] ?? ''}', style: const TextStyle(fontSize: 12)),
                        const SizedBox(height: 6),
                        Text('Falla: ${w['issue'] ?? ''}', style: const TextStyle(fontSize: 12)),
                        if ('${w['resolution'] ?? ''}'.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            'Resolución: ${w['resolution']}',
                            style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
                          ),
                        ],
                      ],
                    ),
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}

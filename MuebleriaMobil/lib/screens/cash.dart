import 'package:flutter/material.dart';
import '../api.dart';
import '../design_system.dart';

class CashSheet extends StatefulWidget {
  const CashSheet({super.key});

  @override
  State<CashSheet> createState() => _CashSheetState();
}

class _CashSheetState extends State<CashSheet> {
  late Future<Map<String, dynamic>> _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    _future = Api.getMap('/cash');
  }

  Future<void> _refresh() async {
    setState(_reload);
    await _future.catchError((_) => <String, dynamic>{});
  }

  Future<void> _setOpeningFloat() async {
    final ctrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Fondo inicial de caja'),
          content: TextField(
            controller: ctrl,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: fieldDecoration('Monto inicial (\$ MXN)'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
          ],
        ),
      );
      if (ok != true) return;
      final amt = double.tryParse(ctrl.text.trim());
      if (amt == null || amt < 0) return;
      await Api.post('/cash/opening', {'amount': amt});
      if (mounted) {
        toast(context, 'Fondo inicial actualizado');
        await _refresh();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      ctrl.dispose();
    }
  }

  Future<void> _addExpense() async {
    final conceptCtrl = TextEditingController();
    final amtCtrl = TextEditingController();
    String method = 'efectivo';
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setS) => AlertDialog(
            title: const Text('Registrar gasto'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: conceptCtrl, decoration: fieldDecoration('Concepto (ej. Gasolina, flete) *')),
                const SizedBox(height: 10),
                TextField(
                  controller: amtCtrl,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: fieldDecoration('Monto (\$ MXN) *'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration: fieldDecoration('Método'),
                  items: const [
                    DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                    DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                    DropdownMenuItem(value: 'transferencia', child: Text('Transferencia')),
                  ],
                  onChanged: (v) => setS(() => method = v ?? 'efectivo'),
                ),
              ],
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Registrar')),
            ],
          ),
        ),
      );
      if (ok != true) return;
      final amt = double.tryParse(amtCtrl.text.trim());
      if (conceptCtrl.text.trim().isEmpty || amt == null || amt <= 0) return;
      await Api.post('/expenses', {'concept': conceptCtrl.text.trim(), 'amount': amt, 'method': method});
      if (mounted) {
        toast(context, 'Gasto registrado');
        await _refresh();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      conceptCtrl.dispose();
      amtCtrl.dispose();
    }
  }

  Future<void> _closeCash(double expected) async {
    final c1 = TextEditingController(text: expected.toStringAsFixed(2));
    final c2 = TextEditingController(text: expected.toStringAsFixed(2));
    final notesCtrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Corte de caja del día'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Efectivo esperado: ${money(expected)}', style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 10),
              TextField(
                controller: c1,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: fieldDecoration('Conteo físico 1 *'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: c2,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: fieldDecoration('Confirmar conteo *'),
              ),
              const SizedBox(height: 8),
              TextField(controller: notesCtrl, decoration: fieldDecoration('Notas del corte')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Cerrar caja')),
          ],
        ),
      );
      if (ok != true) return;
      final v1 = double.tryParse(c1.text.trim());
      final v2 = double.tryParse(c2.text.trim());
      if (v1 == null || v2 == null) return;
      await Api.post('/cash/close', {
        'counted': v1,
        'confirm_counted': v2,
        'expected_confirm': expected,
        'difference_ack': (v1 - expected).abs() > 0.01,
        'notes': notesCtrl.text.trim(),
      });
      if (mounted) {
        toast(context, 'Corte de caja cerrado correctamente');
        await _refresh();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      c1.dispose();
      c2.dispose();
      notesCtrl.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAdmin = Session.role == 'admin';
    return Scaffold(
      appBar: AppBar(title: const Text('Caja del día')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) return ErrorState(error: snap.error!, onRetry: _refresh);
              return const LoadingView(message: 'Consultando caja...');
            }
            final d = snap.data!;
            final expected = ((d['expected'] as num?) ?? 0).toDouble();
            final opening = ((d['opening_float'] as num?) ?? 0).toDouble();
            final closing = d['closing'] as Map<String, dynamic>?;
            final income = (d['income'] as List? ?? []).whereType<Map>().toList();
            final expenses = (d['expenses'] as List? ?? []).whereType<Map>().toList();

            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                AppCard(
                  backgroundColor: closing != null
                      ? AppColors.success.withValues(alpha: .10)
                      : AppColors.brand.withValues(alpha: .08),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Efectivo esperado en caja', style: Theme.of(context).textTheme.bodySmall),
                      const SizedBox(height: 4),
                      Text(money(expected), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      Text(
                        'Fondo inicial: ${money(opening)} · Ingresos: ${income.length} · Gastos: ${expenses.length}',
                        style: const TextStyle(fontSize: 12),
                      ),
                      if (closing != null) ...[
                        const SizedBox(height: 8),
                        StatusChip(
                          label: 'CERRADA · Contado ${money(((closing['counted'] as num?) ?? 0).toDouble())}',
                          color: AppColors.success,
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (closing == null)
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _addExpense,
                        icon: const Icon(Icons.remove_circle_outline, size: 18),
                        label: const Text('Registrar gasto'),
                      ),
                      if (isAdmin)
                        OutlinedButton.icon(
                          onPressed: _setOpeningFloat,
                          icon: const Icon(Icons.savings_outlined, size: 18),
                          label: const Text('Fondo inicial'),
                        ),
                      if (isAdmin)
                        FilledButton.icon(
                          onPressed: () => _closeCash(expected),
                          icon: const Icon(Icons.lock_outline, size: 18),
                          label: const Text('Hacer corte'),
                        ),
                    ],
                  ),
                const SizedBox(height: 16),
                SectionHeader(title: 'Movimientos del día (${d['day'] ?? ''})'),
                ...income.map((row) => ListTile(
                      dense: true,
                      leading: const Icon(Icons.arrow_downward, color: AppColors.success, size: 18),
                      title: Text('${row['concept'] ?? 'Ingreso'} · ${row['customer'] ?? ''}'),
                      subtitle: Text('${row['method'] ?? ''}'),
                      trailing: Text(
                        '+${money(((row['amount'] as num?) ?? 0).toDouble())}',
                        style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.success),
                      ),
                    )),
                ...expenses.map((row) => ListTile(
                      dense: true,
                      leading: const Icon(Icons.arrow_upward, color: AppColors.error, size: 18),
                      title: Text('${row['concept'] ?? 'Gasto'}'),
                      subtitle: Text('${row['method'] ?? ''}'),
                      trailing: Text(
                        '-${money(((row['amount'] as num?) ?? 0).toDouble())}',
                        style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.error),
                      ),
                    )),
              ],
            );
          },
        ),
      ),
    );
  }
}

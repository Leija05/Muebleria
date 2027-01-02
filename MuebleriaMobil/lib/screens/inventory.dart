import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../widgets/nova_dialog.dart';

class InventoryPage extends StatefulWidget {
  const InventoryPage({super.key});

  @override
  State<InventoryPage> createState() => _InventoryPageState();
}

class _InventoryPageState extends State<InventoryPage>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  final _search = TextEditingController();
  String _filter = 'todos';
  Future<List<Product>>? _productsFuture;
  Future<List<Movement>>? _movementsFuture;
  Future<List<Purchase>>? _purchasesFuture;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(
      length: Session.can(['bodega']) ? 3 : 1,
      vsync: this,
    );
    _reload();
  }

  @override
  void dispose() {
    _tabs.dispose();
    _search.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    final q = _search.text.trim();
    final qrMatch = RegExp(r'(?:NF-SKU-|NF-CAT-|/catalogo/)(\d+)', caseSensitive: false).firstMatch(q);
    final prodFuture = Api.getList('/products', (q.isEmpty || qrMatch != null) ? null : {'q': q})
        .then((rows) {
          final parsed = rows.map(Product.fromJson).toList();
          if (qrMatch != null) {
            final targetId = int.tryParse(qrMatch.group(1) ?? '');
            return parsed.where((p) => p.id == targetId).toList();
          }
          return parsed;
        });
    final movFuture = Session.can(['bodega'])
        ? Api.getList('/movements').then((rows) => rows.map(Movement.fromJson).toList())
        : null;
    final purFuture = Session.can(['bodega'])
        ? Api.getList('/purchases').then((rows) => rows.map(Purchase.fromJson).toList())
        : null;
    setState(() {
      _productsFuture = prodFuture;
      if (movFuture != null) _movementsFuture = movFuture;
      if (purFuture != null) _purchasesFuture = purFuture;
    });
    await Future.wait([
      prodFuture.catchError((_) => <Product>[]),
      if (movFuture != null) movFuture.catchError((_) => <Movement>[]),
      if (purFuture != null) purFuture.catchError((_) => <Purchase>[]),
    ]);
  }

  List<Product> _filterProducts(List<Product> rows) {
    switch (_filter) {
      case 'bajo_stock':
        return rows
            .where((p) => p.available > 0 && p.available <= p.minStock)
            .toList();
      case 'agotado':
        return rows.where((p) => p.available <= 0).toList();
      default:
        return rows;
    }
  }

  Future<void> _openProduct(Product p) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => ProductDetailSheet(product: p, onChanged: _reload),
    );
    if (mounted) _reload();
  }

  Future<void> _newPurchase() async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _NewPurchaseSheet(),
    );
    if (saved == true && mounted) {
      toast(context, 'Pedido a proveedor registrado');
      Session.emitTourAction('purchase_created');
      _reload();
    }
  }

  Future<void> _newSupplier() async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _NewSupplierSheet(),
    );
    if (saved == true && mounted) {
      toast(context, 'Proveedor registrado correctamente');
      Session.emitTourAction('supplier_created');
      _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isBodega = Session.can(['bodega']);
    return Column(
      children: [
        if (isBodega)
          TabBar(
            controller: _tabs,
            labelStyle: const TextStyle(fontWeight: FontWeight.w700),
            tabs: const [
              Tab(text: 'Productos'),
              Tab(text: 'Movimientos'),
              Tab(text: 'Compras'),
            ],
          ),
        Expanded(
          child: isBodega
              ? TabBarView(
                  controller: _tabs,
                  children: [
                    _productsTab(),
                    _movementsTab(),
                    _purchasesTab(),
                  ],
                )
              : _productsTab(),
        ),
      ],
    );
  }

  Widget _productsTab() => RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<List<Product>>(
          future: _productsFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                  child: ErrorState(error: snap.error!, onRetry: _reload),
                );
              }
              return const LoadingView(message: 'Cargando inventario...');
            }
            final all = snap.data!;
            final rows = _filterProducts(all);
            final low = all
                .where((p) => p.available > 0 && p.available <= p.minStock)
                .length;
            final out = all.where((p) => p.available <= 0).length;

            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                TextField(
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _reload(),
                  decoration: fieldDecoration(
                    'Buscar por nombre o SKU',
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
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: StatTile(
                        label: 'Productos',
                        value: '${all.length}',
                        icon: Icons.inventory_2_outlined,
                        color: AppColors.brand,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: StatTile(
                        label: 'Stock bajo',
                        value: '$low',
                        icon: Icons.warning_amber_outlined,
                        color: AppColors.warning,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: StatTile(
                        label: 'Agotados',
                        value: '$out',
                        icon: Icons.block_outlined,
                        color: AppColors.error,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final f in [
                        ['todos', 'Todos'],
                        ['bajo_stock', 'Stock bajo'],
                        ['agotado', 'Agotados'],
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
                SectionHeader(title: 'Catálogo', subtitle: '${rows.length} productos'),
                const SizedBox(height: 10),
                if (rows.isEmpty)
                  const EmptyState(
                    icon: Icons.inventory_2_outlined,
                    title: 'Sin productos',
                    message: 'No hay productos que coincidan con la búsqueda.',
                  )
                else
                  ...rows.map(
                    (p) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        onTap: () => _openProduct(p),
                        padding: const EdgeInsets.all(12),
                        child: Row(
                          children: [
                            Container(
                              width: 52,
                              height: 52,
                              decoration: BoxDecoration(
                                color: _swatchColor(
                                  p.colorHex,
                                  Theme.of(context).colorScheme.primaryContainer,
                                ),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(
                                Icons.chair_outlined,
                                size: 26,
                                color: Theme.of(context).colorScheme.onPrimaryContainer,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    p.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontSize: 14, fontWeight: FontWeight.w700),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${p.sku}${p.category.isNotEmpty ? ' · ${p.category}' : ''}',
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant),
                                  ),
                                  const SizedBox(height: 6),
                                  Row(
                                    children: [
                                      StatusChip(
                                        label: '${p.stockLabel} (${p.available})',
                                        color: p.stockColor,
                                        compact: true,
                                      ),
                                      const SizedBox(width: 6),
                                      if (p.reserved > 0)
                                        Text('Reserv: ${p.reserved}',
                                            style: TextStyle(
                                                fontSize: 11,
                                                color: Theme.of(context)
                                                    .colorScheme
                                                    .onSurfaceVariant)),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Text(
                                  money(p.priceCash),
                                  style: const TextStyle(
                                      fontSize: 14, fontWeight: FontWeight.w800),
                                ),
                                Text(
                                  'Cr ${money(p.priceCredit)}',
                                  style: TextStyle(
                                      fontSize: 11,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant),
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

  Widget _movementsTab() => RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<List<Movement>>(
          future: _movementsFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                  child: ErrorState(error: snap.error!, onRetry: _reload));
              }
              return const LoadingView(message: 'Cargando movimientos...');
            }
            final rows = snap.data!;
            if (rows.isEmpty) {
              return const EmptyState(
                  icon: Icons.swap_horiz_outlined,
                  title: 'Sin movimientos',
                  message: 'Aún no se han registrado ajustes de stock.');
            }
            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                const SectionHeader(title: 'Movimientos de stock'),
                const SizedBox(height: 10),
                ...rows.map((m) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        child: Row(
                          children: [
                            CircleAvatar(
                              backgroundColor: (m.qty >= 0
                                      ? AppColors.success
                                      : AppColors.error)
                                  .withValues(alpha: .14),
                              child: Icon(
                                m.qty >= 0
                                    ? Icons.arrow_upward
                                    : Icons.arrow_downward,
                                color: m.qty >= 0 ? AppColors.success : AppColors.error,
                                size: 18,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(m.product.isEmpty ? 'Producto #${m.productId}' : m.product,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w700, fontSize: 13)),
                                  Text(
                                    '${m.reason} · ${m.userName}',
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant),
                                  ),
                                  Text(
                                    formatDateTime(m.createdAt),
                                    style: TextStyle(
                                        fontSize: 11,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant),
                                  ),
                                ],
                              ),
                            ),
                            Text(
                              '${m.qty >= 0 ? '+' : ''}${m.qty}',
                              style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: m.qty >= 0
                                      ? AppColors.success
                                      : AppColors.error),
                            ),
                          ],
                        ),
                      ),
                    )),
              ],
            );
          },
        ),
      );

  Widget _purchasesTab() => Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 2),
            child: Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: _newPurchase,
                    icon: const Icon(Icons.add_shopping_cart_outlined, size: 18),
                    label: const Text('Nueva compra'),
                  ),
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _newSupplier,
                    icon: const Icon(Icons.person_add_alt_1_outlined, size: 18),
                    label: const Text('Nuevo proveedor'),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 4, 18, 2),
            child: Text(
              'Los pedidos quedan en CPP; al recibirlos, sus piezas se suman al inventario.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _reload,
              child: FutureBuilder<List<Purchase>>(
          future: _purchasesFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done || !snap.hasData) {
              if (snap.hasError) {
                return SingleChildScrollView(
                  child: ErrorState(error: snap.error!, onRetry: _reload));
              }
              return const LoadingView(message: 'Cargando compras...');
            }
            final rows = snap.data!;
            if (rows.isEmpty) {
              return const EmptyState(
                  icon: Icons.shopping_cart_outlined,
                  title: 'Sin órdenes de compra',
                  message: 'No hay compras registradas.');
            }
            return ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                const SectionHeader(title: 'Órdenes de compra'),
                const SizedBox(height: 10),
                ...rows.map((c) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text('Compra #${c.id}',
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w800, fontSize: 15)),
                                ),
                                StatusChip(
                                  label: switch (c.status) {
                                    'recibida' => 'Recibida',
                                    'pedida' => 'Pedida',
                                    'parcial' => 'Parcial',
                                    'cancelada' => 'Cancelada',
                                    _ => c.status,
                                  },
                                  color: c.status == 'recibida'
                                      ? AppColors.success
                                      : c.status == 'cancelada'
                                          ? AppColors.error
                                          : AppColors.warning,
                                  compact: true,
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text('Proveedor: ${c.supplier.isEmpty ? '—' : c.supplier}',
                                style: const TextStyle(fontSize: 13)),
                            if (c.detail.isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text(c.detail,
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Theme.of(context)
                                          .colorScheme
                                          .onSurfaceVariant)),
                            ],
                            const SizedBox(height: 8),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('Total ${money(c.total)}',
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w700)),
                                Text('Pagado ${money(c.paid)}',
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant)),
                              ],
                            ),
                            if (c.status == 'pedida' || c.status == 'parcial' || (Session.role == 'admin' && c.paid < c.total)) ...[
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                alignment: WrapAlignment.end,
                                children: [
                                  if (Session.role == 'admin' && c.paid < c.total)
                                    OutlinedButton.icon(
                                      onPressed: () async {
                                        final owed = (c.total - c.paid).clamp(0.0, c.total);
                                        final amtCtrl = TextEditingController(text: owed.toStringAsFixed(2));
                                        String method = 'transferencia';
                                        try {
                                          final ok = await showDialog<bool>(
                                            context: context,
                                            builder: (ctx) => StatefulBuilder(
                                              builder: (ctx, setS) => AlertDialog(
                                                title: Text('Abonar CPP · Compra #${c.id}'),
                                                content: Column(
                                                  mainAxisSize: MainAxisSize.min,
                                                  children: [
                                                    TextField(
                                                      controller: amtCtrl,
                                                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                                      decoration: fieldDecoration('Monto a pagar'),
                                                    ),
                                                    const SizedBox(height: 10),
                                                    DropdownButtonFormField<String>(
                                                      initialValue: method,
                                                      decoration: fieldDecoration('Método'),
                                                      items: const [
                                                        DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                                                        DropdownMenuItem(value: 'transferencia', child: Text('Transferencia')),
                                                        DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                                                      ],
                                                      onChanged: (v) => setS(() => method = v ?? 'transferencia'),
                                                    ),
                                                  ],
                                                ),
                                                actions: [
                                                  TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
                                                  FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Pagar')),
                                                ],
                                              ),
                                            ),
                                          );
                                          if (ok != true) return;
                                          final val = double.tryParse(amtCtrl.text.trim());
                                          if (val == null || val <= 0) return;
                                          await Api.post('/purchases/${c.id}/pay', {'amount': val, 'method': method});
                                          if (mounted && context.mounted) {
                                            toast(context, 'Pago a proveedor registrado');
                                            _reload();
                                          }
                                        } catch (e) {
                                          if (mounted && context.mounted) toast(context, e, error: true);
                                        } finally {
                                          amtCtrl.dispose();
                                        }
                                      },
                                      icon: const Icon(Icons.payments_outlined, size: 18),
                                      label: const Text('Abonar CPP'),
                                    ),
                                  if (c.status == 'pedida' || c.status == 'parcial')
                                    FilledButton.tonalIcon(
                                      onPressed: () async {
                                        final qtyMap = <int, int>{};
                                        for (final it in c.items) {
                                          final pid = (it['product_id'] as num?)?.toInt() ?? 0;
                                          final ordered = (it['qty'] as num?)?.toInt() ?? 0;
                                          final already = (it['received_qty'] as num?)?.toInt() ?? 0;
                                          final pending = (ordered - already).clamp(0, ordered);
                                          if (pid > 0 && pending > 0) qtyMap[pid] = pending;
                                        }
                                        final ok = await showDialog<bool>(
                                          context: context,
                                          builder: (ctx) => StatefulBuilder(
                                            builder: (ctx, setS) => AlertDialog(
                                              title: Text('Recibir compra #${c.id}'),
                                              content: qtyMap.isEmpty
                                                  ? const Text('El stock de los productos pendientes aumentará.')
                                                  : SingleChildScrollView(
                                                      child: Column(
                                                        mainAxisSize: MainAxisSize.min,
                                                        children: c.items.map((it) {
                                                          final pid = (it['product_id'] as num?)?.toInt() ?? 0;
                                                          final ordered = (it['qty'] as num?)?.toInt() ?? 0;
                                                          final already = (it['received_qty'] as num?)?.toInt() ?? 0;
                                                          final pending = (ordered - already).clamp(0, ordered);
                                                          if (pending <= 0) return const SizedBox.shrink();
                                                          final cur = qtyMap[pid] ?? 0;
                                                          return ListTile(
                                                            dense: true,
                                                            contentPadding: EdgeInsets.zero,
                                                            title: Text('${it['name'] ?? 'Mueble'}'),
                                                            subtitle: Text('Pendiente: $pending de $ordered'),
                                                            trailing: Row(
                                                              mainAxisSize: MainAxisSize.min,
                                                              children: [
                                                                IconButton(
                                                                  icon: const Icon(Icons.remove_circle_outline, size: 18),
                                                                  onPressed: cur > 0 ? () => setS(() => qtyMap[pid] = cur - 1) : null,
                                                                ),
                                                                Text('$cur', style: const TextStyle(fontWeight: FontWeight.bold)),
                                                                IconButton(
                                                                  icon: const Icon(Icons.add_circle_outline, size: 18),
                                                                  onPressed: cur < pending ? () => setS(() => qtyMap[pid] = cur + 1) : null,
                                                                ),
                                                              ],
                                                            ),
                                                          );
                                                        }).toList(),
                                                      ),
                                                    ),
                                              actions: [
                                                TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
                                                FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Recibir')),
                                              ],
                                            ),
                                          ),
                                        );
                                        if (ok != true || !mounted || !context.mounted) return;
                                        try {
                                          final itemsPayload = qtyMap.entries
                                              .where((e) => e.value > 0)
                                              .map((e) => {'product_id': e.key, 'qty': e.value})
                                              .toList();
                                          await Api.post(
                                            '/purchases/${c.id}/receive',
                                            itemsPayload.isEmpty ? null : {'items': itemsPayload},
                                          );
                                          if (mounted && context.mounted) {
                                            toast(context, 'Recepción registrada');
                                            _reload();
                                          }
                                        } catch (e) {
                                          if (mounted && context.mounted) {
                                            toast(context, e, error: true);
                                          }
                                        }
                                      },
                                      icon: const Icon(Icons.inventory_outlined, size: 18),
                                      label: const Text('Recibir'),
                                    ),
                                  if (c.paymentHistory.isNotEmpty || c.notes.isNotEmpty)
                                    IconButton(
                                      tooltip: 'Historial CPP / Notas',
                                      onPressed: () => showDialog<void>(
                                        context: context,
                                        builder: (ctx) => AlertDialog(
                                          title: Text('Compra #${c.id} · Historial'),
                                          content: SingleChildScrollView(
                                            child: Column(
                                              mainAxisSize: MainAxisSize.min,
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                if (c.notes.isNotEmpty) ...[
                                                  Text('Notas: ${c.notes}', style: const TextStyle(fontSize: 12)),
                                                  const SizedBox(height: 8),
                                                ],
                                                if (c.paymentHistory.isEmpty)
                                                  const Text('Sin abonos registrados.', style: TextStyle(fontSize: 12))
                                                else
                                                  ...c.paymentHistory.map((ph) => Padding(
                                                        padding: const EdgeInsets.only(bottom: 6),
                                                        child: Row(
                                                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                          children: [
                                                            Text('${ph['method'] ?? ''} · ${ph['day'] ?? ''}', style: const TextStyle(fontSize: 12)),
                                                            Text(money(((ph['amount'] as num?) ?? 0).toDouble()), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                                                          ],
                                                        ),
                                                      )),
                                              ],
                                            ),
                                          ),
                                          actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cerrar'))],
                                        ),
                                      ),
                                      icon: const Icon(Icons.history, size: 18),
                                    ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                    )),
              ],
            );
          },
              ),
            ),
          ),
        ],
      );
}

class _PurchaseFormCatalog {
  final List<Product> products;
  final List<Map<String, dynamic>> suppliers;

  const _PurchaseFormCatalog(this.products, this.suppliers);
}

class _PurchaseDraftItem {
  final Product product;
  final int quantity;
  final double cost;

  const _PurchaseDraftItem(this.product, this.quantity, this.cost);
}

class _NewPurchaseSheet extends StatefulWidget {
  const _NewPurchaseSheet();

  @override
  State<_NewPurchaseSheet> createState() => _NewPurchaseSheetState();
}

class _NewPurchaseSheetState extends State<_NewPurchaseSheet> {
  late Future<_PurchaseFormCatalog> _catalogFuture;
  final _quantity = TextEditingController(text: '1');
  final _cost = TextEditingController();
  final List<_PurchaseDraftItem> _items = [];
  int? _supplierId;
  int? _productId;
  bool _saving = false;

  Product? _findProduct(List<Product> products, int? id) {
    for (final product in products) {
      if (product.id == id) return product;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _catalogFuture = _loadCatalog();
  }

  Future<_PurchaseFormCatalog> _loadCatalog() async {
    final results = await Future.wait<List<Map<String, dynamic>>>([
      Api.getList('/products'),
      Api.getList('/suppliers'),
    ]);
    final products = results[0].map(Product.fromJson).toList();
    final suppliers = results[1];
    if (Session.tutorialSessionId != null) {
      if (_supplierId == null && suppliers.isNotEmpty) {
        final match = suppliers.firstWhere(
          (s) => Session.tutorialSupplierId != null && (s['id'] as num?)?.toInt() == Session.tutorialSupplierId,
          orElse: () => suppliers.first,
        );
        _supplierId = (match['id'] as num?)?.toInt();
      }
      if (_items.isEmpty && products.isNotEmpty) {
        final preferred = products.firstWhere(
          (p) => Session.tutorialProductId != null && p.id == Session.tutorialProductId,
          orElse: () => products.first,
        );
        _productId = preferred.id;
        final unitCost = (preferred.cost ?? 0) > 0 ? preferred.cost! : preferred.priceCash;
        _items.add(_PurchaseDraftItem(preferred, 1, unitCost));
      }
    }
    return _PurchaseFormCatalog(products, suppliers);
  }

  @override
  void dispose() {
    _quantity.dispose();
    _cost.dispose();
    super.dispose();
  }

  void _addItem(_PurchaseFormCatalog catalog) {
    final product = _findProduct(catalog.products, _productId);
    final quantity = int.tryParse(_quantity.text.trim()) ?? 0;
    final cost = double.tryParse(_cost.text.trim()) ?? -1;
    if (product == null || quantity < 1 || cost < 0) {
      toast(context, 'Elige un producto e indica cantidad y costo válidos', error: true);
      return;
    }
    setState(() {
      _items.add(_PurchaseDraftItem(product, quantity, cost));
      _productId = null;
      _quantity.text = '1';
      _cost.clear();
    });
  }

  Future<void> _save() async {
    if (_supplierId == null || _items.isEmpty) {
      toast(context, 'Selecciona un proveedor y agrega productos al pedido', error: true);
      return;
    }
    setState(() => _saving = true);
    try {
      await Api.post('/purchases', {
        'supplier_id': _supplierId,
        if (Session.tutorialSessionId != null) 'tutorial_session_id': Session.tutorialSessionId,
        'items': _items
            .map((item) => {
                  'product_id': item.product.id,
                  'qty': item.quantity,
                  'cost': item.cost,
                })
            .toList(),
      });
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            14,
            20,
            MediaQuery.viewInsetsOf(context).bottom + 18,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .88),
            child: FutureBuilder<_PurchaseFormCatalog>(
              future: _catalogFuture,
              builder: (context, snapshot) {
                if (snapshot.connectionState != ConnectionState.done) {
                  return const SizedBox(height: 240, child: LoadingView(message: 'Cargando proveedores y productos...'));
                }
                if (snapshot.hasError || !snapshot.hasData) {
                  return SizedBox(
                    height: 240,
                    child: ErrorState(
                      error: snapshot.error ?? 'No se pudo cargar el catálogo',
                      onRetry: () => setState(() => _catalogFuture = _loadCatalog()),
                    ),
                  );
                }
                final catalog = snapshot.data!;
                final selectedProduct = _findProduct(catalog.products, _productId);
                final totalOrder = _items.fold<double>(0, (sum, item) => sum + item.quantity * item.cost);
                final totalUnits = _items.fold<int>(0, (sum, item) => sum + item.quantity);
                final draftQty = int.tryParse(_quantity.text.trim()) ?? 0;
                final draftCost = double.tryParse(_cost.text.trim()) ?? 0;

                return ListView(
                  shrinkWrap: true,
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
                          child: const Icon(Icons.shopping_cart_checkout_rounded, color: AppColors.brand),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Nueva compra',
                                style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                              ),
                              Text(
                                'Registra pedido a proveedor y genera orden en CPP.',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          tooltip: 'Cerrar',
                          onPressed: () => Navigator.of(context).pop(false),
                          icon: const Icon(Icons.close),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    if (catalog.suppliers.isEmpty)
                      AppCard(
                        backgroundColor: AppColors.warning.withValues(alpha: .10),
                        child: const Row(
                          children: [
                            Icon(Icons.info_outline, color: AppColors.warning),
                            SizedBox(width: 10),
                            Expanded(
                              child: Text('Primero registra un proveedor desde el botón Proveedor de la pestaña Compras.'),
                            ),
                          ],
                        ),
                      )
                    else
                      DropdownButtonFormField<int>(
                        isExpanded: true,
                        initialValue: _supplierId,
                        decoration: fieldDecoration(
                          'Proveedor *',
                          prefix: const Icon(Icons.storefront_outlined),
                        ),
                        items: catalog.suppliers.map((supplier) {
                          final id = (supplier['id'] as num?)?.toInt() ?? 0;
                          final days = (supplier['credit_days'] as num?)?.toInt() ?? 0;
                          return DropdownMenuItem<int>(
                            value: id,
                            child: Text(
                              days > 0 ? '${supplier['name'] ?? 'Proveedor'} · ${days}d CPP' : '${supplier['name'] ?? 'Proveedor'}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          );
                        }).toList(),
                        onChanged: (value) => setState(() => _supplierId = value),
                      ),
                    const SizedBox(height: 14),
                    if (catalog.products.isEmpty)
                      const Text('No hay productos para agregar a la compra.')
                    else
                      AppCard(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text(
                              'Agregar mueble al pedido',
                              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                            ),
                            const SizedBox(height: 10),
                            DropdownButtonFormField<int>(
                              isExpanded: true,
                              initialValue: _productId,
                              decoration: fieldDecoration(
                                'Producto *',
                                prefix: const Icon(Icons.chair_outlined),
                              ),
                              items: catalog.products
                                  .map(
                                    (product) => DropdownMenuItem<int>(
                                      value: product.id,
                                      child: Text(
                                        '${product.sku} · ${product.name}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (value) {
                                setState(() {
                                  _productId = value;
                                  final product = _findProduct(catalog.products, value);
                                  _cost.text = product?.cost?.toStringAsFixed(2) ?? '';
                                });
                              },
                            ),
                            if (selectedProduct != null) ...[
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 8,
                                runSpacing: 6,
                                children: [
                                  StatusChip(
                                    label: 'Stock disp: ${selectedProduct.available}',
                                    color: selectedProduct.stockColor,
                                    icon: Icons.inventory_2_outlined,
                                  ),
                                  if (draftQty > 0 && draftCost > 0)
                                    StatusChip(
                                      label: 'Subtotal: ${money(draftQty * draftCost)}',
                                      color: AppColors.brand,
                                      icon: Icons.calculate_outlined,
                                    ),
                                ],
                              ),
                            ],
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _quantity,
                                    keyboardType: TextInputType.number,
                                    decoration: fieldDecoration('Cantidad'),
                                    onChanged: (_) => setState(() {}),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: TextField(
                                    controller: _cost,
                                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                    decoration: fieldDecoration('Costo unitario', prefix: const Icon(Icons.attach_money, size: 18)),
                                    onChanged: (_) => setState(() {}),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            FilledButton.tonalIcon(
                              onPressed: () => _addItem(catalog),
                              icon: const Icon(Icons.add_circle_outline),
                              label: const Text('Agregar al pedido'),
                            ),
                          ],
                        ),
                      ),
                    if (_items.isNotEmpty) ...[
                      const SizedBox(height: 14),
                      SectionHeader(
                        title: 'Productos del pedido',
                        subtitle: '${_items.length} línea(s) · $totalUnits pza(s)',
                      ),
                      const SizedBox(height: 8),
                      for (var i = 0; i < _items.length; i++)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: AppCard(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            child: Row(
                              children: [
                                Container(
                                  width: 34,
                                  height: 34,
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: AppColors.brand.withValues(alpha: .12),
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    '${_items[i].quantity}×',
                                    style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.brand),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _items[i].product.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                                      ),
                                      Text(
                                        '${_items[i].product.sku} · ${money(_items[i].cost)} c/u',
                                        style: Theme.of(context).textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  money(_items[i].quantity * _items[i].cost),
                                  style: const TextStyle(fontWeight: FontWeight.w800),
                                ),
                                IconButton(
                                  tooltip: 'Quitar producto',
                                  onPressed: () => setState(() => _items.removeAt(i)),
                                  icon: const Icon(Icons.delete_outline, size: 20),
                                ),
                              ],
                            ),
                          ),
                        ),
                      const SizedBox(height: 6),
                      AppCard(
                        backgroundColor: Theme.of(context).colorScheme.primaryContainer.withValues(alpha: .42),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Total del pedido', style: TextStyle(fontWeight: FontWeight.w700)),
                            Text(
                              money(totalOrder),
                              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.brand),
                            ),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    FilledButton.icon(
                      onPressed: _saving ? null : _save,
                      icon: _saving ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.save_outlined),
                      label: Text(_saving ? 'Guardando pedido...' : 'Guardar pedido'),
                      style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 15)),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      );
}

class ProductDetailSheet extends StatefulWidget {
  final Product product;
  final VoidCallback onChanged;

  const ProductDetailSheet({
    super.key,
    required this.product,
    required this.onChanged,
  });

  @override
  State<ProductDetailSheet> createState() => _ProductDetailSheetState();
}

class _ProductDetailSheetState extends State<ProductDetailSheet> {
  Future<void> _adjust() async {
    final qtyCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();
    try {
      final ok = await showNovaDialog<bool>(
        context: context,
        title: 'Ajustar stock',
        subtitle: '${widget.product.name} · SKU ${widget.product.sku} · Stock actual: ${widget.product.stock}',
        icon: Icons.tune_rounded,
        tone: NovaDialogTone.brand,
        children: [
          NovaDialogField(
            controller: qtyCtrl,
            label: 'Cantidad (+ entra, - sale)',
            hint: 'Ej. 5 o -2',
            icon: Icons.numbers_rounded,
            keyboardType: const TextInputType.numberWithOptions(signed: true),
            autofocus: true,
          ),
          const SizedBox(height: 12),
          NovaDialogField(
            controller: reasonCtrl,
            label: 'Motivo del ajuste',
            hint: 'Ej. Inventario físico, merma, corrección',
            icon: Icons.edit_note_rounded,
            maxLines: 2,
          ),
        ],
        actionsBuilder: (ctx) => [
          NovaDialogAction(label: 'Cancelar', onPressed: () => Navigator.pop(ctx, false)),
          NovaDialogAction(
            label: 'Aplicar ajuste',
            icon: Icons.check_rounded,
            filled: true,
            onPressed: () {
              final qty = int.tryParse(qtyCtrl.text.trim());
              if (qty == null || qty == 0) {
                toast(ctx, 'Ingresa una cantidad válida distinta de cero', error: true);
                return;
              }
              if (reasonCtrl.text.trim().isEmpty) {
                toast(ctx, 'Indica el motivo del ajuste', error: true);
                return;
              }
              Navigator.pop(ctx, true);
            },
          ),
        ],
      );
      if (ok != true || !mounted) return;
      final qty = int.tryParse(qtyCtrl.text.trim());
      final reason = reasonCtrl.text.trim();
      if (qty == null || qty == 0 || reason.isEmpty) return;
      await Api.post('/products/${widget.product.id}/adjust', {
        'qty': qty,
        'reason': reason,
      });
      if (mounted) {
        toast(context, 'Stock actualizado');
        Navigator.pop(context);
        widget.onChanged();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      qtyCtrl.dispose();
      reasonCtrl.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: .75,
      maxChildSize: .92,
      minChildSize: .45,
      builder: (context, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
        children: [
          Text(p.name,
              style: Theme.of(context)
                  .textTheme
                  .headlineSmall
                  ?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          StatusChip(
            label: '${p.stockLabel} · ${p.available} disponibles',
            color: p.stockColor,
            icon: Icons.inventory_2_outlined,
          ),
          const SizedBox(height: 16),
          if (Session.can(['bodega']))
            FilledButton.icon(
              onPressed: _adjust,
              icon: const Icon(Icons.tune),
              label: const Text('Ajustar stock'),
            ),
          if (Session.can(['bodega'])) const SizedBox(height: 16),
          AppCard(
            child: Column(
              children: [
                DetailRow(label: 'SKU', value: p.sku),
                DetailRow(label: 'Categoría', value: p.category.isEmpty ? '—' : p.category),
                DetailRow(label: 'Ubicación', value: p.zone.isEmpty ? '—' : p.zone),
                DetailRow(label: 'Material', value: p.material.isEmpty ? '—' : p.material),
                DetailRow(label: 'Medidas', value: p.size.isEmpty ? '—' : p.size),
                DetailRow(label: 'Precio contado', value: money(p.priceCash)),
                DetailRow(label: 'Precio crédito', value: money(p.priceCredit)),
                if (p.cost != null) DetailRow(label: 'Costo', value: money(p.cost)),
                DetailRow(label: 'Stock físico', value: '${p.stock}'),
                DetailRow(label: 'Reservado', value: '${p.reserved}'),
                DetailRow(label: 'Disponible', value: '${p.available}'),
                DetailRow(label: 'Stock mínimo', value: '${p.minStock}'),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

Color _swatchColor(String hex, Color fallback) {
  final clean = hex.replaceFirst('#', '').trim();
  if (clean.length != 6) return fallback;
  final value = int.tryParse('FF$clean', radix: 16);
  return value == null ? fallback : Color(value);
}

class _NewSupplierSheet extends StatefulWidget {
  const _NewSupplierSheet();

  @override
  State<_NewSupplierSheet> createState() => _NewSupplierSheetState();
}

class _NewSupplierSheetState extends State<_NewSupplierSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  final _contact = TextEditingController();
  final _phone = TextEditingController();
  final _rfc = TextEditingController();
  final _category = TextEditingController();
  final _creditDays = TextEditingController(text: '0');
  final _bankInfo = TextEditingController();
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(
      text: Session.tutorialSessionId != null ? 'Proveedor de Prueba' : '',
    );
  }

  @override
  void dispose() {
    _name.dispose();
    _contact.dispose();
    _phone.dispose();
    _rfc.dispose();
    _category.dispose();
    _creditDays.dispose();
    _bankInfo.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final days = int.tryParse(_creditDays.text.trim()) ?? 0;
    if (days < 0) {
      toast(context, 'Los días de crédito no pueden ser negativos', error: true);
      return;
    }
    setState(() => _saving = true);
    try {
      await Api.post('/suppliers', {
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'contact': _contact.text.trim(),
        'rfc': _rfc.text.trim(),
        'category': _category.text.trim(),
        'credit_days': days,
        'bank_info': _bankInfo.text.trim(),
        if (Session.tutorialSessionId != null) 'tutorial_session_id': Session.tutorialSessionId,
      });
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 12, 20, MediaQuery.viewInsetsOf(context).bottom + 20),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .88),
          child: Form(
            key: _formKey,
            child: ListView(
              shrinkWrap: true,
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
                      child: const Icon(Icons.local_shipping_outlined, color: AppColors.brand),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Nuevo proveedor',
                            style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          Text(
                            'Datos de contacto, facturación y días de crédito CPP.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Cerrar',
                      onPressed: () => Navigator.of(context).pop(false),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _name,
                  decoration: fieldDecoration(
                    'Nombre / razón social *',
                    prefix: const Icon(Icons.business_outlined),
                  ),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Escribe el nombre del proveedor' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _contact,
                  decoration: fieldDecoration(
                    'Persona de contacto',
                    prefix: const Icon(Icons.person_outline),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _phone,
                        keyboardType: TextInputType.phone,
                        decoration: fieldDecoration(
                          'Teléfono',
                          prefix: const Icon(Icons.phone_outlined, size: 18),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextFormField(
                        controller: _rfc,
                        textCapitalization: TextCapitalization.characters,
                        decoration: fieldDecoration(
                          'RFC',
                          prefix: const Icon(Icons.badge_outlined, size: 18),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _category,
                        decoration: fieldDecoration(
                          'Línea o giro',
                          hint: 'Salas, maderas…',
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextFormField(
                        controller: _creditDays,
                        keyboardType: TextInputType.number,
                        decoration: fieldDecoration(
                          'Días crédito CPP',
                          prefix: const Icon(Icons.event_repeat_outlined, size: 18),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _bankInfo,
                  decoration: fieldDecoration(
                    'Banco / CLABE (opcional)',
                    prefix: const Icon(Icons.account_balance_outlined),
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _saving ? null : () => Navigator.of(context).pop(false),
                        style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 14)),
                        child: const Text('Cancelar'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: FilledButton.icon(
                        onPressed: _saving ? null : _submit,
                        icon: _saving
                            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                            : const Icon(Icons.save_outlined),
                        label: Text(_saving ? 'Guardando...' : 'Guardar proveedor'),
                        style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 14)),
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
  }
}

import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../models.dart';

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

  void _reload() {
    final q = _search.text.trim();
    setState(() {
      _productsFuture = Api.getList('/products', q.isEmpty ? null : {'q': q})
          .then((rows) => rows.map(Product.fromJson).toList());
      if (Session.can(['bodega'])) {
        _movementsFuture = Api.getList('/movements')
            .then((rows) => rows.map(Movement.fromJson).toList());
        _purchasesFuture = Api.getList('/purchases')
            .then((rows) => rows.map(Purchase.fromJson).toList());
      }
    });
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
    _reload();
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
      _reload();
    }
  }

  Future<void> _newSupplier() async {
    final isPractice = Session.tutorialSessionId != null;
    final name = TextEditingController(text: isPractice ? 'Proveedor de Prueba' : '');
    final phone = TextEditingController();
    final contact = TextEditingController();
    final rfc = TextEditingController();
    final category = TextEditingController();
    final creditDays = TextEditingController(text: '0');
    final bankInfo = TextEditingController();
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Nuevo proveedor'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: name, decoration: fieldDecoration('Nombre / razón social *')),
                const SizedBox(height: 10),
                TextField(controller: contact, decoration: fieldDecoration('Persona de contacto')),
                const SizedBox(height: 10),
                TextField(controller: phone, keyboardType: TextInputType.phone, decoration: fieldDecoration('Teléfono')),
                const SizedBox(height: 10),
                TextField(controller: rfc, textCapitalization: TextCapitalization.characters, decoration: fieldDecoration('RFC')),
                const SizedBox(height: 10),
                TextField(controller: category, decoration: fieldDecoration('Línea o giro')),
                const SizedBox(height: 10),
                TextField(controller: creditDays, keyboardType: TextInputType.number, decoration: fieldDecoration('Días de crédito CPP')),
                const SizedBox(height: 10),
                TextField(controller: bankInfo, decoration: fieldDecoration('Banco / CLABE')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () {
                if (name.text.trim().isEmpty) {
                  toast(context, 'Escribe el nombre del proveedor', error: true);
                  return;
                }
                Navigator.pop(dialogContext, true);
              },
              child: const Text('Guardar proveedor'),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
      final days = int.tryParse(creditDays.text.trim()) ?? 0;
      if (days < 0) {
        toast(context, 'Los días de crédito no pueden ser negativos', error: true);
        return;
      }
      await Api.post('/suppliers', {
        'name': name.text.trim(),
        'phone': phone.text.trim(),
        'contact': contact.text.trim(),
        'rfc': rfc.text.trim(),
        'category': category.text.trim(),
        'credit_days': days,
        'bank_info': bankInfo.text.trim(),
        if (Session.tutorialSessionId != null) 'tutorial_session_id': Session.tutorialSessionId,
      });
      if (mounted) {
        toast(context, 'Proveedor registrado');
        _reload();
      }
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    } finally {
      name.dispose();
      phone.dispose();
      contact.dispose();
      rfc.dispose();
      category.dispose();
      creditDays.dispose();
      bankInfo.dispose();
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
        onRefresh: () async => _reload(),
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
        onRefresh: () async => _reload(),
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
                ...rows.map((m) => AppCard(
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
              onRefresh: () async => _reload(),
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
                ...rows.map((c) => AppCard(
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
                                label: c.status,
                                color: c.status == 'recibida'
                                    ? AppColors.success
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
                          if (c.status == 'pedida') ...[
                            const SizedBox(height: 10),
                            Align(
                              alignment: Alignment.centerRight,
                              child: FilledButton.tonalIcon(
                                onPressed: () async {
                                  final ok = await confirmDialog(
                                    context,
                                    title: 'Recibir compra #${c.id}',
                                    message: 'El stock de los productos aumentará.',
                                    confirmLabel: 'Recibir',
                                  );
                                   if (!ok || !mounted || !context.mounted) return;
                                   try {
                                     await Api.post('/purchases/${c.id}/receive');
                                     if (mounted && context.mounted) {
                                       toast(context, 'Compra recibida');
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
                            ),
                          ],
                        ],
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
    return _PurchaseFormCatalog(
      results[0].map(Product.fromJson).toList(),
      results[1],
    );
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
                return ListView(
                  shrinkWrap: true,
                  children: [
                    Text('Nueva compra', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 5),
                    Text('Selecciona proveedor, agrega muebles y guarda el pedido en CPP.', style: Theme.of(context).textTheme.bodySmall),
                    const SizedBox(height: 16),
                    if (catalog.suppliers.isEmpty)
                      const Padding(
                        padding: EdgeInsets.only(bottom: 10),
                        child: Text('Primero registra un proveedor desde el botón Proveedor de la pestaña Compras.'),
                      )
                    else
                      DropdownButtonFormField<int>(
                        initialValue: _supplierId,
                        decoration: fieldDecoration('Proveedor *'),
                        items: catalog.suppliers.map((supplier) {
                          final id = (supplier['id'] as num?)?.toInt() ?? 0;
                          return DropdownMenuItem<int>(
                            value: id,
                            child: Text('${supplier['name'] ?? 'Proveedor'}', overflow: TextOverflow.ellipsis),
                          );
                        }).toList(),
                        onChanged: (value) => setState(() => _supplierId = value),
                      ),
                    const SizedBox(height: 12),
                    if (catalog.products.isEmpty)
                      const Text('No hay productos para agregar a la compra.')
                    else ...[
                      DropdownButtonFormField<int>(
                        initialValue: _productId,
                        decoration: fieldDecoration('Producto *'),
                        items: catalog.products.map((product) => DropdownMenuItem<int>(
                              value: product.id,
                              child: Text('${product.sku} · ${product.name}', overflow: TextOverflow.ellipsis),
                            )).toList(),
                        onChanged: (value) {
                          setState(() {
                            _productId = value;
                            final product = _findProduct(catalog.products, value);
                            _cost.text = product?.cost?.toStringAsFixed(2) ?? '';
                          });
                        },
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _quantity,
                              keyboardType: TextInputType.number,
                              decoration: fieldDecoration('Cantidad'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: TextField(
                              controller: _cost,
                              keyboardType: const TextInputType.numberWithOptions(decimal: true),
                              decoration: fieldDecoration('Costo unitario'),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: () => _addItem(catalog),
                        icon: const Icon(Icons.add),
                        label: const Text('Agregar al pedido'),
                      ),
                      if (selectedProduct != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 5),
                          child: Text('Existencias actuales: ${selectedProduct.available}', style: Theme.of(context).textTheme.bodySmall),
                        ),
                    ],
                    if (_items.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      const SectionHeader(title: 'Productos del pedido'),
                      for (var i = 0; i < _items.length; i++)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text('${_items[i].quantity} × ${_items[i].product.name}'),
                          subtitle: Text('Costo unitario ${money(_items[i].cost)}'),
                          trailing: IconButton(
                            tooltip: 'Quitar producto',
                            onPressed: () => setState(() => _items.removeAt(i)),
                            icon: const Icon(Icons.delete_outline),
                          ),
                        ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Text(
                          'Total: ${money(_items.fold<double>(0, (sum, item) => sum + item.quantity * item.cost))}',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    FilledButton.icon(
                      onPressed: _saving ? null : _save,
                      icon: _saving ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save_outlined),
                      label: const Text('Guardar pedido'),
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
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('Ajustar stock · ${widget.product.sku}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: qtyCtrl,
                keyboardType: const TextInputType.numberWithOptions(signed: true),
                decoration: fieldDecoration(
                    'Cantidad (+ para entrar, - para salir)',
                    hint: 'Ej. 5 o -2'),
                autofocus: true,
              ),
              const SizedBox(height: 12),
              TextField(
                controller: reasonCtrl,
                decoration: fieldDecoration('Motivo', hint: 'Ej. Inventario físico'),
              ),
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancelar')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Aplicar'),
            ),
          ],
        ),
      );
      if (ok != true || !mounted) return;
      final qty = int.tryParse(qtyCtrl.text.trim());
      if (qty == null || qty == 0) {
        toast(context, 'Ingresa una cantidad válida distinta de cero', error: true);
        return;
      }
      if (reasonCtrl.text.trim().isEmpty) {
        toast(context, 'Indica el motivo del ajuste', error: true);
        return;
      }
      await Api.post('/products/${widget.product.id}/adjust', {
        'qty': qty,
        'reason': reasonCtrl.text.trim(),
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

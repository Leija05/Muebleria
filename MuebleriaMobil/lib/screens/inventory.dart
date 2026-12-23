import 'package:flutter/material.dart';
import 'package:muebleria_mobil/design_system.dart';
import '../api.dart';

/// Filtro para inventario
class _InventoryFilter extends StatelessWidget {
  final String? selectedFilter;
  final ValueChanged<String?> onChanged;
  const _InventoryFilter({
    required this.selectedFilter,
    required this.onChanged,
  });
  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String>(
      value: selectedFilter,
      decoration: InputDecoration(
        hint: const Text('Ver'),
        prefixIcon: const Icon(Icons.filter_list_outlined),
        filled: true,
        fillColor: AppColors.primaryContainer.withOpacity(0.1),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
          borderSide: BorderSide(color: AppColors.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
          borderSide: BorderSide(color: AppColors.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
          borderSide: const BorderSide(color: AppColors.primaryBrown, width: 2),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.padding12,
          vertical: AppSpacing.padding8,
        ),
      ),
      items: const [
        DropdownMenuItem(
          value: null,
          child: Text('Todos'),
        ),
        DropdownMenuItem(
          value: 'bajo_stock',
          child: Text('Stock bajo'),
        ),
        DropdownMenuItem(
          value: 'agotado',
          child: Text('Agotado'),
        ),
      ],
      onChanged: onChanged,
    );
  }
}

/// Tarjeta de producto con diseño mejorado
Widget _productCard(BuildContext context, Map<String, dynamic> product) {
  final name = product['name'] ?? 'Sin nombre';
  final sku = product['sku'] ?? '';
  final priceCash = product['price_cash'] ?? 0;
  final priceCredit = product['price_credit'] ?? 0;
  final available = product['available'] ?? 0;
  final minStock = product['min_stock'] ?? 0;
  final stock = product['stock'] ?? 0;

  return Card(
    elevation: AppSpacing.elevation1,
    margin: const EdgeInsets.only(bottom: AppSpacing.padding8),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
    ),
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.padding12),
      child: Row(
        children: [
          // Product image placeholder
          Container(
            width: 60,
            height: 60,
            decoration: BoxDecoration(
              color: AppColors.primaryContainer.withOpacity(0.1),
              borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
            ),
            child: const Icon(
              Icons.inventory_outlined,
              size: 30,
              color: AppColors.outline,
            ),
          ),
          const SizedBox(width: AppSpacing.padding12),
          // Product info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                        color: Color(0xFF212121),
                        fontWeight: FontWeight.w500,
                      ),
                  overflow: TextOverflow.ellipsis,
                  maxLines: 1,
                ),
                const SizedBox(height: 2),
                Text(
                  'SKU: $sku',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppColors.outline,
                      ),
                ),
              ],
            ),
          ),
          // Stock and price info
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              // Stock status
              Row(
                children: [
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: _stockColor(available, minStock).withOpacity(0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      'Disp: $available',
                      style: const TextStyle(
                        color: AppColors.error,
                        fontSize: 10,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                  const Spacer(),
                  // Price
                  Text(
                    'C: \$${priceCash.toStringAsFixed(2)}',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: Color(0xFF212121),
                          fontWeight: FontWeight.w500,
                        ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.padding4),
              // Credit price
              Text(
                'Cr: \$${priceCredit.toStringAsFixed(2)}',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: AppColors.outline,
                    ),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

Color _stockColor(int available, int minStock) {
  if (available <= 0) return AppColors.error;
  if (available <= minStock / 2) return AppColors.warning ?? AppColors.error;
  return AppColors.success ?? AppColors.primaryBrown;
}

/// Stock status indicator
Widget _stockStatus(int available, int minStock) {
  final color = _stockColor(available, minStock);
  return Container(
    padding:
        const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
    decoration: BoxDecoration(
      color: color.withOpacity(0.1),
      borderRadius: BorderRadius.circular(8),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          available <= 0
              ? Icons.warning_amber_outlined
              : Icons.check_circle_outline,
          size: 14,
          color: color,
        ),
        const SizedBox(width: 4),
        Text(
          available <= 0
              ? 'Agotado'
              : 'Suficiente',
          style: TextStyle(
            color: color,
            fontSize: 10,
            fontWeight: FontWeight.w500,
          ),
        ),
      ],
    ),
  );
}

class Inventory extends StatefulWidget {
  const Inventory({super.key});
  @override
  State<Inventory> createState() => _InventoryState();
}

class _InventoryState extends State<Inventory> {
  String? _filter;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Inventario'),
        elevation: 0,
        actions: [
          // Filter button
          _filter != null
              ? IconButton(
                  icon: const Icon(Icons.clear_outlined),
                  tooltip: 'Quitar filtro',
                  onPressed: () {
                    setState(() => _filter = null);
                  },
                )
              : const SizedBox.shrink(),
        ],
      ),
      body: CustomScrollView(
        slivers: [
          // Filter bar
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.padding16),
              child: _filter != null ? _InventoryFilter(
                selectedFilter: _filter,
                onChanged: (value) {
                  setState(() => _filter = value);
                },
              ) : const SizedBox.shrink(),
            ),
          ),

          // Products list
          SliverList.builder(
            itemCount: 8, // Placeholder count
            itemBuilder: (context, index) => _productCard(
              context,
              {
                'name': 'Sofá 3 plazas',
                'sku': 'SOF-00$index',
                'price_cash': 2500 + (index * 200),
                'price_credit': 2800 + (index * 200),
                'available': 10 + index,
                'min_stock': 5,
                'stock': 10 + index,
              },
            ),
          ),
        ],
      ),
      bottomNavigationBar: _buildBottomNav(context),
    );
  }

  Widget _buildBottomNav(BuildContext context) => BottomNavigationBar(
    currentIndex: 2,
    onTap: (int index) {},
    type: BottomNavigationBarType.fixed,
    items: const [
      BottomNavigationBarItem(
        icon: Icon(Icons.shopping_basket_outlined),
        label: 'Ventas',
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.history),
        label: 'Historial',
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.inventory_outlined),
        label: 'Inventario',
      ),
    ],
  );
}
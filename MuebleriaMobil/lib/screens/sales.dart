import 'package:flutter/material.dart';
import 'package:muebleria_mobil/design_system.dart';
import '../api.dart';

/// Tarjeta de venta individual con diseño mejorado
Widget _saleCard(BuildContext context, Map<String, dynamic> sale) {
  final total = sale['total'] ?? 0;
  final paid = sale['paid'] ?? 0;
  final customer = sale['customer'] ?? 'Sin cliente';
  final date = sale['date'] ?? '';

  return Card(
    elevation: AppSpacing.elevation1,
    margin: const EdgeInsets.only(bottom: AppSpacing.padding8),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(AppSpacing.borderRadius12),
    ),
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.padding16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  'Venta #${sale['id']}',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: Color(0xFF212121),
                        fontWeight: FontWeight.w500,
                      ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.primaryContainer.withOpacity(0.2),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  date,
                  style: const TextStyle(
                    color: AppColors.primaryBrown,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.padding8),
          // Customer info
          Row(
            children: [
              const Icon(
                Icons.person_outline,
                size: 16,
                color: Color(0xFF757575),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  customer,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: Color(0xFF525252),
                      ),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.padding6),
          // Items summary
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: (sale['items'] as List? ?? [])
                .take(3)
                .map(
                  (item) => Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 6, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.primaryContainer.withOpacity(0.15),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      '${item['qty']}x ${item['name']}',
                      style: const TextStyle(
                        color: AppColors.primaryBrown,
                        fontSize: 11,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
          const SizedBox(height: AppSpacing.padding6),
          // Financial summary
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Total: ${total.toStringAsFixed(2)}',
                style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                      color: Color(0xFF212121),
                      fontWeight: FontWeight.w600,
                    ),
              ),
              if (paid >= total)
                const Icon(
                  Icons.check_circle_outlined,
                  color: Colors.green,
                  size: 20,
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.padding4),
          // Balance
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Saldo',
                style: TextStyle(
                  color: Color(0xFF757575),
                  fontSize: 11,
                ),
              ),
              Text(
                '${(total - paid).toStringAsFixed(2)}',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: AppColors.error,
                      fontWeight: FontWeight.w500,
                    ),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

class Sales extends StatefulWidget {
  const Sales({super.key});
  @override
  State<Sales> createState() => _SalesState();
}

class _SalesState extends State<Sales> {
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Ventas'),
      elevation: 0,
      actions: [
        IconButton(
          icon: const Icon(Icons.add_outlined),
          tooltip: 'Nueva venta',
          onPressed: () {
            // Navigate to new sale
          },
        ),
      ],
    ),
    body: CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.padding16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Search bar
                TextField(
                  decoration: InputDecoration(
                    hintText: 'Buscar venta por ID o cliente',
                    prefixIcon: const Icon(Icons.search, color: AppColors.outline),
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
                      horizontal: AppSpacing.padding14,
                      vertical: AppSpacing.padding12,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.padding16),
                // Stats cards row
                Row(
                  children: [
                    // Total sales card
                    Expanded(
                      child: _buildStatCard(
                        context,
                        icon: Icons.attach_money_outlined,
                        label: 'Total Vendido',
                        value: '\$0.00',
                        color: AppColors.primaryBrown,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.padding8),
                    // Sales count card
                    Expanded(
                      child: _buildStatCard(
                        context,
                        icon: Icons.receipt_long_outlined,
                        label: 'N° Ventas',
                        value: '0',
                        color: Color(0xFF6B4B3A),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.padding24),
                // Sales list header
                Text(
                  'Historial de ventas',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ],
            ),
          ),
        ),
        // Sliver list of sales
        SliverList.builder(
          itemCount: 0, // Would be populated with actual sales data
          itemBuilder: (context, index) => _saleCard(
            context,
            {
              'id': index + 1,
              'customer': 'Cliente Ejemplo',
              'date': '15/01/2024',
              'items': [
                {'qty': 2, 'name': 'Sofá 3 plazas'},
                {'qty': 1, 'name': 'Mesa de centro'},
              ],
              'total': 2500.00,
              'paid': 2500.00,
            },
          ),
        ),
      ],
    ),
  );
}

Widget _buildStatCard(
    BuildContext context,
    {required IconData icon,
    required String label,
    required String value,
    required Color color}) {
  return Card(
    elevation: AppSpacing.elevation1,
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.padding12),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: color.withOpacity(0.1),
              borderRadius: BorderRadius.circular(AppSpacing.borderRadius8),
            ),
            child: Icon(icon, color: color, size: 20),
          ),
          const SizedBox(width: AppSpacing.padding10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppColors.outline,
                      ),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: Color(0xFF212121),
                        fontWeight: FontWeight.w500,
                      ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
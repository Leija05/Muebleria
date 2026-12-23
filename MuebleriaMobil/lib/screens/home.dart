import 'package:flutter/material.dart';
import 'package:muebleria_mobil/design_system.dart';
import 'api.dart';
import 'screens/deliveries.dart';
import 'screens/sales.dart';
import 'screens/inventory.dart';

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int _selectedIndex = 0;

  static const _pages = [
    Deliveries(),
    Sales(),
    Inventory(),
  ];

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final color = isDark ? AppColors.primaryBrownLight : AppColors.primaryBrown;

    return Scaffold(
      body: _pages[_selectedIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (int index) => setState(() => _selectedIndex = index),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.local_shipping_outlined),
            selectedIcon: Icon(Icons.local_shipping),
            label: 'Entregas',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            selectedIcon: Icon(Icons.receipt_long),
            label: 'Ventas',
          ),
          NavigationDestination(
            icon: Icon(Icons.chair_outlined),
            selectedIcon: Icon(Icons.chair),
            label: 'Inventario',
          ),
        ],
        indicatorColor: AppColors.primaryBrown.withOpacity(0.2),
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
      ),
      appBar: AppBar(
        title: _buildAppBarTitle(),
        actions: [
          IconButton(
            icon: Icon(
              Theme.of(context).brightness == Brightness.dark
                  ? Icons.light_mode_outlined
                  : Icons.dark_mode_outlined,
            ),
            tooltip: 'Cambiar tema',
            onPressed: () {
              setState(() {
                final currentIndex = Theme.of(context).brightness == Brightness.dark ? 0 : 1;
                // Toggle theme mode
                if (Theme.of(context).brightness == Brightness.light) {
                  // Switch to dark
                } else {
                  // Switch to light
                }
              });
            },
          ),
          PopupMenuButton<String>(
            onSelected: (String value) {
              // Profile or settings actions
            },
            itemBuilder: (BuildContext context) => [
              const PopupMenuItem(
                value: 'config',
                child: Row(
                  children: [
                    Icon(Icons.settings),
                    SizedBox(width: 8),
                    Text('Configuración'),
                  ],
                ),
              ),
            ],
          ),
        ],
        flexibleCenterScore: true,
        centerTitle: true,
      ),
    );
  }

  Widget _buildAppBarTitle() {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(
          Icons.bed_outlined,
          size: 28,
          color: Color(0xFFB4532A),
        ),
        const SizedBox(width: 8),
        Text(
          'Mueblería',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                color: Color(0xFF212121),
                fontWeight: FontWeight.w400,
              ),
        ),
      ],
    );
  }
}
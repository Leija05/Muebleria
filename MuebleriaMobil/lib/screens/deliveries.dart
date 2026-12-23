import 'dart:convert';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:muebleria_mobil/design_system.dart';
import '../api.dart';

class Deliveries extends StatefulWidget {
  const Deliveries({super.key});
  @override
  State<Deliveries> createState() => _DeliveriesState();
}

class _DeliveriesState extends State<Deliveries> {
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Entregas'),
      elevation: 0,
      actions: [
        IconButton(
          icon: const Icon(Icons.filter_list_outlined),
          tooltip: 'Filtrar',
          onPressed: () {
            // Filter action
          },
        ),
        IconButton(
          icon: const Icon(Icons.refresh_outlined),
          tooltip: 'Actualizar',
          onPressed: () {
            // Refresh action
          },
        ),
      ],
    ),
    body: RefreshIndicator(
      onRefresh: () async {
        // Refresh deliveries
      },
      child: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.padding16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Entregas pendientes',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: AppSpacing.padding8),
                  // Empty state
                  _buildEmptyState(
                    context,
                    icon: Icons.pending_outlined,
                    message: 'No hay entregas pendientes',
                  ),
                ],
              ),
            ),
          ),
          // Products list would go here using RemoteList pattern
        ],
      ),
    ),
    bottomNavigationBar: _buildBottomNav(context),
  );

  Widget _buildBottomNav(BuildContext context) => BottomNavigationBar(
    currentIndex: 0,
    onTap: (int index) {},
    type: BottomNavigationBarType.fixed,
    items: const [
      BottomNavigationBarItem(
        icon: Icon(Icons.delivery_detaillock),
        label: 'Entregas',
      ),
      BottomNavigationBarItem(
        icon: Icon(Icons.history),
        label: 'Historial',
      ),
    ],
  );

  Widget _buildEmptyState(
    BuildContext context, {
    required IconData icon,
    required String message,
  }) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            icon,
            size: 64,
            color: AppColors.outline,
          ),
          const SizedBox(height: AppSpacing.padding16),
          Text(
            message,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AppColors.outline,
                ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.padding8),
          const Text(
            'No hay registros',
            style: TextStyle(
              color: Color(0xFF757575),
              fontSize: 14,
            ),
          ),
        ],
      ),
    );
  }
}
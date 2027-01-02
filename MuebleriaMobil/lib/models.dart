import 'package:flutter/material.dart';
import 'design_system.dart';

num _num(dynamic v) => v is num ? v : num.tryParse('$v') ?? 0;
int _int(dynamic v) => _num(v).toInt();
String _str(dynamic v) => v == null ? '' : '$v';
Map<String, dynamic> _map(dynamic v) =>
    v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _list(dynamic v) =>
    v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];

class SaleSummary {
  final int id;
  final String customer;
  final String phone;
  final String seller;
  final String day;
  final String status;
  final String type;
  final double total;
  final double paid;
  final double balance;
  final double overdue;
  final double cashPrice;
  final int daysOverdue;
  final double lateFee;
  final bool lateFeeCondoned;
  final String promisedDate;
  final double? promisedAmount;
  final bool promisedToday;
  final String latestNote;
  final String apartadoExpiresAt;
  final bool apartadoExpired;
  final int totalQty;
  final int deliveredQty;
  final String deliveryStatus;
  final List<Map<String, dynamic>> items;

  SaleSummary.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        customer = _str(j['customer']).isEmpty ? 'Sin cliente' : _str(j['customer']),
        phone = _str(j['phone']),
        seller = _str(j['seller']),
        day = _str(j['day']),
        status = _str(j['status']),
        type = _str(j['type']),
        total = _num(j['total']).toDouble(),
        paid = _num(j['paid']).toDouble(),
        balance = _num(j['balance']).toDouble(),
        overdue = _num(j['overdue']).toDouble(),
        cashPrice = _num(j['cash_price']).toDouble(),
        daysOverdue = _int(j['days_overdue']),
        lateFee = _num(j['late_fee']).toDouble(),
        lateFeeCondoned = j['late_fee_condoned'] == true,
        promisedDate = _str(j['promised_date']),
        promisedAmount = j['promised_amount'] == null ? null : _num(j['promised_amount']).toDouble(),
        promisedToday = j['promised_today'] == true,
        latestNote = _str(_map(j['latest_collection_note'])['note']),
        apartadoExpiresAt = _str(j['apartado_expires_at']),
        apartadoExpired = j['apartado_expired'] == true,
        items = (j['items'] as List? ?? [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(),
        totalQty = _int(j['total_qty']) > 0
            ? _int(j['total_qty'])
            : (j['items'] as List? ?? [])
                .whereType<Map>()
                .fold<int>(0, (s, e) => s + _int(e['qty'])),
        deliveredQty = j['delivered_qty'] != null
            ? _int(j['delivered_qty'])
            : (j['items'] as List? ?? [])
                .whereType<Map>()
                .fold<int>(0, (s, e) => s + _int(e['delivered_qty'])),
        deliveryStatus = _str(j['delivery_status']);

  String get resolvedDeliveryStatus {
    if (deliveryStatus.isNotEmpty) return deliveryStatus;
    if (status == 'cancelada') return 'cancelada';
    if (totalQty > 0 && deliveredQty >= totalQty) return 'entregado';
    if (deliveredQty > 0) return 'parcial';
    return 'pendiente';
  }

  String get deliveryLabel {
    switch (resolvedDeliveryStatus) {
      case 'entregado':
        return 'Entregado ($deliveredQty/$totalQty)';
      case 'parcial':
        return 'Entrega parcial ($deliveredQty/$totalQty)';
      case 'cancelada':
        return 'Cancelada';
      default:
        return 'Por entregar ($deliveredQty/$totalQty)';
    }
  }

  Color get deliveryColor {
    switch (resolvedDeliveryStatus) {
      case 'entregado':
        return AppColors.success;
      case 'parcial':
        return AppColors.warning;
      case 'cancelada':
        return AppColors.outline;
      default:
        return AppColors.info;
    }
  }

  double get progress => total > 0 ? (paid / total).clamp(0.0, 1.0) : 1.0;

  String get statusLabel {
    switch (status) {
      case 'liquidada':
        return 'Liquidada';
      case 'cancelada':
        return 'Cancelada';
      case 'apartado':
        return 'Apartado';
      case 'activa':
        return 'Activa';
      default:
        return status;
    }
  }

  Color get statusColor {
    switch (status) {
      case 'liquidada':
        return AppColors.success;
      case 'cancelada':
        return AppColors.outline;
      case 'apartado':
        return AppColors.warning;
      default:
        return overdue > 0 ? AppColors.error : AppColors.info;
    }
  }

  IconData get statusIcon {
    switch (status) {
      case 'liquidada':
        return Icons.check_circle_outline;
      case 'cancelada':
        return Icons.block_outlined;
      case 'apartado':
        return Icons.bookmark_added_outlined;
      default:
        return overdue > 0 ? Icons.warning_amber_outlined : Icons.schedule_outlined;
    }
  }
}

class Product {
  final int id;
  final String sku;
  final String name;
  final String category;
  final String zone;
  final String material;
  final String colorHex;
  final String size;
  final double priceCash;
  final double priceCredit;
  final double? cost;
  final double? maxCashDiscountPct;
  final bool? lowStockFromServer;
  final int stock;
  final int reserved;
  final int available;
  final int minStock;
  final bool active;

  Product.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        sku = _str(j['sku']),
        name = _str(j['name']),
        category = _str(j['category']),
        zone = _str(j['zone']),
        material = _str(j['material']),
        colorHex = _str(j['color_hex']),
        size = _str(j['size']),
        priceCash = _num(j['price_cash']).toDouble(),
        priceCredit = _num(j['price_credit']).toDouble(),
        cost = j.containsKey('cost') && j['cost'] != null
            ? _num(j['cost']).toDouble()
            : null,
        maxCashDiscountPct = j.containsKey('max_cash_discount_pct') && j['max_cash_discount_pct'] != null
            ? _num(j['max_cash_discount_pct']).toDouble()
            : null,
        lowStockFromServer = j.containsKey('low_stock') ? j['low_stock'] == true : null,
        stock = _int(j['stock']),
        reserved = _int(j['reserved']),
        available = _int(j['available']),
        minStock = _int(j['min_stock']),
        active = j['active'] != false;

  Color get stockColor {
    if (available <= 0) return AppColors.error;
    if (lowStockFromServer ?? (minStock > 0 && available <= minStock)) return AppColors.warning;
    return AppColors.success;
  }

  String get stockLabel {
    if (available <= 0) return 'Agotado';
    if (lowStockFromServer ?? (minStock > 0 && available <= minStock)) return 'Stock bajo';
    return 'Disponible';
  }
}

class Delivery {
  final int id;
  final int saleId;
  final int? driverId;
  final String scheduledDate;
  final String status;
  final String route;
  final int stopOrder;
  final String? notes;
  final String driver;
  final String customer;
  final String phone;
  final String address;
  final String detail;
  final double? lat;
  final double? lng;
  final String? branchAddress;
  final double? branchLat;
  final double? branchLng;
  final String? receivedBy;
  final bool paidReported;
  final String? deliveredAt;
  final String saleType;
  final String saleStatus;
  final double saleTotal;
  final double salePaid;
  final double saleBalance;
  final bool collectOnDelivery;
  final double amountToCollect;
  final bool ready;
  final bool checklistOk;

  Delivery.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        saleId = _int(j['sale_id']),
        driverId = (j['driver_id'] as num?)?.toInt(),
        scheduledDate = _str(j['scheduled_date']),
        status = _str(j['status']),
        route = _str(j['route']),
        stopOrder = _int(j['stop_order']),
        notes = j['notes'] == null ? null : _str(j['notes']),
        driver = _str(j['driver']),
        customer = _str(j['customer']),
        phone = _str(j['phone']),
        address = _str(j['address']),
        detail = _str(j['detail']),
        lat = (j['lat'] as num?)?.toDouble(),
        lng = (j['lng'] as num?)?.toDouble(),
        branchAddress = j['branch'] is Map ? _str((j['branch'] as Map)['address']) : null,
        branchLat = j['branch'] is Map ? (j['branch'] as Map)['lat']?.toDouble() : null,
        branchLng = j['branch'] is Map ? (j['branch'] as Map)['lng']?.toDouble() : null,
        receivedBy = j['received_by'] == null ? null : _str(j['received_by']),
        paidReported = j['paid_reported'] == true,
        deliveredAt = j['delivered_at'] == null ? null : _str(j['delivered_at']),
        saleType = _str(j['sale_type']),
        saleStatus = _str(j['sale_status']),
        saleTotal = _num(j['sale_total']).toDouble(),
        salePaid = _num(j['sale_paid']).toDouble(),
        saleBalance = _num(j['sale_balance']).toDouble(),
        collectOnDelivery = j['collect_on_delivery'] == true,
        amountToCollect = _num(j['amount_to_collect']).toDouble(),
        ready = j['ready'] == true,
        checklistOk = j['checklist_ok'] == true;

  String get statusLabel {
    switch (status) {
      case 'programada':
        return 'Programada';
      case 'en_ruta':
        return 'En ruta';
      case 'entregada':
        return 'Entregada';
      case 'fallida':
        return 'Fallida';
      case 'cancelada':
        return 'Cancelada';
      default:
        return status;
    }
  }

  Color get statusColor {
    switch (status) {
      case 'entregada':
        return AppColors.success;
      case 'en_ruta':
        return AppColors.info;
      case 'fallida':
      case 'cancelada':
        return AppColors.error;
      default:
        return AppColors.warning;
    }
  }

  IconData get statusIcon {
    switch (status) {
      case 'entregada':
        return Icons.check_circle_outline;
      case 'en_ruta':
        return Icons.local_shipping_outlined;
      case 'fallida':
        return Icons.error_outline;
      default:
        return Icons.event_outlined;
    }
  }
}

class PendingPayment {
  final int id;
  final int saleId;
  final String deliveredAt;
  final double reportedAmount;
  final String reportedMethod;
  final String driver;
  final String customer;

  PendingPayment.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        saleId = _int(j['sale_id']),
        deliveredAt = _str(j['delivered_at']),
        reportedAmount = _num(j['reported_amount']).toDouble(),
        reportedMethod = _str(j['reported_method']).isEmpty ? 'efectivo' : _str(j['reported_method']),
        driver = _str(j['driver']),
        customer = _str(j['customer']);
}

class Customer {
  final int id;
  final String name;
  final String phone;
  final String address;
  final bool creditApproved;
  final double creditLimit;

  Customer.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        name = _str(j['name']),
        phone = _str(j['phone']),
        address = [
          _str(j['address']),
          _str(j['neighborhood']),
          _str(j['city']),
        ].where((s) => s.isNotEmpty).join(', '),
        creditApproved = j['credit_approved'] == true,
        creditLimit = _num(j['credit_limit']).toDouble();
}

class Movement {
  final int id;
  final int productId;
  final int qty;
  final String reason;
  final String product;
  final String userName;
  final String createdAt;

  Movement.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        productId = _int(j['product_id']),
        qty = _int(j['qty']),
        reason = _str(j['reason']),
        product = _str(j['product']),
        userName = _str(j['user_name']),
        createdAt = _str(j['created_at']);
}

class Purchase {
  final int id;
  final String supplier;
  final String status;
  final double total;
  final double paid;
  final String expectedDate;
  final String detail;
  final String notes;
  final List<Map<String, dynamic>> items;
  final List<Map<String, dynamic>> paymentHistory;
  final String createdAt;

  Purchase.fromJson(Map<String, dynamic> j)
      : id = _int(j['id']),
        supplier = _str(j['supplier']),
        status = _str(j['status']),
        total = _num(j['total']).toDouble(),
        paid = _num(j['paid']).toDouble(),
        expectedDate = _str(j['expected_date']),
        detail = _str(j['detail']),
        notes = _str(j['notes']),
        items = _list(j['items']),
        paymentHistory = _list(j['payment_history']),
        createdAt = _str(j['created_at']);
}

class DashboardData {
  final double salesToday;
  final double collectedToday;
  final int pendingDeliveries;
  final double receivable;
  final double overdue;
  final double payable;
  final double inventoryValue;
  final List<Product> lowStock;
  final List<Map<String, dynamic>> bySeller;

  DashboardData.fromJson(Map<String, dynamic> j)
      : salesToday = _num(j['sales_today']).toDouble(),
        collectedToday = _num(j['collected_today']).toDouble(),
        pendingDeliveries = _int(j['pending_deliveries']),
        receivable = _num(j['receivable']).toDouble(),
        overdue = _num(j['overdue']).toDouble(),
        payable = _num(j['payable']).toDouble(),
        inventoryValue = _num(j['inventory_value']).toDouble(),
        lowStock = (j['low_stock'] as List? ?? [])
            .whereType<Map>()
            .map((e) => Product.fromJson(Map<String, dynamic>.from(e)))
            .toList(),
        bySeller = (j['by_seller'] as List? ?? [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
}

class AlertsData {
  final int lowStock;
  final int pendingPayments;
  final int overdue;
  final int pendingDeliveries;

  AlertsData.fromJson(Map<String, dynamic> j)
      : lowStock = _int(j['low_stock_count']),
        pendingPayments = _int(j['pending_payments_count']),
        overdue = _int(j['overdue_count']),
        pendingDeliveries = _int(j['pending_deliveries_count']);

  int get total => lowStock + pendingPayments + overdue + pendingDeliveries;
}

DateTime? _parseBackendDate(String value) {
  final clean = value.trim();
  if (clean.isEmpty) return null;
  final hasTime = clean.contains('T');
  final hasTz = clean.endsWith('Z') ||
      RegExp(r'[+-]\d{2}:?\d{2}$').hasMatch(clean);
  final normalized = hasTime && !hasTz ? '${clean}Z' : clean;
  final parsed = DateTime.tryParse(normalized);
  if (parsed == null) return null;
  return hasTime ? parsed.toLocal() : parsed;
}

String formatDay(String value) {
  if (value.isEmpty) return '—';
  final date = _parseBackendDate(value);
  if (date == null) return value.length > 10 ? value.substring(0, 10) : value;
  final d = date.day.toString().padLeft(2, '0');
  final m = date.month.toString().padLeft(2, '0');
  return '$d/$m/${date.year}';
}

String formatDateTime(String value) {
  if (value.isEmpty) return '—';
  final date = _parseBackendDate(value);
  if (date == null) return formatDay(value);
  return '${formatDay(value)} ${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';
}

Color stockColor(int available, int minStock) {
  if (available <= 0) return AppColors.error;
  if (minStock > 0 && available <= minStock) return AppColors.warning;
  return AppColors.success;
}

Map<String, dynamic> asMap(dynamic v) => _map(v);

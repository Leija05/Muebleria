import 'dart:async';
import 'dart:convert';
import 'dart:io' show SocketException;

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'offline_queue.dart';

const String apiUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: 'http://10.0.2.2:8000',
);

class ApiException implements Exception {
  final int statusCode;
  final String message;

  ApiException(this.statusCode, this.message);

  @override
  String toString() => message;
}

class Session {
  static String? token;
  static String role = '';
  static String name = '';
  static int? userId;
  static bool tutorialPending = false;
  static String? deviceCode;
  static String? tutorialSessionId;
  static int? tutorialCustomerId;
  static String? tutorialCustomerName;
  static int? tutorialProductId;
  static String? tutorialProductName;
  static int? tutorialSupplierId;
  static String? tutorialSupplierName;

  static final ValueNotifier<String?> tokenNotifier = ValueNotifier<String?>(null);
  static final ValueNotifier<ThemeMode> themeNotifier =
      ValueNotifier<ThemeMode>(ThemeMode.system);
  static final ValueNotifier<String?> tutorialSessionNotifier = ValueNotifier<String?>(null);
  static final ValueNotifier<String?> tourActionNotifier = ValueNotifier<String?>(null);

  static void emitTourAction(String action) {
    if (tutorialSessionId == null || tutorialSessionId!.isEmpty) return;
    tourActionNotifier.value = '$action|${DateTime.now().microsecondsSinceEpoch}';
  }

  static bool keepSession = false;

  static bool get isLoggedIn => token != null && token!.isNotEmpty;

  static Future<void> load() async {
    final p = await SharedPreferences.getInstance();
    keepSession = p.getBool('keep_session') ?? false;
    if (!keepSession) {
      await p.remove('token');
      await p.remove('role');
      await p.remove('name');
      await p.remove('user_id');
      await p.remove('tutorial_pending');
      token = null;
      role = '';
      name = '';
      userId = null;
      tutorialPending = false;
    } else {
      token = p.getString('token');
      role = p.getString('role') ?? '';
      name = p.getString('name') ?? '';
      final id = p.getInt('user_id');
      userId = id;
      tutorialPending = p.getBool('tutorial_pending') ?? false;
    }
    tokenNotifier.value = token;
    deviceCode = p.getString('nova:device_code');
    final themeIndex = p.getInt('theme_mode') ?? ThemeMode.light.index;
    themeNotifier.value = ThemeMode.values[themeIndex.clamp(0, 2)];
  }

  static Future<void> save(Map<String, dynamic> data, {bool? persistSession}) async {
    final p = await SharedPreferences.getInstance();
    if (persistSession != null) {
      keepSession = persistSession;
    }
    await p.setBool('keep_session', keepSession);
    final user = Map<String, dynamic>.from(data['user'] as Map? ?? {});
    token = data['token'] as String?;
    role = (user['role'] as String?) ?? '';
    name = (user['name'] as String?) ?? '';
    userId = (user['id'] as num?)?.toInt();
    final tutorialFlag = user['tutorial_pending'];
    tutorialPending = tutorialFlag == true;
    if (keepSession) {
      await p.setString('token', token ?? '');
      await p.setString('role', role);
      await p.setString('name', name);
      if (userId != null) await p.setInt('user_id', userId!);
      await p.setBool('tutorial_pending', tutorialPending);
    } else {
      await p.remove('token');
      await p.remove('role');
      await p.remove('name');
      await p.remove('user_id');
      await p.remove('tutorial_pending');
    }
    tokenNotifier.value = token;
  }

  static Future<void> setTheme(ThemeMode mode) async {
    themeNotifier.value = mode;
    final p = await SharedPreferences.getInstance();
    await p.setInt('theme_mode', mode.index);
  }

  static Future<void> completeTutorialLocally() async {
    tutorialPending = false;
    final p = await SharedPreferences.getInstance();
    await p.setBool('tutorial_pending', false);
  }

  static void setTutorialSession(Map<String, dynamic>? data) {
    if (data == null) {
      tutorialSessionId = null;
      tutorialCustomerId = null;
      tutorialCustomerName = null;
      tutorialProductId = null;
      tutorialProductName = null;
      tutorialSupplierId = null;
      tutorialSupplierName = null;
      tutorialSessionNotifier.value = null;
      return;
    }
    tutorialSessionId = '${data['id'] ?? ''}';
    tutorialCustomerId = (data['customer_id'] as num?)?.toInt();
    tutorialCustomerName = '${data['customer_name'] ?? 'Cliente de Prueba'}';
    tutorialProductId = (data['product_id'] as num?)?.toInt();
    tutorialProductName = data['product_name'] as String?;
    tutorialSupplierId = (data['supplier_id'] as num?)?.toInt();
    tutorialSupplierName = data['supplier_name'] as String?;
    tutorialSessionNotifier.value = tutorialSessionId;
  }

  static Future<void> clear() async {
    final p = await SharedPreferences.getInstance();
    await p.remove('token');
    await p.remove('role');
    await p.remove('name');
    await p.remove('user_id');
    await p.remove('tutorial_pending');
    await p.remove('keep_session');
    keepSession = false;
    token = null;
    role = '';
    name = '';
    userId = null;
    tutorialPending = false;
    setTutorialSession(null);
    tokenNotifier.value = null;
  }

  static bool can(List<String> roles) => role == 'admin' || roles.contains(role);

  static String get roleLabel {
    switch (role) {
      case 'admin':
        return 'Administrador';
      case 'vendedor':
        return 'Vendedor';
      case 'cobrador':
        return 'Cobrador';
      case 'repartidor':
        return 'Repartidor';
      case 'bodega':
        return 'Bodega';
      default:
        return role.isEmpty ? 'Usuario' : role;
    }
  }
}

class Api {
  static Uri _uri(String path, [Map<String, String>? query]) {
    final clean = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$apiUrl/api$clean').replace(
      queryParameters: query == null || query.isEmpty ? null : query,
    );
  }

  static Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'X-License-Slot': 'mobile',
        if (Session.deviceCode != null && Session.deviceCode!.isNotEmpty)
          'X-Device-Code': Session.deviceCode!,
        if (Session.isLoggedIn) 'Authorization': 'Bearer ${Session.token}',
      };

  static Future<dynamic> _send(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
    Duration timeout = const Duration(seconds: 22),
  }) async {
    final uri = _uri(path, query);
    late http.Response res;
    try {
      switch (method) {
        case 'GET':
          res = await http.get(uri, headers: _headers).timeout(timeout);
          break;
        case 'POST':
          res = await http
              .post(uri, headers: _headers, body: body == null ? null : jsonEncode(body))
              .timeout(timeout);
          break;
        case 'PUT':
          res = await http
              .put(uri, headers: _headers, body: body == null ? null : jsonEncode(body))
              .timeout(timeout);
          break;
        default:
          throw ArgumentError('Método no soportado: $method');
      }
    } on SocketException {
      throw ApiException(0, 'No se pudo conectar al servidor.\nRevisa tu conexión y la URL configurada.');
    } on http.ClientException {
      throw ApiException(0, 'Sin conexión estable con el servidor.\nRevisa tu internet e intenta de nuevo.');
    } on TimeoutException {
      throw ApiException(0, 'El servidor tardó demasiado en responder.');
    }

    dynamic data;
    try {
      data = jsonDecode(utf8.decode(res.bodyBytes));
    } catch (_) {
      if (res.statusCode >= 400) {
        throw ApiException(res.statusCode, 'Error del servidor (${res.statusCode})');
      }
      return {'ok': true};
    }

    if (res.statusCode >= 400) {
      final message = data is Map ? (data['error'] ?? 'No se pudo completar') : 'No se pudo completar';
      if (res.statusCode == 401 && path != '/login') {
        await Session.clear();
      }
      throw ApiException(res.statusCode, '$message');
    }
    return data;
  }

  static Future<dynamic> get(
    String path, [
    Map<String, String>? query,
    Duration timeout = const Duration(seconds: 22),
  ]) =>
      _send('GET', path, query: query, timeout: timeout);
  static Future<dynamic> post(
    String path, [
    Map<String, dynamic>? body,
    Duration timeout = const Duration(seconds: 22),
  ]) =>
      _send('POST', path, body: body, timeout: timeout);
  static Future<dynamic> put(String path, [Map<String, dynamic>? body]) =>
      _send('PUT', path, body: body);

  static Future<List<Map<String, dynamic>>> getList(
    String path, [
    Map<String, String>? query,
  ]) async {
    final cacheKey = 'nova:offline_cache:$path:${jsonEncode(query ?? {})}';
    try {
      final res = await get(path, query);
      if (res is List) {
        final mapped = res
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        try {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(cacheKey, jsonEncode(mapped));
        } catch (_) {}
        return mapped;
      }
      return [];
    } on ApiException catch (e) {
      if (e.statusCode == 0) {
        try {
          final prefs = await SharedPreferences.getInstance();
          final cached = prefs.getString(cacheKey);
          if (cached != null && cached.isNotEmpty) {
            final decoded = jsonDecode(cached) as List<dynamic>;
            return decoded
                .whereType<Map>()
                .map((row) => Map<String, dynamic>.from(row))
                .toList();
          }
        } catch (_) {}
      }
      rethrow;
    }
  }

  static Future<Map<String, dynamic>> getMap(
    String path, [
    Map<String, String>? query,
  ]) async {
    final res = await get(path, query);
    if (res is Map) return Map<String, dynamic>.from(res);
    return {};
  }

  static Future<Map<String, dynamic>> postMap(
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final res = await post(path, body);
    if (res is Map) return Map<String, dynamic>.from(res);
    return {};
  }

  static Future<Map<String, dynamic>> postQueuedIfOffline(
    String path,
    Map<String, dynamic> body, {
    required String label,
  }) async {
    final idem = '${body['idempotency_key'] ?? 'mob_${DateTime.now().microsecondsSinceEpoch}'}';
    final payload = <String, dynamic>{...body, 'idempotency_key': idem};
    try {
      final res = await post(path, payload);
      return res is Map ? Map<String, dynamic>.from(res) : {'ok': true};
    } on ApiException catch (e) {
      if (e.statusCode == 0) {
        await OfflineQueue.enqueue(path: path, body: payload, label: label);
        return {'ok': true, 'queued': true, 'idempotency_key': idem};
      }
      rethrow;
    }
  }
}

String money(dynamic n) =>
    r'$' + (n is num ? n : num.tryParse('$n') ?? 0).toStringAsFixed(2);

String compactMoney(dynamic n) {
  final v = n is num ? n.toDouble() : num.tryParse('$n')?.toDouble() ?? 0;
  if (v >= 1000000) return '\$${(v / 1000000).toStringAsFixed(1)}M';
  if (v >= 1000) return '\$${(v / 1000).toStringAsFixed(1)}k';
  return money(v);
}

String cleanError(Object e) => '$e'.replaceFirst('Exception: ', '');

final GlobalKey<ScaffoldMessengerState> rootScaffoldMessengerKey =
    GlobalKey<ScaffoldMessengerState>();

void toast(BuildContext context, Object message, {bool error = false}) {
  final messenger = rootScaffoldMessengerKey.currentState ??
      (context.mounted ? ScaffoldMessenger.maybeOf(context) : null);
  if (messenger == null) return;
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(
          cleanError(message),
          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
        ),
        backgroundColor: error ? AppToastColors.error : AppToastColors.success,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        margin: const EdgeInsets.all(16),
      ),
    );
}

class AppToastColors {
  static const Color error = Color(0xFFB3261E);
  static const Color success = Color(0xFF2E6B43);
}

Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  String confirmLabel = 'Confirmar',
  bool danger = false,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          style: danger
              ? FilledButton.styleFrom(backgroundColor: AppToastColors.error)
              : null,
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result ?? false;
}

Future<String?> textPrompt(
  BuildContext context, {
  required String title,
  required String label,
  String hint = '',
  String confirmLabel = 'Aceptar',
  bool obscure = false,
  String? initial,
}) async {
  final controller = TextEditingController(text: initial);
  String? error;
  try {
    return await showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: Text(title),
          content: TextField(
            controller: controller,
            obscureText: obscure,
            autofocus: true,
            decoration: InputDecoration(
              labelText: label,
              hintText: hint,
              errorText: error,
              border: const OutlineInputBorder(),
            ),
            onChanged: (_) => setState(() => error = null),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () {
                if (controller.text.trim().isEmpty) {
                  setState(() => error = 'Este campo es obligatorio');
                  return;
                }
                Navigator.pop(ctx, controller.text.trim());
              },
              child: Text(confirmLabel),
            ),
          ],
        ),
      ),
    );
  } finally {
    controller.dispose();
  }
}

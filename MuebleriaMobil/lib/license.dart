import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

class LicensePlan {
  final String id;
  final String name;
  final int months;
  final int price;
  final int renewalPrice;
  final String renewalName;
  final String includes;
  final String renewalIncludes;
  final String detail;

  const LicensePlan({
    required this.id,
    required this.name,
    required this.months,
    required this.price,
    required this.renewalPrice,
    required this.renewalName,
    required this.includes,
    required this.renewalIncludes,
    required this.detail,
  });

  factory LicensePlan.fromJson(Map<String, dynamic> json) {
    final name = '${json['name'] ?? ''}';
    final price = (json['price'] as num?)?.toInt() ?? 0;
    final includes = '${json['includes'] ?? ''}';
    return LicensePlan(
      id: '${json['id'] ?? ''}',
      name: name,
      months: (json['months'] as num?)?.toInt() ?? 1,
      price: price,
      renewalPrice: (json['renewal_price'] as num?)?.toInt() ?? price,
      renewalName: '${json['renewal_name'] ?? name}',
      includes: includes,
      renewalIncludes: '${json['renewal_includes'] ?? includes}',
      detail: '${json['detail'] ?? ''}',
    );
  }
}

class LicenseState {
  final bool activated;
  final bool expired;
  final bool warning;
  final String? warningMessage;
  final int? daysRemaining;
  final String? expiresAt;
  final String deviceCode;
  final String deviceLabel;
  final String email;
  final String phone;
  final String whatsapp;
  final List<LicensePlan> plans;

  const LicenseState({
    required this.activated,
    required this.expired,
    required this.warning,
    this.warningMessage,
    this.daysRemaining,
    this.expiresAt,
    required this.deviceCode,
    this.deviceLabel = '',
    this.email = 'leijahector5@gmail.com',
    this.phone = '8674718298',
    this.whatsapp = '528674718298',
    this.plans = const [],
  });

  factory LicenseState.fromJson(Map<String, dynamic> json) {
    final contact = Map<String, dynamic>.from(json['contact'] as Map? ?? {});
    final rawPlans = json['plans'] as List? ?? [];
    return LicenseState(
      activated: json['activated'] == true,
      expired: json['expired'] == true,
      warning: json['warning'] == true,
      warningMessage: json['warning_message'] as String?,
      daysRemaining: (json['days_remaining'] as num?)?.toInt(),
      expiresAt: json['expires_at'] as String?,
      deviceCode: '${json['device_code'] ?? ''}',
      deviceLabel: '${json['device_label'] ?? ''}',
      email: '${contact['email'] ?? 'leijahector5@gmail.com'}',
      phone: '${contact['phone'] ?? '8674718298'}',
      whatsapp: '${contact['whatsapp'] ?? '528674718298'}',
      plans: rawPlans
          .whereType<Map>()
          .map((p) => LicensePlan.fromJson(Map<String, dynamic>.from(p)))
          .toList(),
    );
  }

  Map<String, dynamic> toCache() => {
        'activated': activated,
        'expired': expired,
        'warning': warning,
        'warning_message': warningMessage,
        'days_remaining': daysRemaining,
        'expires_at': expiresAt,
        'device_code': deviceCode,
        'device_label': deviceLabel,
        'contact': {'email': email, 'phone': phone, 'whatsapp': whatsapp},
        'plans': plans.map((p) => {
          'id': p.id,
          'name': p.name,
          'months': p.months,
          'price': p.price,
          'renewal_price': p.renewalPrice,
          'renewal_name': p.renewalName,
          'includes': p.includes,
          'renewal_includes': p.renewalIncludes,
          'detail': p.detail,
        }).toList(),
      };

  factory LicenseState.fromCache(String raw) => LicenseState.fromJson(jsonDecode(raw) as Map<String, dynamic>);

  bool get isExpiredByDate {
    if (expiresAt == null || expiresAt!.isEmpty) return false;
    final parsed = DateTime.tryParse(expiresAt!);
    if (parsed == null) return false;
    final today = DateTime.now();
    final dayOnly = DateTime(parsed.year, parsed.month, parsed.day);
    return dayOnly.isBefore(DateTime(today.year, today.month, today.day));
  }

  bool get needsActivation => !activated || expired || isExpiredByDate;
  bool get showWarning => activated && !needsActivation && (warning || (daysRemaining != null && daysRemaining! <= 7));

  String requestMessage([String? planName]) =>
      'Hola, quiero comprar una licencia de ${planName ?? 'Nova Furniture / Mobiko'}.\nCódigo de computadora: $deviceCode';
}

class LicenseService {
  static const String slot = 'mobile';
  static const String cacheKey = 'nova:license:mobile';
  static const String savedTokenKey = 'nova:license_token:mobile';
  static const String deviceCodeKey = 'nova:device_code';
  static const MethodChannel _deviceChannel = MethodChannel('nova_furniture/updater');
  static const int warningDays = 7;
  static const int maxUses = 2;
  static final RegExp _devicePattern = RegExp(r'^NF-[0-9A-F]{4}(-[0-9A-F]{4}){3}$');

  static Future<String> getStableDeviceCode() async {
    final p = await SharedPreferences.getInstance();
    final existing = p.getString(deviceCodeKey)?.trim().toUpperCase();
    if (existing != null && _devicePattern.hasMatch(existing)) {
      Session.deviceCode = existing;
      return existing;
    }
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      try {
        final nativeCode = (await _deviceChannel.invokeMethod<String>('getStableDeviceCode'))
            ?.trim()
            .toUpperCase();
        if (nativeCode != null && _devicePattern.hasMatch(nativeCode)) {
          await p.setString(deviceCodeKey, nativeCode);
          Session.deviceCode = nativeCode;
          return nativeCode;
        }
      } catch (_) {
        // Fallback determinista/aleatorio si el canal no responde en pruebas
      }
    }
    final rng = Random.secure();
    final hex = List.generate(16, (_) => rng.nextInt(16).toRadixString(16).toUpperCase()).join();
    final generated = 'NF-${hex.substring(0, 4)}-${hex.substring(4, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}';
    await p.setString(deviceCodeKey, generated);
    Session.deviceCode = generated;
    return generated;
  }

  static Future<String?> _readSavedToken() async {
    final p = await SharedPreferences.getInstance();
    final tok = p.getString(savedTokenKey)?.replaceAll(RegExp(r'\s+'), '');
    return (tok != null && tok.startsWith('NF1.')) ? tok : null;
  }

  static Future<void> _saveToken(String token) async {
    final cleaned = token.replaceAll(RegExp(r'\s+'), '');
    if (!cleaned.startsWith('NF1.')) return;
    final p = await SharedPreferences.getInstance();
    await p.setString(savedTokenKey, cleaned);
  }

  static Future<void> _clearSavedToken() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(savedTokenKey);
  }

  static Future<String?> _cachedRaw() async {
    final p = await SharedPreferences.getInstance();
    return p.getString(cacheKey);
  }

  static Future<LicenseState?> cached() async {
    final raw = await _cachedRaw();
    if (raw == null) return null;
    try {
      final state = LicenseState.fromCache(raw);
      return state.needsActivation ? null : state;
    } catch (_) {
      return null;
    }
  }

  static Future<void> _save(LicenseState state) async {
    final p = await SharedPreferences.getInstance();
    if (state.deviceCode.isNotEmpty && _devicePattern.hasMatch(state.deviceCode.trim().toUpperCase())) {
      await p.setString(deviceCodeKey, state.deviceCode.trim().toUpperCase());
    }
    if (state.needsActivation) {
      await p.remove(cacheKey);
    } else {
      await p.setString(cacheKey, jsonEncode(state.toCache()));
    }
  }

  static Future<LicenseState> fetchStatus() async {
    final code = await getStableDeviceCode();
    try {
      final data = await Api.get('/license/device', {'slot': slot, 'device_code': code}) as Map<String, dynamic>;
      final state = LicenseState.fromJson(data);
      if (state.needsActivation) {
        final saved = await _readSavedToken();
        if (saved != null) {
          try {
            return await activate(saved);
          } on ApiException catch (e) {
            final msg = e.message.toLowerCase();
            if (e.statusCode >= 400 && e.statusCode < 500 && (msg.contains('venc') || msg.contains('revoca'))) {
              await _clearSavedToken();
            }
          }
        }
      }
      await _save(state);
      return state;
    } on ApiException {
      final offline = await cached();
      if (offline != null) return offline;
      rethrow;
    }
  }

  static Future<LicenseState> activate(String token) async {
    final cleanedToken = token.replaceAll(RegExp(r'\s+'), '');
    final code = await getStableDeviceCode();
    dynamic rawData;
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        rawData = await Api.post(
          '/license/activate',
          {
            'token': cleanedToken,
            'slot': slot,
            'device_code': code,
          },
          const Duration(seconds: 35),
        );
        break;
      } on ApiException catch (e) {
        if (attempt == 0 && (e.statusCode == 0 || e.statusCode >= 502)) {
          await Future<void>.delayed(const Duration(milliseconds: 900));
          continue;
        }
        rethrow;
      }
    }
    var state = LicenseState.fromJson(Map<String, dynamic>.from(rawData as Map));
    if (state.needsActivation) {
      final confirmData = await Api.get(
        '/license/status',
        {'slot': slot, 'device_code': code},
        const Duration(seconds: 20),
      ) as Map<String, dynamic>;
      state = LicenseState.fromJson(confirmData);
    }
    if (!state.needsActivation) {
      await _saveToken(cleanedToken);
    }
    await _save(state);
    return state;
  }
}

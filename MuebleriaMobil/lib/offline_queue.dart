import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

class OfflineQueuedAction {
  final String id;
  final String path;
  final Map<String, dynamic> body;
  final String label;
  final String createdAt;

  OfflineQueuedAction({
    required this.id,
    required this.path,
    required this.body,
    required this.label,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'path': path,
        'body': body,
        'label': label,
        'createdAt': createdAt,
      };

  factory OfflineQueuedAction.fromJson(Map<String, dynamic> j) => OfflineQueuedAction(
        id: '${j['id'] ?? ''}',
        path: '${j['path'] ?? ''}',
        body: Map<String, dynamic>.from(j['body'] as Map? ?? {}),
        label: '${j['label'] ?? ''}',
        createdAt: '${j['createdAt'] ?? ''}',
      );
}

class OfflineQueue {
  static const _storageKey = 'nova:offline_queue_v1';
  static final ValueNotifier<int> countNotifier = ValueNotifier<int>(0);
  static bool _flushing = false;

  static Future<List<OfflineQueuedAction>> _readAll() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_storageKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw) as List<dynamic>;
      return decoded
          .whereType<Map>()
          .map((e) => OfflineQueuedAction.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> _saveAll(List<OfflineQueuedAction> items) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_storageKey, jsonEncode(items.map((e) => e.toJson()).toList()));
    countNotifier.value = items.length;
  }

  static Future<List<OfflineQueuedAction>> list() => _readAll();

  static Future<void> init() async {
    final items = await _readAll();
    countNotifier.value = items.length;
  }

  static Future<String> enqueue({
    required String path,
    required Map<String, dynamic> body,
    required String label,
  }) async {
    final items = await _readAll();
    final id = 'mob_${DateTime.now().microsecondsSinceEpoch}_${items.length}';
    final withKey = <String, dynamic>{
      ...body,
      if (!body.containsKey('idempotency_key')) 'idempotency_key': id,
    };
    items.add(OfflineQueuedAction(
      id: id,
      path: path,
      body: withKey,
      label: label,
      createdAt: DateTime.now().toIso8601String(),
    ));
    await _saveAll(items);
    return id;
  }

  static Future<int> flushAll() async {
    if (_flushing) return 0;
    _flushing = true;
    try {
      final items = await _readAll();
      if (items.isEmpty) return 0;
      final remaining = <OfflineQueuedAction>[];
      int sent = 0;
      bool networkStopped = false;
      for (final item in items) {
        if (networkStopped) {
          remaining.add(item);
          continue;
        }
        try {
          await Api.post(item.path, item.body);
          sent += 1;
        } on ApiException catch (e) {
          if (e.statusCode == 0) {
            networkStopped = true;
            remaining.add(item);
          }
          // 4xx ya procesado o inválido se descarta de la cola para no atascar el resto
        } catch (_) {
          networkStopped = true;
          remaining.add(item);
        }
      }
      await _saveAll(remaining);
      return sent;
    } finally {
      _flushing = false;
    }
  }
}

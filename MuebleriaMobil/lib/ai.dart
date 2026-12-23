import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'api.dart';
import 'models.dart';

class AIPart3D {
  final String kind;
  final String label;
  final List<double> position;
  final List<double> size;
  final List<double> rotation;
  final String colorHex;
  final String material;

  AIPart3D.fromJson(Map<String, dynamic> j)
      : kind = '${j['kind'] ?? 'box'}',
        label = '${j['label'] ?? ''}',
        position = _vec(j['position'], 3, 0),
        size = _vec(j['size'], 3, .3),
        rotation = _vec(j['rotation'], 3, 0),
        colorHex = '${j['color_hex'] ?? '#c8b8a2'}',
        material = '${j['material'] ?? 'fabric'}';

  static List<double> _vec(dynamic v, int len, double fallback) =>
      List<double>.generate(
        len,
        (i) => (v is List && i < v.length)
            ? (v[i] is num ? (v[i] as num).toDouble() : fallback)
            : fallback,
      );
}

class FurnitureSpec3D {
  final String shape3d;
  final String category;
  final String name;
  final int widthCm;
  final int heightCm;
  final int depthCm;
  final String colorHex;
  final String material;
  final double confidence;
  final String description;
  final List<String> notes;
  final List<AIPart3D> parts;

  FurnitureSpec3D.fromJson(Map<String, dynamic> j)
      : shape3d = '${j['shape_3d'] ?? 'sofa'}',
        category = '${j['category'] ?? 'sala'}',
        name = '${j['name'] ?? 'Mueble analizado'}',
        widthCm = (j['width_cm'] as num?)?.toInt() ?? 200,
        heightCm = (j['height_cm'] as num?)?.toInt() ?? 85,
        depthCm = (j['depth_cm'] as num?)?.toInt() ?? 90,
        colorHex = '${j['color_hex'] ?? '#c8b8a2'}',
        material = '${j['material'] ?? 'tela'}',
        confidence = (j['confidence'] as num?)?.toDouble() ?? 0.8,
        description = '${j['description'] ?? ''}',
        notes = (j['notes'] as List? ?? [])
            .map((e) => '$e')
            .where((e) => e.isNotEmpty)
            .toList(),
        parts = (j['parts'] as List? ?? [])
            .whereType<Map>()
            .map((e) => AIPart3D.fromJson(Map<String, dynamic>.from(e)))
            .toList();
}

class AIContent {
  final String title;
  final String description;
  final String whatsapp;
  final List<String> features;
  final String tips;

  AIContent.fromJson(Map<String, dynamic> j)
      : title = '${j['title'] ?? ''}',
        description = '${j['description'] ?? ''}',
        whatsapp = '${j['whatsapp'] ?? ''}',
        features = (j['features'] as List? ?? []).map((e) => '$e').toList(),
        tips = '${j['tips'] ?? ''}';
}

class AIService {
  static Future<FurnitureSpec3D> analyzePhoto(String dataUrl, {String? hint}) =>
      Api.post('/ai/analyze-photo', {
        'image_url': dataUrl,
        if (hint != null && hint.trim().isNotEmpty) 'name': hint.trim(),
      }).then((res) => FurnitureSpec3D.fromJson(asMap(res)));

  static Future<String> assistant(String question) async {
    final res = await Api.post('/ai/assistant', {'question': question});
    return '${asMap(res)['answer'] ?? ''}';
  }

  static Future<AIContent> describeProduct(Map<String, dynamic> product) async {
    final res = await Api.post('/ai/describe-product', product);
    return AIContent.fromJson(asMap(res));
  }

  static Future<Map<String, dynamic>> testConnection() async {
    final res = await Api.post('/ai/test', {});
    return asMap(res);
  }
}

Future<String> compressToDataUrl(Uint8List bytes, {int maxSide = 900}) async {
  final codec = await ui.instantiateImageCodec(bytes);
  final first = await codec.getNextFrame();
  final src = first.image;
  final w = src.width;
  final h = src.height;
  codec.dispose();

  final scale = maxSide / (w > h ? w : h);
  final targetW = scale < 1 ? (w * scale).round() : w;
  final targetH = scale < 1 ? (h * scale).round() : h;

  final resizedCodec = await ui.instantiateImageCodec(
    bytes,
    targetWidth: targetW,
    targetHeight: targetH,
  );
  final frame = await resizedCodec.getNextFrame();
  final data = await frame.image.toByteData(format: ui.ImageByteFormat.png);
  resizedCodec.dispose();
  if (data == null) throw Exception('No se pudo procesar la imagen');
  final outBytes = data.buffer.asUint8List();
  if (outBytes.length > 3000000 && maxSide > 560) {
    return compressToDataUrl(bytes, maxSide: 560);
  }
  return 'data:image/png;base64,${base64Encode(outBytes)}';
}

Color parseHex(String hex, Color fallback) {
  final clean = hex.replaceFirst('#', '').trim();
  if (clean.length != 6) return fallback;
  final value = int.tryParse('FF$clean', radix: 16);
  return value == null ? fallback : Color(value);
}

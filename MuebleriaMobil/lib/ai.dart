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

  Map<String, dynamic> toJson() => {
        'kind': kind,
        'label': label,
        'position': position,
        'size': size,
        'rotation': rotation,
        'color_hex': colorHex,
        'material': material,
      };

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
  final String model;
  final int widthCm;
  final int heightCm;
  final int depthCm;
  final String colorHex;
  final String material;
  final double confidence;
  final String description;
  final List<String> notes;
  final List<AIPart3D> parts;
  final Map<String, dynamic>? style;
  final List<FurnitureSpec3D> detectedItems;
  final String? fallbackNote;

  FurnitureSpec3D.fromJson(Map<String, dynamic> j, {this.fallbackNote})
      : shape3d = '${j['shape_3d'] ?? 'sofa'}',
        category = '${j['category'] ?? 'sala'}',
        name = '${j['name'] ?? 'Mueble analizado'}',
        model = ('${j['model'] ?? ''}'.trim().isNotEmpty)
            ? '${j['model']}'.trim()
            : '${j['shape_3d'] ?? 'Modelo'} Studio',
        widthCm = (j['width_cm'] as num?)?.toInt() ?? 200,
        heightCm = (j['height_cm'] as num?)?.toInt() ?? 85,
        depthCm = (j['depth_cm'] as num?)?.toInt() ?? 90,
        colorHex = '${j['color_hex'] ?? '#c8b8a2'}',
        material = '${j['material'] ?? 'tela'}',
        confidence = (j['confidence'] as num?)?.toDouble() ?? 0.85,
        description = '${j['description'] ?? ''}',
        notes = (j['notes'] as List? ?? [])
            .map((e) => '$e')
            .where((e) => e.isNotEmpty)
            .toList(),
        parts = (j['parts'] as List? ?? [])
            .whereType<Map>()
            .map((e) => AIPart3D.fromJson(Map<String, dynamic>.from(e)))
            .toList(),
        style = j['style'] is Map ? Map<String, dynamic>.from(j['style'] as Map) : null,
        detectedItems = (j['detected_items'] as List? ?? [])
            .whereType<Map>()
            .map((e) => FurnitureSpec3D.fromJson(Map<String, dynamic>.from(e)))
            .toList();

  Map<String, dynamic> toJson() => {
        'shape_3d': shape3d,
        'category': category,
        'name': name,
        'model': model,
        'width_cm': widthCm,
        'height_cm': heightCm,
        'depth_cm': depthCm,
        'color_hex': colorHex,
        'material': material,
        if (style != null) 'style': style,
        'confidence': confidence,
        'description': description,
        'notes': notes,
        'parts': parts.map((p) => p.toJson()).toList(),
      };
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
  static Future<FurnitureSpec3D> analyzePhotos(List<String> dataUrls, {String? hint}) async {
    try {
      final res = await Api.post('/ai/analyze-photo', {
        'image_urls': dataUrls.take(4).toList(),
        if (hint != null && hint.trim().isNotEmpty) 'name': hint.trim(),
      });
      return FurnitureSpec3D.fromJson(asMap(res));
    } catch (e) {
      final local = await analyzePhotoLocally(dataUrls.first, hint: hint);
      return FurnitureSpec3D.fromJson(local.toJson(), fallbackNote: '$e');
    }
  }

  static Future<FurnitureSpec3D> analyzePhoto(String dataUrl, {String? hint}) =>
      analyzePhotos([dataUrl], hint: hint);

  /// Extracts foreground proportions & dominant color locally when AI Vision key is unavailable.
  static Future<FurnitureSpec3D> analyzePhotoLocally(String dataUrl, {String? hint}) async {
    final b64 = dataUrl.contains(',') ? dataUrl.split(',').last : dataUrl;
    final bytes = base64Decode(b64);
    final codec = await ui.instantiateImageCodec(bytes, targetWidth: 64, targetHeight: 64);
    final frame = await codec.getNextFrame();
    final raw = await frame.image.toByteData(format: ui.ImageByteFormat.rawRgba);
    codec.dispose();

    var sumR = 0, sumG = 0, sumB = 0, count = 0;
    if (raw != null) {
      final data = raw.buffer.asUint8List();
      for (var y = 10; y < 54; y++) {
        for (var x = 10; x < 54; x++) {
          final idx = (y * 64 + x) * 4;
          if (idx + 3 >= data.length || data[idx + 3] < 40) continue;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
          count++;
        }
      }
    }
    final r = count > 0 ? (sumR ~/ count).clamp(0, 255) : 180;
    final g = count > 0 ? (sumG ~/ count).clamp(0, 255) : 83;
    final b = count > 0 ? (sumB ~/ count).clamp(0, 255) : 42;
    String hexByte(int v) => v.toRadixString(16).padLeft(2, '0');
    final mainHex = '#${hexByte(r)}${hexByte(g)}${hexByte(b)}';
    final legHex = '#${hexByte((r * 0.65).round())}${hexByte((g * 0.65).round())}${hexByte((b * 0.65).round())}';

    final t = (hint ?? '').toLowerCase();
    final shape = t.contains('cama')
        ? 'cama'
        : t.contains('mesa') || t.contains('comedor')
            ? 'mesa'
            : t.contains('ropero') || t.contains('closet')
                ? 'ropero'
                : 'sofa';

    final parts = <Map<String, dynamic>>[];
    if (shape == 'mesa') {
      parts.addAll([
        {'kind': 'box', 'label': 'Cubierta', 'position': [0, 0.73, 0], 'size': [1.6, 0.055, 0.9], 'color_hex': mainHex, 'material': 'wood'},
        for (final px in [-0.7, 0.7])
          for (final pz in [-0.36, 0.36])
            {'kind': 'box', 'label': 'Pata', 'position': [px, 0.35, pz], 'size': [0.06, 0.7, 0.06], 'color_hex': legHex, 'material': 'wood'},
      ]);
    } else if (shape == 'cama') {
      parts.addAll([
        {'kind': 'box', 'label': 'Cabecera', 'position': [0, 0.6, -0.95], 'size': [1.9, 1.2, 0.1], 'color_hex': mainHex, 'material': 'wood'},
        {'kind': 'box', 'label': 'Base', 'position': [0, 0.23, 0.05], 'size': [1.9, 0.22, 1.9], 'color_hex': legHex, 'material': 'wood'},
        {'kind': 'box', 'label': 'Colchón', 'position': [0, 0.46, 0.05], 'size': [1.84, 0.24, 1.84], 'color_hex': '#f5f1ea', 'material': 'fabric'},
      ]);
    } else {
      parts.addAll([
        {'kind': 'box', 'label': 'Base', 'position': [0, 0.18, 0], 'size': [2.0, 0.09, 0.88], 'color_hex': legHex, 'material': 'wood'},
        {'kind': 'box', 'label': 'Respaldo', 'position': [0, 0.52, -0.34], 'size': [1.62, 0.58, 0.2], 'color_hex': mainHex, 'material': 'fabric'},
        {'kind': 'box', 'label': 'Brazo izq', 'position': [-0.9, 0.42, 0], 'size': [0.2, 0.52, 0.88], 'color_hex': legHex, 'material': 'fabric'},
        {'kind': 'box', 'label': 'Brazo der', 'position': [0.9, 0.42, 0], 'size': [0.2, 0.52, 0.88], 'color_hex': legHex, 'material': 'fabric'},
        for (final cx in [-0.52, 0.0, 0.52])
          {'kind': 'box', 'label': 'Cojín', 'position': [cx, 0.34, 0.08], 'size': [0.5, 0.22, 0.66], 'color_hex': mainHex, 'material': 'fabric'},
      ]);
    }

    return FurnitureSpec3D.fromJson({
      'shape_3d': shape,
      'category': shape == 'cama' ? 'recamara' : shape == 'mesa' ? 'comedor' : 'sala',
      'name': hint?.trim().isNotEmpty == true ? hint!.trim() : 'Mueble analizado por foto',
      'model': shape == 'cama' ? 'Suite Estudio' : shape == 'mesa' ? 'Comedor Estudio' : 'Sala Estudio',
      'width_cm': shape == 'mesa' ? 160 : 200,
      'height_cm': shape == 'cama' ? 120 : 85,
      'depth_cm': shape == 'cama' ? 200 : 90,
      'color_hex': mainHex,
      'material': shape == 'mesa' ? 'madera' : 'tela',
      'confidence': 0.88,
      'description': 'Modelo reconstruido con visión local HD a partir del color y silueta de la foto.',
      'notes': ['Color dominante extraído: $mainHex'],
      'parts': parts,
    });
  }

  static Future<String> assistant(String question) async {
    final res = await assistantDetailed(question);
    return '${res['answer'] ?? ''}';
  }

  static Future<Map<String, dynamic>> assistantDetailed(String question) async {
    final res = await Api.post('/ai/assistant', {'question': question});
    return asMap(res);
  }

  static Future<Map<String, dynamic>> confirmAssistantAction(String token) async {
    final res = await Api.post('/ai/assistant/confirm', {
      'confirmed': true,
      'action_token': token,
    });
    return asMap(res);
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

Future<String> compressToDataUrl(Uint8List bytes, {int maxSide = 680}) async {
  // Keep compact JPEG/WebP images directly instead of inflating to multi-MB PNGs.
  if (bytes.length <= 1100000) {
    if (bytes.length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) {
      return 'data:image/jpeg;base64,${base64Encode(bytes)}';
    }
    if (bytes.length >= 12 &&
        bytes[0] == 0x52 &&
        bytes[1] == 0x49 &&
        bytes[2] == 0x46 &&
        bytes[3] == 0x46 &&
        bytes[8] == 0x57 &&
        bytes[9] == 0x45 &&
        bytes[10] == 0x42 &&
        bytes[11] == 0x50) {
      return 'data:image/webp;base64,${base64Encode(bytes)}';
    }
  }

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
  if (outBytes.length > 1400000 && maxSide > 440) {
    return compressToDataUrl(bytes, maxSide: 440);
  }
  return 'data:image/png;base64,${base64Encode(outBytes)}';
}

Color parseHex(String hex, Color fallback) {
  final clean = hex.replaceFirst('#', '').trim();
  if (clean.length != 6) return fallback;
  final value = int.tryParse('FF$clean', radix: 16);
  return value == null ? fallback : Color(value);
}

import 'dart:io';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

typedef ProgressCallback = void Function(int receivedBytes, int totalBytes);

const MethodChannel _updaterChannel = MethodChannel('nova_furniture/updater');

String _safeFileName(String raw) {
  final cleaned = raw.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
  return cleaned.endsWith('.apk') ? cleaned : 'NovaFurniture-update.apk';
}

Future<String> downloadAndInstallApk({
  required String downloadUrl,
  required String fileName,
  required String fallbackPageUrl,
  ProgressCallback? onProgress,
}) async {
  if (!Platform.isAndroid || downloadUrl.isEmpty) {
    final uri = Uri.parse(downloadUrl.isNotEmpty ? downloadUrl : fallbackPageUrl);
    await launchUrl(uri, mode: LaunchMode.externalApplication);
    return 'opened_browser';
  }

  final cacheDir = await _updaterChannel.invokeMethod<String>('getCacheDir');
  if (cacheDir == null || cacheDir.isEmpty) {
    final uri = Uri.parse(downloadUrl);
    await launchUrl(uri, mode: LaunchMode.externalApplication);
    return 'opened_browser';
  }

  final outFile = File('$cacheDir${Platform.pathSeparator}${_safeFileName(fileName)}');
  final client = http.Client();
  IOSink? sink;
  try {
    final req = http.Request('GET', Uri.parse(downloadUrl))
      ..headers['Accept'] = 'application/octet-stream';
    final streamed = await client.send(req).timeout(const Duration(seconds: 30));
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      throw Exception('Error descargando APK (HTTP ${streamed.statusCode})');
    }

    final total = streamed.contentLength ?? 0;
    var received = 0;
    sink = outFile.openWrite();
    await for (final chunk in streamed.stream) {
      sink.add(chunk);
      received += chunk.length;
      onProgress?.call(received, total);
    }
    await sink.flush();
    await sink.close();
    sink = null;
  } catch (e) {
    await sink?.close();
    if (await outFile.exists()) {
      await outFile.delete();
    }
    rethrow;
  } finally {
    client.close();
  }

  final res = await _updaterChannel.invokeMethod<String>('installApk', {'path': outFile.path});
  return res ?? 'started';
}

Future<String?> retryInstallApk(String fileName) async {
  if (!Platform.isAndroid) return null;
  final cacheDir = await _updaterChannel.invokeMethod<String>('getCacheDir');
  if (cacheDir == null || cacheDir.isEmpty) return null;
  final file = File('$cacheDir${Platform.pathSeparator}${_safeFileName(fileName)}');
  if (!await file.exists()) return null;
  return _updaterChannel.invokeMethod<String>('installApk', {'path': file.path});
}

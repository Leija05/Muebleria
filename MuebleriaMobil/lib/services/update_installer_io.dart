import 'dart:io';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

typedef ProgressCallback = void Function(int receivedBytes, int totalBytes);

class CancelToken {
  bool cancelled = false;
  void Function()? onCancel;
  void cancel() {
    cancelled = true;
    onCancel?.call();
  }
}

const MethodChannel _updaterChannel = MethodChannel('nova_furniture/updater');

String _safeFileName(String raw) {
  final cleaned = raw.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
  return cleaned.endsWith('.apk') ? cleaned : 'NovaFurniture-update.apk';
}

Future<void> _cleanOldApks(Directory dir, String keepName) async {
  try {
    if (!await dir.exists()) return;
    await for (final entity in dir.list()) {
      if (entity is File && entity.path.toLowerCase().endsWith('.apk')) {
        if (!entity.path.endsWith(keepName)) {
          await entity.delete();
        }
      }
    }
  } catch (_) {}
}

Future<String> downloadAndInstallApk({
  required String downloadUrl,
  required String fileName,
  required String fallbackPageUrl,
  ProgressCallback? onProgress,
  CancelToken? cancelToken,
}) async {
  if (!Platform.isAndroid || downloadUrl.isEmpty) {
    final target = downloadUrl.isNotEmpty ? downloadUrl : fallbackPageUrl;
    if (target.isEmpty) return 'unavailable';
    await launchUrl(Uri.parse(target), mode: LaunchMode.externalApplication);
    return 'opened_browser';
  }

  final cacheDir = await _updaterChannel.invokeMethod<String>('getCacheDir');
  if (cacheDir == null || cacheDir.isEmpty) {
    await launchUrl(Uri.parse(downloadUrl), mode: LaunchMode.externalApplication);
    return 'opened_browser';
  }

  final safeName = _safeFileName(fileName);
  await _cleanOldApks(Directory(cacheDir), safeName);
  final outFile = File('$cacheDir${Platform.pathSeparator}$safeName');
  final client = http.Client();
  cancelToken?.onCancel = () {
    try {
      client.close();
    } catch (_) {}
  };
  IOSink? sink;
  try {
    if (cancelToken?.cancelled == true) return 'cancelled';
    final req = http.Request('GET', Uri.parse(downloadUrl))
      ..headers['Accept'] = 'application/octet-stream';
    final streamed = await client.send(req).timeout(const Duration(seconds: 30));
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      throw Exception('Error al descargar la actualización (HTTP ${streamed.statusCode})');
    }

    final total = streamed.contentLength ?? 0;
    var received = 0;
    sink = outFile.openWrite();
    await for (final chunk in streamed.stream) {
      if (cancelToken?.cancelled == true) {
        throw Exception('CANCELLED');
      }
      sink.add(chunk);
      received += chunk.length;
      onProgress?.call(received, total);
    }
    await sink.flush();
    await sink.close();
    sink = null;

    if (cancelToken?.cancelled == true) {
      if (await outFile.exists()) await outFile.delete();
      return 'cancelled';
    }
    if (await outFile.length() < 102400) {
      throw Exception('El paquete descargado está incompleto.');
    }
  } catch (e) {
    await sink?.close();
    if (await outFile.exists()) {
      await outFile.delete();
    }
    if (cancelToken?.cancelled == true || '$e'.contains('CANCELLED')) {
      return 'cancelled';
    }
    rethrow;
  } finally {
    try {
      client.close();
    } catch (_) {}
  }

  if (cancelToken?.cancelled == true) return 'cancelled';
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

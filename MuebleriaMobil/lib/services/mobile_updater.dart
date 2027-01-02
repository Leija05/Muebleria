import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

import 'update_installer_stub.dart'
    if (dart.library.io) 'update_installer_io.dart' as installer;

const String githubRepo = 'Leija05/Muebleria';
const String _envAppVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');
const MethodChannel _updaterChannel = MethodChannel('nova_furniture/updater');

class ApkUpdateInfo {
  final bool hasUpdate;
  final String currentVersion;
  final String latestVersion;
  final String releaseTitle;
  final String releaseNotes;
  final String releaseUrl;
  final String apkDownloadUrl;
  final String apkFileName;
  final int apkSizeBytes;

  const ApkUpdateInfo({
    required this.hasUpdate,
    required this.currentVersion,
    required this.latestVersion,
    required this.releaseTitle,
    required this.releaseNotes,
    required this.releaseUrl,
    required this.apkDownloadUrl,
    required this.apkFileName,
    required this.apkSizeBytes,
  });

  String get sizeLabel {
    if (apkSizeBytes <= 0) return '';
    final mb = apkSizeBytes / (1024 * 1024);
    return '${mb.toStringAsFixed(1)} MB';
  }
}

class MobileUpdater {
  static String? _cachedVersion;
  static bool startupCheckAttempted = false;

  static Future<String> getCurrentVersion() async {
    if (_cachedVersion != null && _cachedVersion!.isNotEmpty) {
      return _cachedVersion!;
    }
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      try {
        final info = await _updaterChannel.invokeMapMethod<String, dynamic>('getVersion');
        final ver = '${info?['version'] ?? ''}'.trim();
        if (ver.isNotEmpty) {
          _cachedVersion = ver;
          return ver;
        }
      } catch (_) {
        // Fallback al valor de compilación
      }
    }
    _cachedVersion = _envAppVersion;
    return _envAppVersion;
  }

  static int compareSemver(String a, String b) {
    final pa = _parseVersionParts(a);
    final pb = _parseVersionParts(b);
    for (var i = 0; i < 3; i++) {
      if (pa[i] != pb[i]) return pa[i].compareTo(pb[i]);
    }
    return 0;
  }

  static List<int> _parseVersionParts(String raw) {
    final match = RegExp(r'(\d+)\.(\d+)\.(\d+)').firstMatch(raw);
    if (match != null) {
      return [
        int.tryParse(match.group(1) ?? '0') ?? 0,
        int.tryParse(match.group(2) ?? '0') ?? 0,
        int.tryParse(match.group(3) ?? '0') ?? 0,
      ];
    }
    final cleaned = raw.replaceFirst(RegExp(r'^(mobile-)?v', caseSensitive: false), '');
    final parts = cleaned.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    return [
      parts.isNotEmpty ? parts[0] : 0,
      parts.length > 1 ? parts[1] : 0,
      parts.length > 2 ? parts[2] : 0,
    ];
  }

  /// Extrae la versión de un release que contiene APK:
  /// prioriza el tag `mobile-vX.Y.Z`, luego el nombre del archivo `.apk`
  /// (p. ej. `NovaFurniture-Mobile-v1.2.0.apk`) y finalmente `tag_name`.
  static String? extractVersionForApkRelease(String tagName, String apkFileName) {
    final mobileTag = RegExp(r'^mobile-v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(tagName.trim());
    if (mobileTag != null) return mobileTag.group(1);

    final apkVer = RegExp(r'v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(apkFileName.trim());
    if (apkVer != null) return apkVer.group(1);

    final genericTag = RegExp(r'v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(tagName.trim());
    return genericTag?.group(1);
  }

  /// Busca entre los releases publicados el más reciente que incluya un artefacto `.apk`.
  /// Ignora automáticamente releases exclusivos de escritorio (`.exe` / `latest.yml`).
  static ApkUpdateInfo? extractApkUpdateFromReleases(
    List<dynamic> releases,
    String currentVersion,
  ) {
    ApkUpdateInfo? best;

    for (final rawRelease in releases) {
      if (rawRelease is! Map) continue;
      if (rawRelease['draft'] == true) continue;

      final assetsRaw = rawRelease['assets'];
      if (assetsRaw is! List) continue;

      Map<dynamic, dynamic>? apkAsset;
      for (final a in assetsRaw) {
        if (a is! Map) continue;
        final name = '${a['name'] ?? ''}'.toLowerCase();
        if (name.endsWith('.apk') && '${a['browser_download_url'] ?? ''}'.isNotEmpty) {
          apkAsset = a;
          break;
        }
      }
      if (apkAsset == null) continue;

      final tagName = '${rawRelease['tag_name'] ?? ''}';
      final assetName = '${apkAsset['name'] ?? ''}';
      final resolvedVersion = extractVersionForApkRelease(tagName, assetName) ?? currentVersion;

      final candidate = ApkUpdateInfo(
        hasUpdate: compareSemver(resolvedVersion, currentVersion) > 0,
        currentVersion: currentVersion,
        latestVersion: resolvedVersion,
        releaseTitle: '${rawRelease['name'] ?? 'Nova Furniture Móvil v$resolvedVersion'}',
        releaseNotes: '${rawRelease['body'] ?? ''}'.trim(),
        releaseUrl: '${rawRelease['html_url'] ?? 'https://github.com/$githubRepo/releases'}',
        apkDownloadUrl: '${apkAsset['browser_download_url'] ?? ''}',
        apkFileName: assetName,
        apkSizeBytes: (apkAsset['size'] as num?)?.toInt() ?? 0,
      );

      if (best == null || compareSemver(candidate.latestVersion, best.latestVersion) > 0) {
        best = candidate;
      }
    }

    return best;
  }

  static Future<ApkUpdateInfo> checkForApkUpdate() async {
    final currentVersion = await getCurrentVersion();
    final res = await http
        .get(
          Uri.parse('https://api.github.com/repos/$githubRepo/releases?per_page=20'),
          headers: const {'Accept': 'application/vnd.github+json'},
        )
        .timeout(const Duration(seconds: 9));

    if (res.statusCode == 404) {
      return ApkUpdateInfo(
        hasUpdate: false,
        currentVersion: currentVersion,
        latestVersion: currentVersion,
        releaseTitle: 'Nova Furniture v$currentVersion',
        releaseNotes: 'Sin versiones APK publicadas aún en GitHub.',
        releaseUrl: 'https://github.com/$githubRepo/releases',
        apkDownloadUrl: '',
        apkFileName: '',
        apkSizeBytes: 0,
      );
    }
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Error consultando releases (HTTP ${res.statusCode})');
    }

    final decoded = jsonDecode(res.body);
    final list = decoded is List ? decoded : <dynamic>[];
    final found = extractApkUpdateFromReleases(list, currentVersion);
    if (found == null) {
      return ApkUpdateInfo(
        hasUpdate: false,
        currentVersion: currentVersion,
        latestVersion: currentVersion,
        releaseTitle: 'Nova Furniture v$currentVersion',
        releaseNotes: 'Tu app está al día (los releases solo de escritorio no requieren actualización móvil).',
        releaseUrl: 'https://github.com/$githubRepo/releases',
        apkDownloadUrl: '',
        apkFileName: '',
        apkSizeBytes: 0,
      );
    }
    return found;
  }

  static Future<String> downloadAndInstall({
    required ApkUpdateInfo info,
    installer.ProgressCallback? onProgress,
  }) =>
      installer.downloadAndInstallApk(
        downloadUrl: info.apkDownloadUrl,
        fileName: info.apkFileName,
        fallbackPageUrl: info.releaseUrl,
        onProgress: onProgress,
      );

  static Future<String?> retryInstall(String fileName) =>
      installer.retryInstallApk(fileName);
}

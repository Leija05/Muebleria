import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'update_installer_stub.dart'
    if (dart.library.io) 'update_installer_io.dart' as installer;

const String _releaseOwner = 'Leija05';
const String _releaseRepo = 'Muebleria';
const String _envAppVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');
const MethodChannel _updaterChannel = MethodChannel('nova_furniture/updater');
const String _kDismissedUpdateKey = 'nf_dismissed_update_version';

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

  static Uri _releasesFeedUri() =>
      Uri.https('api.github.com', '/repos/$_releaseOwner/$_releaseRepo/releases', {'per_page': '20'});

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

  static Future<void> dismissUpdateVersion(String version) async {
    final clean = version.trim();
    if (clean.isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kDismissedUpdateKey, clean);
  }

  static Future<void> clearDismissedVersion() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kDismissedUpdateKey);
  }

  static Future<bool> isVersionDismissed(String latestVersion) async {
    final prefs = await SharedPreferences.getInstance();
    final dismissed = prefs.getString(_kDismissedUpdateKey);
    if (dismissed == null || dismissed.isEmpty) return false;
    return compareSemver(latestVersion, dismissed) <= 0;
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

  /// Extrae la versión de una publicación móvil que incluya paquete APK:
  /// prioriza el identificador móvil `mobile-vX.Y.Z` y el nombre del archivo `.apk`.
  static String? extractVersionForApkRelease(String tagName, String apkFileName) {
    final mobileTag = RegExp(r'^mobile-v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(tagName.trim());
    if (mobileTag != null) return mobileTag.group(1);

    final apkVer = RegExp(r'v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(apkFileName.trim());
    if (apkVer != null) return apkVer.group(1);

    final genericTag = RegExp(r'v?(\d+\.\d+\.\d+)', caseSensitive: false).firstMatch(tagName.trim());
    return genericTag?.group(1);
  }

  /// Busca entre las publicaciones oficiales la más reciente que incluya un instalador `.apk` válido.
  static ApkUpdateInfo? extractApkUpdateFromReleases(
    List<dynamic> releases,
    String currentVersion,
  ) {
    ApkUpdateInfo? best;

    for (final rawRelease in releases) {
      if (rawRelease is! Map) continue;
      if (rawRelease['draft'] == true || rawRelease['prerelease'] == true) continue;

      final assetsRaw = rawRelease['assets'];
      if (assetsRaw is! List) continue;

      Map<dynamic, dynamic>? apkAsset;
      for (final a in assetsRaw) {
        if (a is! Map) continue;
        final name = '${a['name'] ?? ''}'.toLowerCase();
        final url = '${a['browser_download_url'] ?? ''}';
        if (name.endsWith('.apk') && url.startsWith('https://')) {
          apkAsset = a;
          break;
        }
      }
      if (apkAsset == null) continue;

      final tagName = '${rawRelease['tag_name'] ?? ''}';
      final assetName = '${apkAsset['name'] ?? ''}';
      final resolvedVersion = extractVersionForApkRelease(tagName, assetName) ?? currentVersion;
      final rawNotes = '${rawRelease['body'] ?? ''}'.trim();

      final candidate = ApkUpdateInfo(
        hasUpdate: compareSemver(resolvedVersion, currentVersion) > 0,
        currentVersion: currentVersion,
        latestVersion: resolvedVersion,
        releaseTitle: '${rawRelease['name'] ?? 'Nova Furniture Móvil v$resolvedVersion'}',
        releaseNotes: rawNotes.isNotEmpty
            ? rawNotes
            : 'Actualización móvil v$resolvedVersion lista para instalar.',
        releaseUrl: '${apkAsset['browser_download_url'] ?? ''}',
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

  static ApkUpdateInfo upToDateFallback(String currentVersion, {String? notes}) => ApkUpdateInfo(
        hasUpdate: false,
        currentVersion: currentVersion,
        latestVersion: currentVersion,
        releaseTitle: 'Nova Furniture v$currentVersion',
        releaseNotes: notes ?? 'Tu aplicación móvil ya cuenta con la versión más reciente disponible.',
        releaseUrl: '',
        apkDownloadUrl: '',
        apkFileName: '',
        apkSizeBytes: 0,
      );

  static Future<ApkUpdateInfo> checkForApkUpdate() async {
    final currentVersion = await getCurrentVersion();
    final res = await http
        .get(
          _releasesFeedUri(),
          headers: const {'Accept': 'application/vnd.github+json'},
        )
        .timeout(const Duration(seconds: 9));

    if (res.statusCode == 404) {
      return upToDateFallback(
        currentVersion,
        notes: 'No hay versiones móviles nuevas disponibles por el momento.',
      );
    }
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('No se pudo verificar si hay actualizaciones (HTTP ${res.statusCode}).');
    }

    final decoded = jsonDecode(res.body);
    final list = decoded is List ? decoded : <dynamic>[];
    final found = extractApkUpdateFromReleases(list, currentVersion);
    return found ?? upToDateFallback(currentVersion);
  }

  static Future<String> downloadAndInstall({
    required ApkUpdateInfo info,
    installer.ProgressCallback? onProgress,
    installer.CancelToken? cancelToken,
  }) =>
      installer.downloadAndInstallApk(
        downloadUrl: info.apkDownloadUrl,
        fileName: info.apkFileName,
        fallbackPageUrl: info.apkDownloadUrl,
        onProgress: onProgress,
        cancelToken: cancelToken,
      );

  static installer.CancelToken createCancelToken() => installer.CancelToken();

  static Future<String?> retryInstall(String fileName) =>
      installer.retryInstallApk(fileName);
}

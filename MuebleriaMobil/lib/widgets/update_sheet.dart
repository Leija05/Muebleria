import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/mobile_updater.dart';
import '../services/update_installer_stub.dart'
    if (dart.library.io) '../services/update_installer_io.dart' show CancelToken;
import 'nova_logo.dart';

Future<void> showUpdateCenterSheet(
  BuildContext context, {
  bool previewAvailable = false,
  ApkUpdateInfo? initialUpdate,
  bool autoStartDownload = false,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    isDismissible: !autoStartDownload,
    backgroundColor: Colors.transparent,
    builder: (_) => _UpdateCenterSheet(
      previewAvailable: previewAvailable,
      initialUpdate: initialUpdate,
      autoStartDownload: autoStartDownload,
    ),
  );
}

class _UpdateCenterSheet extends StatefulWidget {
  final bool previewAvailable;
  final ApkUpdateInfo? initialUpdate;
  final bool autoStartDownload;

  const _UpdateCenterSheet({
    required this.previewAvailable,
    this.initialUpdate,
    this.autoStartDownload = false,
  });

  @override
  State<_UpdateCenterSheet> createState() => _UpdateCenterSheetState();
}

class _UpdateCenterSheetState extends State<_UpdateCenterSheet>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _pulseCtrl;

  String _status = 'checking'; // checking | available | downloading | permission_required | up-to-date | error
  String _currentVersion = '1.0.0';
  ApkUpdateInfo? _info;
  double _progress = 0;
  int _receivedBytes = 0;
  int _totalBytes = 0;
  String? _errorMsg;
  CancelToken? _cancelToken;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    )..repeat();
    _bootstrap();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Al volver de Ajustes tras otorgar "Instalar apps desconocidas", lanza el instalador automáticamente.
    if (state == AppLifecycleState.resumed && _status == 'permission_required' && _info != null) {
      _retryAfterPermission();
    }
  }

  Future<void> _retryAfterPermission() async {
    final info = _info;
    if (info == null || kIsWeb) return;
    try {
      final res = await MobileUpdater.retryInstall(info.apkFileName);
      if (!mounted) return;
      if (res == 'started') {
        setState(() {
          _status = 'available';
          _errorMsg = null;
        });
      }
    } catch (_) {}
  }

  Future<void> _bootstrap() async {
    final ver = await MobileUpdater.getCurrentVersion();
    if (!mounted) return;
    setState(() => _currentVersion = ver);

    if (widget.initialUpdate != null) {
      final initial = widget.initialUpdate!;
      setState(() {
        _info = initial;
        _status = initial.hasUpdate ? 'available' : 'up-to-date';
      });
      if (widget.autoStartDownload &&
          initial.hasUpdate &&
          initial.apkDownloadUrl.isNotEmpty &&
          !kIsWeb) {
        await _startInstall();
      }
      return;
    }

    await _checkUpdates();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _cancelToken?.cancel();
    _pulseCtrl.dispose();
    super.dispose();
  }

  Future<void> _checkUpdates() async {
    if (widget.previewAvailable) {
      setState(() => _status = 'checking');
      await Future<void>.delayed(const Duration(milliseconds: 650));
      if (!mounted) return;
      setState(() {
        _status = 'available';
        _info = ApkUpdateInfo(
          hasUpdate: true,
          currentVersion: _currentVersion,
          latestVersion: '2.1.0',
          releaseTitle: 'Nova Furniture Móvil v2.1.0',
          releaseNotes:
              '• Descarga e instalación directa en tu dispositivo\n'
              '• Visor 3D interactivo con zoom táctil\n'
              '• Mejoras visuales en modo claro y oscuro',
          releaseUrl: '',
          apkDownloadUrl: '',
          apkFileName: 'NovaFurniture-Mobile-v2.1.0.apk',
          apkSizeBytes: 24500000,
        );
      });
      return;
    }

    setState(() {
      _status = 'checking';
      _errorMsg = null;
    });

    try {
      final result = await MobileUpdater.checkForApkUpdate();
      if (!mounted) return;
      setState(() {
        _currentVersion = result.currentVersion;
        _info = result;
        _status = result.hasUpdate ? 'available' : 'up-to-date';
      });
      if (widget.autoStartDownload &&
          result.hasUpdate &&
          result.apkDownloadUrl.isNotEmpty &&
          !kIsWeb) {
        await _startInstall();
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _status = 'error';
        _errorMsg = 'No se pudo consultar si hay actualizaciones. Verifica tu conexión a internet.';
      });
    }
  }

  Future<void> _dismissForLater() async {
    _cancelToken?.cancel();
    final latest = _info?.latestVersion;
    if (latest != null && latest.isNotEmpty) {
      await MobileUpdater.dismissUpdateVersion(latest);
    }
    if (mounted) Navigator.pop(context);
  }

  Future<void> _startInstall() async {
    final info = _info;
    if (info == null || info.apkDownloadUrl.isEmpty) return;

    if (kIsWeb) {
      await launchUrl(Uri.parse(info.apkDownloadUrl), mode: LaunchMode.externalApplication);
      return;
    }

    if (_status == 'permission_required') {
      try {
        final retryRes = await MobileUpdater.retryInstall(info.apkFileName);
        if (!mounted) return;
        if (retryRes == 'started') {
          setState(() => _status = 'available');
          return;
        }
        if (retryRes == 'permission_required') {
          setState(() {
            _errorMsg = 'Activa "Permitir desde esta fuente" en los ajustes y vuelve a la app.';
          });
          return;
        }
      } catch (_) {}
    }

    await MobileUpdater.clearDismissedVersion();
    _cancelToken?.cancel();
    final token = MobileUpdater.createCancelToken();
    _cancelToken = token;

    setState(() {
      _status = 'downloading';
      _progress = 0;
      _receivedBytes = 0;
      _totalBytes = info.apkSizeBytes;
      _errorMsg = null;
    });

    try {
      final outcome = await MobileUpdater.downloadAndInstall(
        info: info,
        cancelToken: token,
        onProgress: (received, total) {
          if (!mounted) return;
          final effectiveTotal = total > 0 ? total : info.apkSizeBytes;
          setState(() {
            _receivedBytes = received;
            _totalBytes = effectiveTotal;
            _progress = effectiveTotal > 0 ? (received / effectiveTotal).clamp(0.0, 1.0) : 0;
          });
        },
      );
      if (!mounted || outcome == 'cancelled') return;
      if (outcome == 'permission_required') {
        setState(() {
          _status = 'permission_required';
          _errorMsg = 'Habilita "Permitir desde esta fuente" en los ajustes que se acaban de abrir; al regresar se instalará automáticamente.';
        });
      } else if (outcome == 'started') {
        setState(() => _status = 'available');
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _status = 'error';
        _errorMsg = 'Error descargando la actualización: ${'$e'.replaceFirst('Exception: ', '')}';
      });
    }
  }

  String _formatBytes(int bytes) {
    if (bytes <= 0) return '0 MB';
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  }

  @override
  Widget build(BuildContext context) {
    final info = _info;
    final isNew = _status == 'available' || _status == 'downloading' || _status == 'permission_required';
    final isDownloading = _status == 'downloading';
    final isChecking = _status == 'checking';
    final isErr = _status == 'error';

    final title = isChecking
        ? 'Buscando actualizaciones...'
        : isDownloading
            ? 'Descargando actualización...'
            : _status == 'permission_required'
                ? 'Permiso requerido para instalar'
                : isErr
                    ? 'Sin respuesta de actualizaciones'
                    : isNew
                        ? 'Nueva versión lista para instalar'
                        : 'Aplicación actualizada';

    return Container(
      margin: const EdgeInsets.fromLTRB(12, 0, 12, 12),
      padding: const EdgeInsets.fromLTRB(22, 22, 22, 24),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF1E1815), Color(0xFF2D1D16), Color(0xFF1A1512)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(28),
        border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              const NovaLogo(size: 112, color: Colors.white),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'ACTUALIZACIONES',
                      style: TextStyle(
                        color: Color(0xFFF6AE90),
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.4,
                      ),
                    ),
                    Text(
                      'Actualización automática en la app',
                      style: TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: isDownloading ? _dismissForLater : () => Navigator.pop(context),
                icon: const Icon(Icons.close, color: Colors.white70),
              ),
            ],
          ),
          const SizedBox(height: 18),
          SizedBox(
            width: 96,
            height: 96,
            child: AnimatedBuilder(
              animation: _pulseCtrl,
              builder: (context, child) {
                final scale = 0.85 + (_pulseCtrl.value * 0.45);
                final opacity = (1.0 - _pulseCtrl.value).clamp(0.0, 1.0);
                return Stack(
                  alignment: Alignment.center,
                  children: [
                    if (isChecking || isNew)
                      Transform.scale(
                        scale: scale,
                        child: Container(
                          width: 78,
                          height: 78,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: const Color(0xFFF18159).withValues(alpha: opacity * 0.65),
                              width: 2,
                            ),
                          ),
                        ),
                      ),
                    Container(
                      width: 66,
                      height: 66,
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: isErr
                              ? const [Color(0xFFB45309), Color(0xFF78350F)]
                              : isNew
                                  ? const [Color(0xFFF18159), Color(0xFFB4532A)]
                                  : const [Color(0xFF2E7D4F), Color(0xFF1E5B37)],
                        ),
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: [
                          BoxShadow(
                            color: (isNew ? const Color(0xFFF18159) : const Color(0xFF2E7D4F))
                                .withValues(alpha: 0.38),
                            blurRadius: 20,
                          ),
                        ],
                      ),
                      child: Icon(
                        isChecking
                            ? Icons.sync_rounded
                            : isDownloading
                                ? Icons.downloading_rounded
                                : isErr
                                    ? Icons.cloud_off_rounded
                                    : isNew
                                        ? Icons.system_update_rounded
                                        : Icons.verified_rounded,
                        color: Colors.white,
                        size: 32,
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
          const SizedBox(height: 14),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(99),
            ),
            child: Text(
              info != null && info.hasUpdate
                  ? 'Instalada v$_currentVersion  →  Disponible v${info.latestVersion}${info.sizeLabel.isNotEmpty ? ' · ${info.sizeLabel}' : ''}'
                  : 'Versión instalada v$_currentVersion',
              style: TextStyle(
                color: isNew ? const Color(0xFF86EFAC) : Colors.white70,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          if (isDownloading) ...[
            const SizedBox(height: 16),
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: LinearProgressIndicator(
                value: _progress > 0 ? _progress : null,
                minHeight: 8,
                backgroundColor: Colors.white.withValues(alpha: 0.14),
                valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFFF18159)),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              _totalBytes > 0
                  ? '${(_progress * 100).round()}% · ${_formatBytes(_receivedBytes)} / ${_formatBytes(_totalBytes)}'
                  : 'Descargando ${_formatBytes(_receivedBytes)}...',
              style: const TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ],
          if (_errorMsg != null) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFF991B1B).withValues(alpha: 0.35),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFF87171).withValues(alpha: 0.4)),
              ),
              child: Text(
                _errorMsg!,
                style: const TextStyle(color: Color(0xFFFEE2E2), fontSize: 12, height: 1.4),
              ),
            ),
          ],
          if (!isDownloading && info != null && info.releaseNotes.isNotEmpty) ...[
            const SizedBox(height: 14),
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 160),
              child: SingleChildScrollView(
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
                  ),
                  child: Text(
                    info.releaseNotes,
                    style: const TextStyle(color: Colors.white70, fontSize: 12, height: 1.5),
                  ),
                ),
              ),
            ),
          ],
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: isNew
                      ? _dismissForLater
                      : isErr
                          ? () => Navigator.pop(context)
                          : _checkUpdates,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(color: Colors.white.withValues(alpha: 0.25)),
                  ),
                  child: Text(
                    isNew
                        ? (isDownloading ? 'Cancelar' : 'Más tarde')
                        : isErr
                            ? 'Cerrar'
                            : 'Volver a buscar',
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton.icon(
                  onPressed: isDownloading || isChecking
                      ? null
                      : (isNew
                          ? (info != null && info.apkDownloadUrl.isNotEmpty ? _startInstall : null)
                          : isErr
                              ? _checkUpdates
                              : () => Navigator.pop(context)),
                  icon: Icon(
                    _status == 'permission_required'
                        ? Icons.install_mobile_rounded
                        : isErr
                            ? Icons.refresh_rounded
                            : isNew
                                ? Icons.download_rounded
                                : Icons.check_rounded,
                    size: 18,
                  ),
                  label: Text(
                    _status == 'permission_required'
                        ? 'Instalar ahora'
                        : isDownloading
                            ? 'Descargando...'
                            : isErr
                                ? 'Reintentar'
                                : isNew
                                    ? (kIsWeb ? 'Descargar APK' : 'Instalar ahora')
                                    : 'Listo',
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

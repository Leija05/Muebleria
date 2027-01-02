import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

import 'nova_logo.dart';

const String _currentVersion = '1.0.0';
const String _githubRepo = 'Leija05/Muebleria';

Future<void> showUpdateCenterSheet(BuildContext context, {bool previewAvailable = false}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _UpdateCenterSheet(previewAvailable: previewAvailable),
  );
}

class _UpdateCenterSheet extends StatefulWidget {
  final bool previewAvailable;

  const _UpdateCenterSheet({required this.previewAvailable});

  @override
  State<_UpdateCenterSheet> createState() => _UpdateCenterSheetState();
}

class _UpdateCenterSheetState extends State<_UpdateCenterSheet> with SingleTickerProviderStateMixin {
  late final AnimationController _pulseCtrl;
  String _status = 'checking'; // checking | available | up-to-date
  String _latestVersion = _currentVersion;
  String _releaseTitle = 'Buscando actualizaciones...';
  String _releaseNotes = '';
  String _releaseUrl = 'https://github.com/$_githubRepo/releases';

  @override
  void initState() {
    super.initState();
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    )..repeat();
    _checkGitHub();
  }

  @override
  void dispose() {
    _pulseCtrl.dispose();
    super.dispose();
  }

  int _compareSemver(String a, String b) {
    final pa = a.replaceFirst(RegExp(r'^v', caseSensitive: false), '').split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final pb = b.replaceFirst(RegExp(r'^v', caseSensitive: false), '').split('.').map((e) => int.tryParse(e) ?? 0).toList();
    for (var i = 0; i < 3; i++) {
      final da = i < pa.length ? pa[i] : 0;
      final db = i < pb.length ? pb[i] : 0;
      if (da != db) return da.compareTo(db);
    }
    return 0;
  }

  Future<void> _checkGitHub() async {
    if (widget.previewAvailable) {
      await Future<void>.delayed(const Duration(milliseconds: 650));
      if (!mounted) return;
      setState(() {
        _status = 'available';
        _latestVersion = '2.1.0';
        _releaseTitle = 'Nova Furniture v2.1.0 · Edición 3D';
        _releaseNotes =
            '• Reconstrucción 3D multi-mueble desde fotografías\n'
            '• Centro de llaves IA por proveedor (Gemini, OpenAI, Groq, Cohere)\n'
            '• Animaciones y diseño mejorado en móvil y escritorio';
      });
      return;
    }
    setState(() => _status = 'checking');
    try {
      final res = await http
          .get(
            Uri.parse('https://api.github.com/repos/$_githubRepo/releases/latest'),
            headers: const {'Accept': 'application/vnd.github+json'},
          )
          .timeout(const Duration(seconds: 8));
      if (!mounted) return;
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final tag = '${data['tag_name'] ?? _currentVersion}'.replaceFirst(RegExp(r'^v', caseSensitive: false), '');
        final hasNew = _compareSemver(tag, _currentVersion) > 0;
        setState(() {
          _status = hasNew ? 'available' : 'up-to-date';
          _latestVersion = tag;
          _releaseTitle = '${data['name'] ?? 'Nova Furniture v$tag'}';
          _releaseNotes = '${data['body'] ?? ''}';
          _releaseUrl = '${data['html_url'] ?? _releaseUrl}';
        });
      } else {
        setState(() {
          _status = 'up-to-date';
          _latestVersion = _currentVersion;
          _releaseTitle = 'Nova Furniture v$_currentVersion';
          _releaseNotes = 'Tu aplicación está actualizada con la última compilación disponible.';
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _status = 'up-to-date';
        _latestVersion = _currentVersion;
        _releaseTitle = 'Nova Furniture v$_currentVersion';
        _releaseNotes = 'Versión instalada al día (o sin acceso de red en este momento).';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isNew = _status == 'available';
    final isChecking = _status == 'checking';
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
              const NovaLogo(size: 120, color: Colors.white),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('ACTUALIZACIONES',
                        style: TextStyle(color: Color(0xFFF6AE90), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 1.4)),
                    Text('Nova Furniture Móvil', style: TextStyle(color: Colors.white70, fontSize: 12)),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.pop(context),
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
                            border: Border.all(color: const Color(0xFFF18159).withValues(alpha: opacity * 0.65), width: 2),
                          ),
                        ),
                      ),
                    Container(
                      width: 66,
                      height: 66,
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: isNew
                              ? const [Color(0xFFF18159), Color(0xFFB4532A)]
                              : const [Color(0xFF2E7D4F), Color(0xFF1E5B37)],
                        ),
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: [
                          BoxShadow(
                            color: (isNew ? const Color(0xFFF18159) : const Color(0xFF2E7D4F)).withValues(alpha: 0.38),
                            blurRadius: 20,
                          ),
                        ],
                      ),
                      child: Icon(
                        isChecking
                            ? Icons.sync_rounded
                            : isNew
                                ? Icons.rocket_launch_rounded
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
            _releaseTitle,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(99),
            ),
            child: Text(
              isNew ? 'v$_currentVersion  →  v$_latestVersion' : 'Versión actual v$_latestVersion',
              style: TextStyle(
                color: isNew ? const Color(0xFF86EFAC) : Colors.white70,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          if (_releaseNotes.isNotEmpty) ...[
            const SizedBox(height: 14),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.06),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
              ),
              child: Text(
                _releaseNotes,
                style: const TextStyle(color: Colors.white70, fontSize: 12, height: 1.5),
              ),
            ),
          ],
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: _checkGitHub,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(color: Colors.white.withValues(alpha: 0.25)),
                  ),
                  child: const Text('Volver a buscar'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton.icon(
                  onPressed: () async {
                    final uri = Uri.parse(_releaseUrl);
                    await launchUrl(uri, mode: LaunchMode.externalApplication);
                  },
                  icon: Icon(isNew ? Icons.download_rounded : Icons.open_in_new, size: 18),
                  label: Text(isNew ? 'Descargar actualización' : 'Ver novedades'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

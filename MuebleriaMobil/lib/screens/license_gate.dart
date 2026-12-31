import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../license.dart';
import '../widgets/nova_logo.dart';
import '../widgets/renewal_sheet.dart';

class LicenseGate extends StatefulWidget {
  final Widget child;

  const LicenseGate({super.key, required this.child});

  @override
  State<LicenseGate> createState() => _LicenseGateState();
}

class _LicenseGateState extends State<LicenseGate> with SingleTickerProviderStateMixin {
  LicenseState? _status;
  bool _loading = true;
  bool _activating = false;
  bool _celebrating = false;
  String? _error;
  final _tokenController = TextEditingController();
  late final AnimationController _celebrationController;

  @override
  void initState() {
    super.initState();
    _celebrationController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    _load();
  }

  @override
  void dispose() {
    _tokenController.dispose();
    _celebrationController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final status = await LicenseService.fetchStatus();
      if (mounted) setState(() => _status = status);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudo verificar la licencia.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _activate() async {
    final token = _tokenController.text.trim();
    if (token.isEmpty) {
      setState(() => _error = 'Ingresa el token de licencia.');
      return;
    }
    setState(() {
      _activating = true;
      _error = null;
    });
    try {
      final status = await LicenseService.activate(token);
      if (!mounted) return;
      setState(() {
        _status = status;
        _tokenController.clear();
        _celebrating = true;
      });
      _celebrationController.forward(from: 0);
      await Future<void>.delayed(const Duration(milliseconds: 1500));
      if (mounted) setState(() => _celebrating = false);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudo activar la licencia.');
    } finally {
      if (mounted) setState(() => _activating = false);
    }
  }

  Future<void> _open(Uri uri) async {
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) {
        await launchUrl(uri, mode: LaunchMode.platformDefault);
      }
    } catch (_) {
      await launchUrl(uri, mode: LaunchMode.platformDefault);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const NovaLogo(size: 260),
              const SizedBox(height: 20),
              const CircularProgressIndicator(),
              const SizedBox(height: 12),
              Text('Verificando licencia...', style: Theme.of(context).textTheme.bodyMedium),
            ],
          ),
        ),
      );
    }

    final status = _status;
    if (status != null && !status.needsActivation) {
      return Stack(
        children: [
          widget.child,
          if (status.showWarning)
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              child: Material(
                color: Colors.amber.shade100,
                elevation: 4,
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    child: Row(
                      children: [
                        const Icon(Icons.warning_amber_rounded, color: Colors.amber, size: 20),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            status.warningMessage ??
                                'Tu licencia vence en ${status.daysRemaining} día(s). Contacta al desarrollador.',
                            style: const TextStyle(fontSize: 13, color: Color(0xFF5C3D00)),
                          ),
                        ),
                        FilledButton(
                          onPressed: () => showRenewalSheet(context, status),
                          style: FilledButton.styleFrom(
                              padding: const EdgeInsets.symmetric(horizontal: 14)),
                          child: const Text('Renovar'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          if (_celebrating)
            AnimatedBuilder(
              animation: _celebrationController,
              builder: (context, _) {
                final scale = 0.6 + 0.4 * Curves.elasticOut.transform(_celebrationController.value);
                return Container(
                  color: Colors.black54,
                  alignment: Alignment.center,
                  child: Transform.scale(
                    scale: scale,
                    child: Card(
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 26),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.check_circle, color: Colors.green, size: 64),
                            const SizedBox(height: 10),
                            Text('¡Licencia activada!', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
        ],
      );
    }

    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(22),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Card(
                elevation: 6,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        decoration: BoxDecoration(
                          color: scheme.surfaceContainerLow,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: scheme.outlineVariant),
                        ),
                        child: const NovaLogo(size: 240),
                      ),
                      const SizedBox(height: 14),
                      Text(
                        'Activa tu licencia',
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Un solo token para web/escritorio y app móvil en esta computadora.',
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 18),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: scheme.surfaceContainerLow,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: scheme.outlineVariant, width: 1.5),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('CÓDIGO DE TU COMPUTADORA', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: scheme.onSurfaceVariant)),
                                TextButton.icon(
                                  onPressed: () {
                                    final code = status?.deviceCode ?? '';
                                    if (code.isNotEmpty) {
                                      Clipboard.setData(ClipboardData(text: code));
                                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Código copiado')));
                                    }
                                  },
                                  icon: const Icon(Icons.copy, size: 15),
                                  label: const Text('Copiar'),
                                ),
                              ],
                            ),
                            SelectableText(
                              status?.deviceCode ?? '—',
                              style: const TextStyle(fontFamily: 'monospace', fontSize: 19, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        controller: _tokenController,
                        autocorrect: false,
                        enableSuggestions: false,
                        decoration: const InputDecoration(
                          labelText: 'Token del desarrollador',
                          hintText: 'NF1.eyJ...',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        onPressed: _activating ? null : _activate,
                        icon: const Icon(Icons.key_rounded),
                        label: Text(_activating ? 'Activando...' : 'Activar licencia'),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 10),
                        Text(_error!, style: TextStyle(color: scheme.error, fontSize: 13)),
                      ],
                      const SizedBox(height: 16),
                      Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          Text('¿No tienes token?', style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                          FilledButton.tonalIcon(
                            onPressed: status == null
                                ? null
                                : () => _open(Uri.parse('https://wa.me/${status.whatsapp}?text=${Uri.encodeComponent(status.requestMessage())}')),
                            icon: const Icon(Icons.chat_rounded, color: Color(0xFF16A34A), size: 17),
                            label: Text('WhatsApp ${status?.phone ?? ''}'),
                          ),
                          OutlinedButton.icon(
                            onPressed: status == null
                                ? null
                                : () => _open(Uri.parse('mailto:${status.email}?subject=${Uri.encodeComponent('Licencia Nova Furniture')}&body=${Uri.encodeComponent(status.requestMessage())}')),
                            icon: const Icon(Icons.mail_outline_rounded, size: 17),
                            label: Text(status?.email ?? 'Correo'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

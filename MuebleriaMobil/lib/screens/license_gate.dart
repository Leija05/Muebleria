import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../design_system.dart';
import '../license.dart';
import '../widgets/nova_logo.dart';
import '../widgets/renewal_sheet.dart';

class LicenseGate extends StatefulWidget {
  final Widget child;

  const LicenseGate({super.key, required this.child});

  @override
  State<LicenseGate> createState() => _LicenseGateState();
}

class _LicenseGateState extends State<LicenseGate> with TickerProviderStateMixin {
  LicenseState? _status;
  bool _loading = true;
  bool _activating = false;
  bool _celebrating = false;
  String? _error;
  final _tokenController = TextEditingController();
  late final AnimationController _celebrationController;
  late final AnimationController _entryController;

  @override
  void initState() {
    super.initState();
    _celebrationController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 950),
    );
    _entryController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 520),
    )..forward();
    _load();
  }

  @override
  void dispose() {
    _tokenController.dispose();
    _celebrationController.dispose();
    _entryController.dispose();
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

  Future<void> _pasteFromClipboard() async {
    try {
      final data = await Clipboard.getData(Clipboard.kTextPlain);
      final raw = (data?.text ?? '').replaceAll(RegExp(r'\s+'), '');
      if (raw.isEmpty) {
        if (mounted) setState(() => _error = 'El portapapeles está vacío.');
        return;
      }
      setState(() {
        _tokenController.text = raw;
        _error = null;
      });
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudo leer el portapapeles.');
    }
  }

  Future<void> _activate() async {
    final token = _tokenController.text.replaceAll(RegExp(r'\s+'), '');
    if (token.isEmpty) {
      setState(() => _error = 'Ingresa o pega el token de activación.');
      return;
    }
    setState(() {
      _activating = true;
      _error = null;
    });
    try {
      final status = await LicenseService.activate(token);
      if (!mounted) return;
      if (status.needsActivation) {
        setState(() {
          _status = status;
          _error = status.warningMessage ??
              'El token no quedó activo todavía. Verifica que no esté vencido e intenta de nuevo.';
        });
        return;
      }
      setState(() {
        _status = status;
        _tokenController.clear();
        _celebrating = true;
      });
      _celebrationController.forward(from: 0);
      await Future<void>.delayed(const Duration(milliseconds: 1650));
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
      if (mounted) {
        toast(context, 'No se pudo abrir el enlace en este dispositivo', error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = scheme.brightness == Brightness.dark;

    if (_loading) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const NovaLogo(size: 250, animated: true),
              const SizedBox(height: 24),
              const SizedBox(
                width: 30,
                height: 30,
                child: CircularProgressIndicator(strokeWidth: 2.6),
              ),
              const SizedBox(height: 14),
              Text(
                'Verificando licencia...',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: scheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
              ),
            ],
          ),
        ),
      );
    }

    final status = _status;
    if (status != null && !status.needsActivation) {
      return Stack(
        children: [
          Column(
            children: [
              if (status.showWarning)
                Material(
                  color: scheme.brightness == Brightness.dark
                      ? const Color(0xFF422A06)
                      : Colors.amber.shade100,
                  elevation: 2,
                  child: SafeArea(
                    bottom: false,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      child: Row(
                        children: [
                          Icon(
                            Icons.warning_amber_rounded,
                            color: scheme.brightness == Brightness.dark
                                ? const Color(0xFFFCD34D)
                                : const Color(0xFFB45309),
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              status.warningMessage ??
                                  'Tu licencia vence en ${status.daysRemaining} día(s). Contacta al desarrollador.',
                              style: TextStyle(
                                fontSize: 13,
                                color: scheme.brightness == Brightness.dark
                                    ? const Color(0xFFFEF3C7)
                                    : const Color(0xFF5C3D00),
                              ),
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
              Expanded(child: widget.child),
            ],
          ),
          if (_celebrating)
            AnimatedBuilder(
              animation: _celebrationController,
              builder: (context, _) {
                final t = _celebrationController.value;
                final scale = 0.65 + 0.35 * Curves.elasticOut.transform(t);
                return Container(
                  color: Colors.black.withValues(alpha: 0.62 * t.clamp(0.0, 1.0)),
                  alignment: Alignment.center,
                  child: Transform.scale(
                    scale: scale,
                    child: Container(
                      margin: const EdgeInsets.symmetric(horizontal: 28),
                      padding: const EdgeInsets.symmetric(horizontal: 30, vertical: 28),
                      decoration: BoxDecoration(
                        color: scheme.surface,
                        borderRadius: BorderRadius.circular(26),
                        border: Border.all(color: AppColors.gold.withValues(alpha: .55), width: 1.5),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.gold.withValues(alpha: .28),
                            blurRadius: 36,
                            spreadRadius: 4,
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 74,
                            height: 74,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: AppColors.success.withValues(alpha: .14),
                              border: Border.all(color: AppColors.success.withValues(alpha: .45), width: 2),
                            ),
                            child: const Icon(Icons.check_rounded, color: AppColors.success, size: 42),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            '¡Licencia activada!',
                            style: Theme.of(context)
                                .textTheme
                                .titleLarge
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          if (status.expiresAt != null) ...[
                            const SizedBox(height: 6),
                            Text(
                              'Vigente hasta ${status.expiresAt}',
                              style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
        ],
      );
    }

    final emailText = status?.email ?? 'leijahector5@gmail.com';
    final phoneText = status?.phone ?? '8674718298';
    final waNumber = status?.whatsapp ?? '528674718298';

    return Scaffold(
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: dark
                ? const [Color(0xFF19130F), Color(0xFF120E0B)]
                : const [Color(0xFFFBF5EE), Color(0xFFF2E6DC)],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(22),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: FadeTransition(
                  opacity: CurvedAnimation(parent: _entryController, curve: Curves.easeOutCubic),
                  child: SlideTransition(
                    position: Tween<Offset>(
                      begin: const Offset(0, .05),
                      end: Offset.zero,
                    ).animate(CurvedAnimation(parent: _entryController, curve: Curves.easeOutCubic)),
                    child: Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        color: scheme.surface,
                        borderRadius: BorderRadius.circular(26),
                        border: Border.all(
                          color: AppColors.gold.withValues(alpha: dark ? .32 : .42),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.shadow.withValues(alpha: dark ? .45 : .10),
                            blurRadius: 34,
                            offset: const Offset(0, 14),
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Center(
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
                              decoration: BoxDecoration(
                                color: scheme.surfaceContainerLow,
                                borderRadius: BorderRadius.circular(18),
                                border: Border.all(color: scheme.outlineVariant.withValues(alpha: .7)),
                              ),
                              child: const NovaLogo(size: 220, animated: true),
                            ),
                          ),
                          const SizedBox(height: 18),
                          Text(
                            'Activa tu acceso móvil',
                            textAlign: TextAlign.center,
                            style: Theme.of(context)
                                .textTheme
                                .headlineSmall
                                ?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -.3),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Pega el token generado para tu sucursal. No necesitas ningún código de computadora aquí.',
                            textAlign: TextAlign.center,
                            style: Theme.of(context)
                                .textTheme
                                .bodyMedium
                                ?.copyWith(color: scheme.onSurfaceVariant, height: 1.4),
                          ),
                          const SizedBox(height: 20),
                          TextField(
                            controller: _tokenController,
                            autocorrect: false,
                            enableSuggestions: false,
                            maxLines: 2,
                            minLines: 1,
                            onSubmitted: (_) => _activating ? null : _activate(),
                            decoration: InputDecoration(
                              labelText: 'Token de activación',
                              hintText: 'NF1.eyJ...',
                              prefixIcon: const Icon(Icons.vpn_key_outlined),
                              suffixIcon: IconButton(
                                tooltip: 'Pegar token',
                                onPressed: _activating ? null : _pasteFromClipboard,
                                icon: const Icon(Icons.content_paste_go_rounded),
                              ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          FilledButton.icon(
                            onPressed: _activating ? null : _activate,
                            icon: _activating
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.verified_user_outlined),
                            label: Text(_activating ? 'Validando token...' : 'Activar licencia'),
                            style: FilledButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 16),
                            ),
                          ),
                          AnimatedSize(
                            duration: const Duration(milliseconds: 220),
                            curve: Curves.easeOutCubic,
                            child: _error == null
                                ? const SizedBox.shrink()
                                : Container(
                                    margin: const EdgeInsets.only(top: 12),
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                    decoration: BoxDecoration(
                                      color: scheme.errorContainer,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Row(
                                      children: [
                                        Icon(Icons.error_outline_rounded,
                                            size: 18, color: scheme.onErrorContainer),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: Text(
                                            _error!,
                                            style: TextStyle(
                                              fontSize: 12.5,
                                              color: scheme.onErrorContainer,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                          ),
                          const SizedBox(height: 18),
                          Divider(color: scheme.outlineVariant.withValues(alpha: .6)),
                          const SizedBox(height: 12),
                          Text(
                            '¿Necesitas un token nuevo?',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            alignment: WrapAlignment.center,
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              FilledButton.tonalIcon(
                                onPressed: () => _open(Uri.parse(
                                    'https://wa.me/$waNumber?text=${Uri.encodeComponent('Hola, necesito el token de activación para la app móvil de Nova Furniture.')}')),
                                icon: const Icon(Icons.chat_rounded, color: Color(0xFF16A34A), size: 17),
                                label: Text('WhatsApp $phoneText'),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => _open(Uri.parse(
                                    'mailto:$emailText?subject=${Uri.encodeComponent('Token App Móvil Nova Furniture')}&body=${Uri.encodeComponent('Hola, necesito el token de activación para la app móvil de mi mueblería.')}')),
                                icon: const Icon(Icons.mail_outline_rounded, size: 17),
                                label: Text(emailText),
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
        ),
      ),
    );
  }
}

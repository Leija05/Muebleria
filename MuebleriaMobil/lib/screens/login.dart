import 'package:flutter/material.dart';

import '../api.dart';
import '../design_system.dart';
import '../widgets/nova_logo.dart';

class Login extends StatefulWidget {
  const Login({super.key});

  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  final _formKey = GlobalKey<FormState>();
  final _user = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _keepSession = Session.keepSession;
  bool _loading = false;
  bool? _cloudOnline;
  String? _error;

  @override
  void initState() {
    super.initState();
    _checkCloud();
  }

  Future<void> _checkCloud() async {
    try {
      await Api.getMap('/api/health');
      if (mounted) setState(() => _cloudOnline = true);
    } catch (_) {
      if (mounted) setState(() => _cloudOnline = false);
    }
  }

  @override
  void dispose() {
    _user.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await Api.post('/login', {
        'username': _user.text.trim(),
        'password': _password.text,
      });
      await Session.save(
        Map<String, dynamic>.from(data as Map),
        persistSession: _keepSession,
      );
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = cleanError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = scheme.brightness == Brightness.dark;
    return Scaffold(
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: dark
                ? const [Color(0xFF1A1410), Color(0xFF120E0B)]
                : const [Color(0xFFFBF5EE), Color(0xFFF2E6DC)],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SizedBox(height: 12),
                    StaggeredReveal(
                      index: 0,
                      child: Column(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
                            decoration: BoxDecoration(
                              color: scheme.surface.withValues(alpha: dark ? .75 : .92),
                              borderRadius: BorderRadius.circular(22),
                              border: Border.all(
                                color: AppColors.gold.withValues(alpha: .38),
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: AppColors.brand.withValues(alpha: .14),
                                  blurRadius: 28,
                                  offset: const Offset(0, 10),
                                ),
                              ],
                            ),
                            child: const NovaLogo(size: 250, animated: true),
                          ),
                          const SizedBox(height: 18),
                          Text(
                            'Nova Furniture',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.5,
                              color: scheme.onSurface,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Gestión móvil · Ventas, cobranza y entregas',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    StaggeredReveal(
                      index: 1,
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        alignment: WrapAlignment.center,
                        children: const [
                          StatusChip(
                              label: 'Foto → Modelo 3D',
                              color: AppColors.brand,
                              icon: Icons.view_in_ar_outlined,
                              compact: true),
                          StatusChip(
                              label: 'Asistente IA',
                              color: AppColors.info,
                              icon: Icons.auto_awesome,
                              compact: true),
                          StatusChip(
                              label: 'Ventas y cobranza',
                              color: AppColors.success,
                              icon: Icons.payments_outlined,
                              compact: true),
                        ],
                      ),
                    ),
                    const SizedBox(height: 22),
                    StaggeredReveal(
                      index: 2,
                      child: AppCard(
                        padding: const EdgeInsets.all(24),
                        borderSide: BorderSide(color: AppColors.gold.withValues(alpha: .35)),
                        child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Iniciar sesión',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w700,
                              color: scheme.onSurface,
                            ),
                          ),
                          const SizedBox(height: 20),
                          TextFormField(
                            controller: _user,
                            textInputAction: TextInputAction.next,
                            autocorrect: false,
                            enableSuggestions: false,
                            decoration: fieldDecoration(
                              'Usuario',
                              hint: 'Tu usuario',
                              prefix: const Icon(Icons.person_outline),
                            ),
                            validator: (v) => (v == null || v.trim().isEmpty)
                                ? 'Ingresa tu usuario'
                                : null,
                          ),
                          const SizedBox(height: 14),
                          TextFormField(
                            controller: _password,
                            obscureText: _obscure,
                            textInputAction: TextInputAction.done,
                            onFieldSubmitted: (_) => _submit(),
                            decoration: fieldDecoration(
                              'Contraseña',
                              hint: 'Tu contraseña',
                              prefix: const Icon(Icons.lock_outline),
                            ).copyWith(
                              suffixIcon: IconButton(
                                icon: Icon(
                                  _obscure
                                      ? Icons.visibility_outlined
                                      : Icons.visibility_off_outlined,
                                ),
                                onPressed: () =>
                                    setState(() => _obscure = !_obscure),
                              ),
                            ),
                            validator: (v) => (v == null || v.isEmpty)
                                ? 'Ingresa tu contraseña'
                                : null,
                          ),
                          const SizedBox(height: 10),
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            dense: true,
                            value: _keepSession,
                            title: const Text('Mantener sesión activa',
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                            subtitle: const Text(
                              'Si se desactiva, la sesión se cerrará al salir de la app.',
                              style: TextStyle(fontSize: 11),
                            ),
                            onChanged: (v) => setState(() => _keepSession = v),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 14),
                            AnimatedContainer(
                              duration: const Duration(milliseconds: 220),
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: scheme.errorContainer,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                children: [
                                  Icon(Icons.error_outline,
                                      size: 18, color: scheme.onErrorContainer),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _error!,
                                      style: TextStyle(
                                        fontSize: 13,
                                        color: scheme.onErrorContainer,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 20),
                          FilledButton.icon(
                            onPressed: _loading ? null : _submit,
                            icon: _loading
                                ? SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: scheme.onPrimary,
                                    ),
                                  )
                                : const Icon(Icons.login),
                            label: Text(_loading ? 'Ingresando...' : 'Entrar'),
                            style: FilledButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 16),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  ),
                  const SizedBox(height: 20),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      PulseDot(
                        color: _cloudOnline == false ? AppColors.warning : AppColors.success,
                        size: 7,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _cloudOnline == null
                            ? 'Verificando servidor en la nube...'
                            : _cloudOnline!
                                ? 'Conectado a la nube'
                                : 'Sin respuesta del servidor',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: scheme.onSurfaceVariant.withValues(alpha: .85),
                        ),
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
    );
  }
}

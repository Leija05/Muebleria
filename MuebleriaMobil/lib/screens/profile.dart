import 'package:flutter/material.dart';

import '../ai.dart';
import '../api.dart';
import '../design_system.dart';
import '../license.dart';
import '../models.dart';
import '../widgets/nova_dialog.dart';
import '../widgets/nova_logo.dart';
import '../widgets/renewal_sheet.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late Future<LicenseState> _licenseFuture;

  @override
  void initState() {
    super.initState();
    _licenseFuture = LicenseService.fetchStatus();
  }

  void _refreshLicense() {
    setState(() {
      _licenseFuture = LicenseService.fetchStatus();
    });
  }

  Future<void> _changePassword(BuildContext context) async {
    final currentCtrl = TextEditingController();
    final nextCtrl = TextEditingController();
    final confirmCtrl = TextEditingController();
    try {
      final ok = await showNovaDialog<bool>(
        context: context,
        title: 'Cambiar contraseña',
        subtitle: 'Usa al menos 8 caracteres para proteger tu cuenta',
        icon: Icons.lock_outline_rounded,
        tone: NovaDialogTone.brand,
        children: [
          NovaDialogField(
            controller: currentCtrl,
            label: 'Contraseña actual',
            icon: Icons.password_outlined,
            obscureText: true,
            autofocus: true,
          ),
          const SizedBox(height: 12),
          NovaDialogField(
            controller: nextCtrl,
            label: 'Nueva contraseña',
            icon: Icons.key_outlined,
            obscureText: true,
          ),
          const SizedBox(height: 12),
          NovaDialogField(
            controller: confirmCtrl,
            label: 'Confirmar nueva contraseña',
            icon: Icons.verified_user_outlined,
            obscureText: true,
          ),
        ],
        actionsBuilder: (ctx) => [
          NovaDialogAction(label: 'Cancelar', onPressed: () => Navigator.pop(ctx, false)),
          NovaDialogAction(
            label: 'Actualizar',
            icon: Icons.check_rounded,
            filled: true,
            onPressed: () {
              if (currentCtrl.text.isEmpty) {
                toast(ctx, 'Ingresa tu contraseña actual', error: true);
                return;
              }
              if (nextCtrl.text.length < 8) {
                toast(ctx, 'La nueva contraseña debe tener al menos 8 caracteres', error: true);
                return;
              }
              if (nextCtrl.text != confirmCtrl.text) {
                toast(ctx, 'Las contraseñas nuevas no coinciden', error: true);
                return;
              }
              Navigator.pop(ctx, true);
            },
          ),
        ],
      );
      if (ok != true || !context.mounted) return;
      await Api.put('/auth/password', {
        'current_password': currentCtrl.text,
        'new_password': nextCtrl.text,
      });
      if (context.mounted) toast(context, 'Contraseña actualizada');
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
    } finally {
      currentCtrl.dispose();
      nextCtrl.dispose();
      confirmCtrl.dispose();
    }
  }

  Future<void> _configureAI(BuildContext context) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _AIKeysManagerSheet(),
    );
  }

  Future<void> _logout(BuildContext context) async {
    final ok = await showNovaDialog<bool>(
      context: context,
      title: 'Cerrar sesión',
      subtitle: 'Podrás volver a entrar con tus credenciales',
      icon: Icons.logout_rounded,
      tone: NovaDialogTone.warning,
      children: [const Text('¿Deseas salir de la aplicación en este dispositivo?')],
      actionsBuilder: (ctx) => [
        NovaDialogAction(label: 'Permanecer', onPressed: () => Navigator.pop(ctx, false)),
        NovaDialogAction(
          label: 'Cerrar sesión',
          icon: Icons.logout_rounded,
          filled: true,
          danger: true,
          onPressed: () => Navigator.pop(ctx, true),
        ),
      ],
    );
    if (ok == true) await Session.clear();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final name = Session.name.trim();
    final initials = name.isEmpty
        ? 'NF'
        : name.split(RegExp(r'\s+')).take(2).map((s) => s[0].toUpperCase()).join();
    return ListView(
      primary: false,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
      children: [
        StaggeredReveal(
          index: 0,
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [AppColors.brand, AppColors.brandDark],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(22),
            ),
            child: Stack(
              children: [
                Positioned(
                  right: 0,
                  bottom: -4,
                  child: Opacity(
                    opacity: 0.18,
                    child: ColorFiltered(
                      colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
                      child: NovaLogo(size: 140),
                    ),
                  ),
                ),
                Row(
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: .2),
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: Colors.white.withValues(alpha: .35)),
                      ),
                      child: Center(
                        child: Text(initials,
                            style: const TextStyle(
                                color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name.isEmpty ? 'Mi cuenta' : name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            Session.roleLabel,
                            style: TextStyle(
                                color: Colors.white.withValues(alpha: .85), fontSize: 12.5),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        const SectionHeader(title: 'Preferencias'),
        const SizedBox(height: 10),
        StaggeredReveal(
          index: 1,
          child: ValueListenableBuilder<ThemeMode>(
            valueListenable: Session.themeNotifier,
            builder: (context, mode, _) => AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.palette_outlined, size: 19, color: AppColors.brand),
                      const SizedBox(width: 8),
                      const Text('Apariencia',
                          style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: SegmentedButton<ThemeMode>(
                      segments: const [
                        ButtonSegment(value: ThemeMode.light, label: Text('Claro'), icon: Icon(Icons.light_mode_outlined, size: 17)),
                        ButtonSegment(value: ThemeMode.dark, label: Text('Oscuro'), icon: Icon(Icons.dark_mode_outlined, size: 17)),
                        ButtonSegment(value: ThemeMode.system, label: Text('Sistema'), icon: Icon(Icons.brightness_auto_outlined, size: 17)),
                      ],
                      selected: {mode},
                      onSelectionChanged: (v) {
                        if (v.isNotEmpty) Session.setTheme(v.first);
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 20),
        const SectionHeader(title: 'Seguridad'),
        const SizedBox(height: 10),
        StaggeredReveal(
          index: 2,
          child: AppCard(
            padding: EdgeInsets.zero,
            child: ListTile(
              leading: const Icon(Icons.key_outlined, color: AppColors.brand),
              title: const Text('Cambiar contraseña',
                  style: TextStyle(fontWeight: FontWeight.w700)),
              subtitle: const Text('Actualiza el acceso a tu cuenta'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _changePassword(context),
            ),
          ),
        ),
        if (Session.role == 'admin') ...[
          const SizedBox(height: 20),
          const SectionHeader(title: 'Inteligencia artificial'),
          const SizedBox(height: 10),
          StaggeredReveal(
            index: 3,
            child: AppCard(
              padding: EdgeInsets.zero,
              child: ListTile(
                leading: const Icon(Icons.vpn_key_outlined, color: AppColors.brand),
                title: const Text('Llaves de IA',
                    style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Gemini · OpenAI · Groq · Cohere'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _configureAI(context),
              ),
            ),
          ),
        ],
        const SizedBox(height: 20),
        const SectionHeader(title: 'Licencia'),
        const SizedBox(height: 10),
        FutureBuilder<LicenseState>(
          future: _licenseFuture,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return AppCard(
                child: Row(
                  children: [
                    const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                    const SizedBox(width: 12),
                    Text(
                      'Verificando licencia...',
                      style: TextStyle(color: scheme.onSurfaceVariant),
                    ),
                  ],
                ),
              );
            }
            final status = snap.data;
            if (status == null || snap.hasError) {
              return const AppCard(
                child: Text('No se pudo consultar el estado de la licencia.'),
              );
            }
            final expiring = status.showWarning || status.needsActivation;
            return AppCard(
              child: Row(
                children: [
                  Icon(
                    expiring ? Icons.autorenew_rounded : Icons.verified_outlined,
                    color: expiring ? AppColors.warning : AppColors.success,
                    size: 22,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          status.needsActivation
                              ? 'Licencia por activar'
                              : expiring
                                  ? 'Licencia por vencer'
                                  : 'Licencia activa',
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          status.expiresAt != null && status.expiresAt!.isNotEmpty
                              ? 'Vence: ${status.expiresAt}'
                              : 'Sin fecha de vencimiento registrada',
                          style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  if (expiring)
                    FilledButton(
                      onPressed: () async {
                        await showRenewalSheet(context, status);
                        if (mounted) _refreshLicense();
                      },
                      style: FilledButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 14)),
                      child: const Text('Renovar'),
                    ),
                ],
              ),
            );
          },
        ),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          onPressed: () => _logout(context),
          icon: const Icon(Icons.logout_outlined),
          label: const Text('Cerrar sesión'),
          style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.error,
              side: const BorderSide(color: AppColors.error),
              padding: const EdgeInsets.symmetric(vertical: 14)),
        ),
      ],
    );
  }
}

class _AIKeysManagerSheet extends StatefulWidget {
  const _AIKeysManagerSheet();

  @override
  State<_AIKeysManagerSheet> createState() => _AIKeysManagerSheetState();
}

class _AIKeysManagerSheetState extends State<_AIKeysManagerSheet> {
  Future<Map<String, dynamic>>? _future;
  String _preferred = 'auto';
  final Map<String, TextEditingController> _ctrls = {
    'gemini': TextEditingController(),
    'openai': TextEditingController(),
    'groq': TextEditingController(),
    'cohere': TextEditingController(),
  };
  String? _testing;
  bool _saving = false;

  static const _providers = [
    ['gemini', 'Google Gemini', 'Selección automática'],
    ['openai', 'OpenAI GPT-4o', 'Selección automática'],
    ['groq', 'Groq Cloud', 'Selección automática'],
    ['cohere', 'Cohere', 'Selección automática'],
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in _ctrls.values) {
      c.dispose();
    }
    super.dispose();
  }

  void _load() {
    setState(() {
      _future = Api.getMap('/settings').then((map) {
        _preferred = '${map['ai_provider'] ?? 'auto'}';
        return map;
      });
    });
  }

  Future<void> _saveProviderKey(String id) async {
    final val = _ctrls[id]!.text.trim();
    if (val.isEmpty) {
      toast(context, 'Pega primero la API Key de $id', error: true);
      return;
    }
    setState(() => _saving = true);
    try {
      await Api.put('/settings', {
        'ai_provider': _preferred,
        'ai_keys_update': {id: val},
      });
      _ctrls[id]!.clear();
      if (mounted) {
        toast(context, 'Llave de ${id.toUpperCase()} guardada');
        _load();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _clearProviderKey(String id) async {
    setState(() => _saving = true);
    try {
      await Api.put('/settings', {
        'ai_keys_clear': [id],
      });
      if (mounted) {
        toast(context, 'Llave BD de ${id.toUpperCase()} eliminada');
        _load();
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _testProvider(String id) async {
    setState(() => _testing = id);
    try {
      final draft = _ctrls[id]!.text.trim();
      if (draft.isNotEmpty) {
        await Api.put('/settings', {
          'ai_provider': _preferred,
          'ai_keys_update': {id: draft},
        });
        _ctrls[id]!.clear();
        _load();
      }
      final res = await Api.post('/ai/test', {'provider': id});
      if (mounted) toast(context, 'OK · ${res['provider']}');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _testing = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.88,
      maxChildSize: 0.96,
      builder: (context, ctrl) => FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            return const LoadingView(message: 'Consultando estado de llaves IA...');
          }
          final statusMap = asMap(snap.data!['ai_providers_status']);
          return ListView(
            controller: ctrl,
            padding: EdgeInsets.fromLTRB(18, 12, 18, MediaQuery.viewInsetsOf(context).bottom + 24),
            children: [
              const SectionHeader(
                title: 'Llaves de Inteligencia Artificial',
                subtitle: 'Consulta cuáles tienes guardadas y configura las faltantes',
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _preferred,
                decoration: fieldDecoration('Proveedor prioritario'),
                items: const [
                  DropdownMenuItem(value: 'auto', child: Text('Automático (mejor disponible)')),
                  DropdownMenuItem(value: 'gemini', child: Text('Google Gemini')),
                  DropdownMenuItem(value: 'openai', child: Text('OpenAI')),
                  DropdownMenuItem(value: 'groq', child: Text('Groq Vision')),
                  DropdownMenuItem(value: 'cohere', child: Text('Cohere')),
                ],
                onChanged: (v) async {
                  if (v == null) return;
                  final prev = _preferred;
                  setState(() => _preferred = v);
                  try {
                    await Api.put('/settings', {'ai_provider': v});
                    if (context.mounted) toast(context, 'Prioridad actualizada');
                  } catch (e) {
                    if (mounted) setState(() => _preferred = prev);
                    if (context.mounted) toast(context, e, error: true);
                  }
                },
              ),
              const SizedBox(height: 14),
              for (final p in _providers) ...[
                Builder(
                  builder: (_) {
                    final id = p[0];
                    final title = p[1];
                    final info = asMap(statusMap[id]);
                    final configured = info['configured'] == true;
                    final hasDb = info['has_db_key'] == true;
                    final source = '${info['source'] ?? 'none'}';
                    final masked = '${info['masked_key'] ?? ''}';
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                                ),
                                StatusChip(
                                  label: !configured
                                      ? 'Sin configurar'
                                      : source == 'both'
                                          ? 'BD + .env ($masked)'
                                          : hasDb
                                              ? 'Guardada ($masked)'
                                              : 'En .env ($masked)',
                                  color: configured ? AppColors.success : AppColors.outline,
                                  compact: true,
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _ctrls[id],
                                    obscureText: true,
                                    decoration: fieldDecoration(
                                      hasDb ? 'Reemplazar llave' : 'Pegar API Key',
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                FilledButton(
                                  onPressed: _saving ? null : () => _saveProviderKey(id),
                                  child: const Text('Guardar'),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                OutlinedButton.icon(
                                  onPressed: (!configured || _testing == id) ? null : () => _testProvider(id),
                                  icon: _testing == id
                                      ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                                      : const Icon(Icons.bolt, size: 16),
                                  label: const Text('Probar'),
                                ),
                                const Spacer(),
                                if (hasDb)
                                  TextButton.icon(
                                    onPressed: _saving ? null : () => _clearProviderKey(id),
                                    icon: const Icon(Icons.delete_outline, size: 16, color: AppColors.error),
                                    label: const Text('Quitar BD', style: TextStyle(color: AppColors.error)),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}

// Keep unused reference helper clean for AIService import
Future<void> testQuickAI(BuildContext context) async {
  final res = await AIService.testConnection();
  if (context.mounted) toast(context, 'IA lista: ${res['provider']}');
}

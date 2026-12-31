import 'package:flutter/material.dart';

import '../ai.dart';
import '../api.dart';
import '../design_system.dart';
import '../models.dart';
import '../widgets/nova_logo.dart';
import '../widgets/update_sheet.dart';

class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  Future<void> _testConnection(BuildContext context) async {
    try {
      await Api.getMap('/settings');
      if (context.mounted) toast(context, 'Conexión correcta con el servidor');
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
    }
  }

  Future<void> _changePassword(BuildContext context) async {
    final current = await textPrompt(context,
        title: 'Cambiar contraseña', label: 'Contraseña actual', obscure: true);
    if (current == null || !context.mounted) return;
    final next = await textPrompt(context,
        title: 'Nueva contraseña',
        label: 'Nueva contraseña (mínimo 8 caracteres)',
        obscure: true);
    if (next == null || !context.mounted) return;
    if (next.length < 8) {
      toast(context, 'La contraseña debe tener al menos 8 caracteres',
          error: true);
      return;
    }
    try {
      await Api.put('/auth/password', {
        'current_password': current,
        'new_password': next,
      });
      if (context.mounted) toast(context, 'Contraseña actualizada');
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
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
    final ok = await confirmDialog(
      context,
      title: 'Cerrar sesión',
      message: '¿Deseas salir de la aplicación?',
      confirmLabel: 'Salir',
      danger: true,
    );
    if (ok) await Session.clear();
  }

  Future<void> _seedDemo(BuildContext context) async {
    final ok = await confirmDialog(
      context,
      title: 'Cargar datos de demostración',
      message: 'Se crearán productos 3D, clientes, ventas, entregas y proveedores de ejemplo si aún no existen.',
      confirmLabel: 'Cargar',
    );
    if (!ok || !context.mounted) return;
    try {
      final res = await Api.post('/settings/seed-demo');
      if (context.mounted) toast(context, 'Datos demo listos: $res');
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ListView(
      primary: false,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
      children: [
        StaggeredReveal(
          index: 0,
          child: HeroBanner(
            title: Session.roleLabel,
            subtitle: Session.name.isEmpty ? 'Usuario' : Session.name,
            trailing: const NovaLogo(size: 150, animated: true),
          ),
        ),
        const SizedBox(height: 20),
        const SectionHeader(title: 'Apariencia'),
        const SizedBox(height: 10),
        StaggeredReveal(
          index: 1,
          child: ValueListenableBuilder<ThemeMode>(
            valueListenable: Session.themeNotifier,
            builder: (context, mode, _) => AppCard(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              child: RadioGroup<ThemeMode>(
                groupValue: mode,
                onChanged: (v) {
                  if (v != null) Session.setTheme(v);
                },
                child: Column(
                  children: [
                    for (final option in [
                      [ThemeMode.light, Icons.light_mode_outlined, 'Claro'],
                      [ThemeMode.dark, Icons.dark_mode_outlined, 'Oscuro'],
                      [ThemeMode.system, Icons.brightness_auto_outlined, 'Sistema'],
                    ])
                      RadioListTile<ThemeMode>(
                        contentPadding: EdgeInsets.zero,
                        value: option[0] as ThemeMode,
                        title: Row(
                          children: [
                            Icon(option[1] as IconData,
                                size: 20, color: scheme.onSurfaceVariant),
                            const SizedBox(width: 10),
                            Text(option[2] as String),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
        if (Session.role == 'admin') ...[
          const SizedBox(height: 20),
          const SectionHeader(title: 'Centro de Llaves IA'),
          const SizedBox(height: 10),
          StaggeredReveal(
            index: 2,
            child: AppCard(
              padding: EdgeInsets.zero,
              child: ListTile(
                leading: const Icon(Icons.vpn_key_outlined, color: AppColors.brand),
                title: const Text('Administrar llaves de IA'),
                subtitle: const Text('Ver guardadas/faltantes · Gemini, OpenAI, Groq, Cohere'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _configureAI(context),
              ),
            ),
          ),
        ],
        const SizedBox(height: 20),
        const SectionHeader(title: 'Cuenta y actualizaciones'),
        const SizedBox(height: 10),
        StaggeredReveal(
          index: 3,
          child: AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.rocket_launch_outlined, color: AppColors.brand),
                  title: const Text('Buscar actualizaciones (GitHub)'),
                  subtitle: const Text('Leija05/Muebleria · Versión v2.0.0'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => showUpdateCenterSheet(context),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.key_outlined),
                  title: const Text('Cambiar contraseña'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _changePassword(context),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.wifi_tethering_outlined),
                  title: const Text('Probar conexión'),
                  subtitle: Text(apiUrl,
                      style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant)),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _testConnection(context),
                ),
                if (Session.role == 'admin') ...[
                  const Divider(height: 1),
                  ListTile(
                    leading: const Icon(Icons.dataset_outlined),
                    title: const Text('Cargar datos de demostración'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _seedDemo(context),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        OutlinedButton.icon(
          onPressed: () => _logout(context),
          icon: const Icon(Icons.logout_outlined),
          label: const Text('Cerrar sesión'),
          style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.error,
              side: const BorderSide(color: AppColors.error),
              padding: const EdgeInsets.symmetric(vertical: 14)),
        ),
        const SizedBox(height: 16),
        Text(
          'Nova Furniture · Gestión móvil v2.0',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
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
                  setState(() => _preferred = v);
                  await Api.put('/settings', {'ai_provider': v});
                  if (context.mounted) toast(context, 'Prioridad actualizada');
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

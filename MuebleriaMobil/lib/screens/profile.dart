import 'package:flutter/material.dart';

import '../ai.dart';
import '../api.dart';
import '../design_system.dart';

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
    final settings = await Api.getMap('/settings');
    if (!context.mounted) return;
    String provider = '${settings['ai_provider'] ?? 'gemini'}';
    final model = TextEditingController(text: '${settings['ai_model'] ?? 'gemini-2.5-flash'}');
    final key = TextEditingController();
    final hasKey = settings['has_ai_api_key'] == true;
    try {
      final saved = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setState) => AlertDialog(
            title: const Text('Configuración de IA'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (hasKey)
                    const Align(
                      alignment: Alignment.centerLeft,
                      child: Padding(
                        padding: EdgeInsets.only(bottom: 10),
                        child: Text('Ya hay una llave guardada. Déjala vacía para conservarla.',
                            style: TextStyle(fontSize: 12)),
                      ),
                    ),
                  DropdownButtonFormField<String>(
                    initialValue: provider,
                    decoration: fieldDecoration('Proveedor'),
                    items: const [
                      DropdownMenuItem(value: 'gemini', child: Text('Google Gemini')),
                      DropdownMenuItem(value: 'openai', child: Text('OpenAI')),
                    ],
                    onChanged: (v) => setState(() => provider = v ?? 'gemini'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: model,
                    decoration: fieldDecoration('Modelo', hint: 'gemini-2.5-flash'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: key,
                    obscureText: true,
                    decoration: fieldDecoration('API Key', hint: hasKey ? '•••••••• (guardada)' : 'Pega tu API key'),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Cancelar')),
              FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('Guardar'),
              ),
            ],
          ),
        ),
      );
      if (saved != true || !context.mounted) return;
      await Api.put('/settings', {
        'ai_provider': provider,
        'ai_model': model.text.trim(),
        if (key.text.trim().isNotEmpty) 'ai_api_key': key.text.trim(),
      });
      if (context.mounted) toast(context, 'Configuración de IA guardada');
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
    } finally {
      model.dispose();
      key.dispose();
    }
  }

  Future<void> _testAI(BuildContext context) async {
    try {
      final res = await AIService.testConnection();
      if (context.mounted) {
        toast(context, 'IA conectada: ${res['provider']} · ${res['model']}');
      }
    } catch (e) {
      if (context.mounted) toast(context, e, error: true);
    }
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
      message: 'Se crearán productos y clientes de ejemplo si aún no existen.',
      confirmLabel: 'Cargar',
    );
    if (!ok || !context.mounted) return;
    try {
      final res = await Api.post('/settings/seed-demo');
      if (context.mounted) toast(context, 'Datos cargados: $res');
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
        AppCard(
          padding: const EdgeInsets.all(20),
          child: Row(
            children: [
              CircleAvatar(
                radius: 30,
                backgroundColor: scheme.primaryContainer,
                child: Icon(Icons.person, size: 32,
                    color: scheme.onPrimaryContainer),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      Session.name.isEmpty ? 'Usuario' : Session.name,
                      style: const TextStyle(
                          fontSize: 18, fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 4),
                    StatusChip(
                      label: Session.roleLabel,
                      color: scheme.primary,
                      compact: true,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        const SectionHeader(title: 'Apariencia'),
        const SizedBox(height: 10),
        ValueListenableBuilder<ThemeMode>(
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
        if (Session.role == 'admin') ...[
          const SizedBox(height: 20),
          const SectionHeader(title: 'Inteligencia artificial'),
          const SizedBox(height: 10),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.auto_awesome),
                  title: const Text('Configurar API Key de IA'),
                  subtitle: const Text('Gemini u OpenAI · foto a modelo 3D'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _configureAI(context),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.wifi_tethering_outlined),
                  title: const Text('Probar conexión de IA'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _testAI(context),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 20),
        const SectionHeader(title: 'Cuenta'),
        const SizedBox(height: 10),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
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
          'Nova Furniture · Gestión móvil v1.0',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

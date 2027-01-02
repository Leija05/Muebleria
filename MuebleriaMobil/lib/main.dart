import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'api.dart';
import 'design_system.dart';
import 'screens/home.dart';
import 'screens/license_gate.dart';
import 'screens/login.dart';
import 'services/mobile_updater.dart';
import 'widgets/splash_loader.dart';
import 'widgets/update_sheet.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Session.load();
  runApp(const MuebleriaApp());
}

class MuebleriaApp extends StatelessWidget {
  final bool bypassLicense;
  final bool skipSplash;

  const MuebleriaApp({super.key, this.bypassLicense = false, this.skipSplash = false});

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<ThemeMode>(
        valueListenable: Session.themeNotifier,
        builder: (context, mode, _) => ValueListenableBuilder<String?>(
          valueListenable: Session.tokenNotifier,
          builder: (context, token, _) {
            final appBody = bypassLicense
                ? (token == null || token.isEmpty ? const Login() : const Home())
                : LicenseGate(
                    child: token == null || token.isEmpty ? const Login() : const Home(),
                  );
            return MaterialApp(
              title: 'Nova Furniture',
              scaffoldMessengerKey: rootScaffoldMessengerKey,
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              themeMode: mode,
              home: SplashLoader(
                skip: skipSplash || bypassLicense,
                child: _AutoUpdateWatcher(
                  enabled: !skipSplash && !bypassLicense && !kIsWeb,
                  child: appBody,
                ),
              ),
            );
          },
        ),
      );
}

class _AutoUpdateWatcher extends StatefulWidget {
  final bool enabled;
  final Widget child;

  const _AutoUpdateWatcher({required this.enabled, required this.child});

  @override
  State<_AutoUpdateWatcher> createState() => _AutoUpdateWatcherState();
}

class _AutoUpdateWatcherState extends State<_AutoUpdateWatcher> {
  @override
  void initState() {
    super.initState();
    if (widget.enabled && !MobileUpdater.startupCheckAttempted) {
      MobileUpdater.startupCheckAttempted = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _runAutoUpdate());
    }
  }

  Future<void> _runAutoUpdate() async {
    await Future<void>.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    try {
      final info = await MobileUpdater.checkForApkUpdate();
      if (!mounted || !info.hasUpdate) return;
      if (await MobileUpdater.isVersionDismissed(info.latestVersion)) return;
      if (!mounted) return;
      await showUpdateCenterSheet(
        context,
        initialUpdate: info,
        autoStartDownload: true,
      );
    } catch (_) {
      // Verificación silenciosa en arranque
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

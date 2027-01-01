import 'package:flutter/material.dart';

import 'api.dart';
import 'design_system.dart';
import 'screens/home.dart';
import 'screens/license_gate.dart';
import 'screens/login.dart';
import 'widgets/splash_loader.dart';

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
                child: appBody,
              ),
            );
          },
        ),
      );
}

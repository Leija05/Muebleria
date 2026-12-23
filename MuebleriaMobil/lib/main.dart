import 'package:flutter/material.dart';

import 'api.dart';
import 'design_system.dart';
import 'screens/home.dart';
import 'screens/login.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Session.load();
  runApp(const MuebleriaApp());
}

class MuebleriaApp extends StatelessWidget {
  const MuebleriaApp({super.key});

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<ThemeMode>(
        valueListenable: Session.themeNotifier,
        builder: (context, mode, _) => ValueListenableBuilder<String?>(
          valueListenable: Session.tokenNotifier,
          builder: (context, token, _) => MaterialApp(
            title: 'Mueblería Móvil',
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light(),
            darkTheme: AppTheme.dark(),
            themeMode: mode,
            home: token == null || token.isEmpty ? const Login() : const Home(),
          ),
        ),
      );
}

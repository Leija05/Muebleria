import 'package:flutter/material.dart';
import 'api.dart';
import 'design_system.dart';
import 'screens/login.dart';
import 'screens/home.dart';
import 'screens/deliveries.dart';
import 'screens/sales.dart';
import 'screens/inventory.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Session.load();
  runApp(const MuebleriaApp());
}

class MuebleriaApp extends StatelessWidget {
  const MuebleriaApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Mueblería',
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: AppColors.colorScheme,
          textTheme: AppTexts.lightTextTheme,
          scaffoldBackgroundColor: AppColors.colorScheme.background,
          appBarTheme: const AppBarTheme(
            backgroundColor: Colors.transparent,
            foregroundColor: Color(0xFF212121),
            elevation: 0,
          ),
          elevatedButtonStyle: AppButtons.filledButtonStyle,
          outlinedButtonStyle: AppButtons.outlinedButtonStyle,
        ),
        darkTheme: ThemeData(
          useMaterial3: true,
          colorScheme: AppColors.darkColorScheme,
          textTheme: AppTexts.darkTextTheme,
          scaffoldBackgroundColor: AppColors.darkColorScheme.background,
          appBarTheme: const AppBarTheme(
            backgroundColor: Colors.transparent,
            foregroundColor: Color(0xFFE0E0E0),
            elevation: 0,
          ),
          elevatedButtonStyle: AppButtons.filledButtonStyleDark,
          outlinedButtonStyle: AppButtons.outlinedButtonStyleDark,
        ),
        themeMode: ThemeMode.values[Session.themeModeIndex],
        home: Session.token == null ? const Login() : const Home(),
      );
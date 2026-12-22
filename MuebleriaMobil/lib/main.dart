import 'package:flutter/material.dart';
import 'api.dart';
import 'screens/deliveries.dart';
import 'screens/sales.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Session.load();
  runApp(const App());
}

class App extends StatelessWidget {
  const App({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Mueblería',
        theme: ThemeData(colorSchemeSeed: const Color(0xFFB4532A), useMaterial3: true),
        home: Session.token == null ? const Login() : const Home(),
      );
}

class Login extends StatefulWidget {
  const Login({super.key});
  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  final user = TextEditingController();
  final password = TextEditingController();
  bool busy = false;

  Future<void> enter() async {
    setState(() => busy = true);
    try {
      await Session.save(await api('/login', body: {'username': user.text.trim(), 'password': password.text}));
      if (mounted) {
        Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const Home()));
      }
    } catch (e) {
      if (mounted) toast(context, e);
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(32), children: [
            Text('Mueblería', style: Theme.of(context).textTheme.headlineMedium),
            TextField(controller: user, decoration: const InputDecoration(labelText: 'Usuario')),
            TextField(controller: password, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña')),
            const SizedBox(height: 24),
            FilledButton(onPressed: busy ? null : enter, child: const Text('Entrar')),
          ]),
        ),
      );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int index = 0;

  @override
  Widget build(BuildContext context) {
    final pages = <(String, IconData, Widget)>[
      if (Session.can(['repartidor', 'bodega', 'vendedor']))
        ('Entregas', Icons.local_shipping, const Deliveries()),
      if (Session.can(['vendedor', 'cobrador', 'bodega']))
        ('Ventas', Icons.receipt_long, const Sales()),
      if (Session.can(['cobrador'])) ('Cobranza', Icons.payments, const Collections()),
      ('Inventario', Icons.chair, const Inventory()),
    ];
    final page = pages[index];
    return Scaffold(
      appBar: AppBar(title: Text(page.$1), actions: [
        IconButton(
          icon: const Icon(Icons.logout),
          tooltip: 'Salir',
          onPressed: () async {
            await Session.clear();
            if (context.mounted) {
              Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const Login()));
            }
          },
        ),
      ]),
      body: KeyedSubtree(key: ValueKey(page.$1), child: page.$3),
      bottomNavigationBar: pages.length < 2
          ? null
          : NavigationBar(
              selectedIndex: index,
              onDestinationSelected: (i) => setState(() => index = i),
              destinations: [for (final p in pages) NavigationDestination(icon: Icon(p.$2), label: p.$1)],
            ),
    );
  }
}

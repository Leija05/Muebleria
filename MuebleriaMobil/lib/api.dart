import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// 10.0.2.2 es "tu computadora" vista desde el emulador de Android.
/// En un teléfono real usa: flutter run --dart-define=API_URL=http://IP-DE-TU-PC:8000
const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:8000');

class Session {
  static String? token;
  static String role = '';
  static String name = '';

  static Future<void> load() async {
    final p = await SharedPreferences.getInstance();
    token = p.getString('token');
    role = p.getString('role') ?? '';
    name = p.getString('name') ?? '';
  }

  static Future<void> save(Map<String, dynamic> data) async {
    final p = await SharedPreferences.getInstance();
    await p.setString('token', data['token']);
    await p.setString('role', data['user']['role']);
    await p.setString('name', data['user']['name']);
    await load();
  }

  static Future<void> clear() async {
    (await SharedPreferences.getInstance()).clear();
    token = null;
  }

  static bool can(List<String> roles) => role == 'admin' || roles.contains(role);

  /// Theme mode index: 0 = light, 1 = dark, 2 = system
  static int get themeModeIndex => _themeModeIndex ??= () {
        if (brightness == Brightness.dark) return 1;
        return 0;
      }();

  static late final int _themeModeIndex;
}

Future<dynamic> api(String path, {Map<String, dynamic>? body}) async {
  final uri = Uri.parse('$apiUrl/api$path');
  final headers = {
    'Content-Type': 'application/json',
    if (Session.token != null) 'Authorization': 'Bearer ${Session.token}',
  };
  final res = await (body == null
          ? http.get(uri, headers: headers)
          : http.post(uri, headers: headers, body: jsonEncode(body)))
      .timeout(const Duration(seconds: 15));
  final data = jsonDecode(utf8.decode(res.bodyBytes));
  if (res.statusCode >= 400) throw Exception(data['error'] ?? 'No se pudo completar');
  return data;
}

String mxn(dynamic n) => '\$${(n as num? ?? 0).toStringAsFixed(2)}';

void toast(BuildContext context, Object message) => ScaffoldMessenger.of(context)
    .showSnackBar(SnackBar(content: Text('$message'.replaceFirst('Exception: ', ''))));

/// Lista con búsqueda opcional, carga, error y "deslizar para actualizar".
class RemoteList extends StatefulWidget {
  const RemoteList({super.key, required this.path, required this.item, this.search = false});
  final String path;
  final bool search;
  final Widget Function(BuildContext, Map<String, dynamic>, VoidCallback reload) item;

  @override
  State<RemoteList> createState() => _RemoteListState();
}

class _RemoteListState extends State<RemoteList> {
  String query = '';
  late Future<dynamic> future = _fetch();

  Future<dynamic> _fetch() =>
      api(widget.search ? '${widget.path}?q=${Uri.encodeQueryComponent(query)}' : widget.path);

  void reload() {
    if (mounted) setState(() { future = _fetch(); });
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        if (widget.search)
          Padding(
            padding: const EdgeInsets.all(8),
            child: TextField(
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Buscar'),
              onSubmitted: (v) { query = v; reload(); },
            ),
          ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () async => reload(),
            child: FutureBuilder(
              future: future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) {
                  return const Center(child: CircularProgressIndicator());
                }
                final rows = snap.hasError ? [] : snap.data as List;
                if (rows.isEmpty) {
                  return ListView(padding: const EdgeInsets.all(24), children: [
                    Text(snap.hasError ? '${snap.error}' : 'Sin registros', textAlign: TextAlign.center),
                  ]);
                }
                return ListView.builder(
                  itemCount: rows.length,
                  itemBuilder: (context, i) => widget.item(context, rows[i], reload),
                );
              },
            ),
          ),
        ),
      ]);
}

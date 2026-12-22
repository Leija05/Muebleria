import 'dart:convert';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api.dart';

class Deliveries extends StatelessWidget {
  const Deliveries({super.key});

  Future<void> setStatus(BuildContext context, int id, Map<String, dynamic> body, VoidCallback reload) async {
    try {
      await api('/deliveries/$id/status', body: body);
      reload();
    } catch (e) {
      if (context.mounted) toast(context, e);
    }
  }

  @override
  Widget build(BuildContext context) => RemoteList(
        path: '/deliveries',
        item: (context, d, reload) {
          final open = ['programada', 'en_ruta'].contains(d['status']) && Session.can(['repartidor', 'bodega']);
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${d['stop_order']}. ${d['customer']}', style: Theme.of(context).textTheme.titleMedium),
                Text('Folio ${d['sale_id']} · ${d['scheduled_date']} · ${d['route'] ?? 'sin ruta'} · ${d['status']}'),
                Text('${d['address']}'),
                Text('Lleva: ${d['detail']}'),
                Wrap(spacing: 8, children: [
                  TextButton.icon(
                    icon: const Icon(Icons.map),
                    label: const Text('Mapa'),
                    onPressed: () => launchUrl(
                        Uri.https('www.google.com', '/maps/search/', {'api': '1', 'query': '${d['address']}'}),
                        mode: LaunchMode.externalApplication),
                  ),
                  TextButton.icon(
                    icon: const Icon(Icons.call),
                    label: const Text('Llamar'),
                    onPressed: () => launchUrl(Uri(scheme: 'tel', path: '${d['phone']}')),
                  ),
                  if (open && d['status'] == 'programada')
                    TextButton(
                        onPressed: () => setStatus(context, d['id'], {'status': 'en_ruta'}, reload),
                        child: const Text('En ruta')),
                  if (open)
                    FilledButton(
                        onPressed: () async {
                          final ok = await Navigator.push<bool>(context,
                              MaterialPageRoute(builder: (_) => SignDelivery(id: d['id'])));
                          if (ok == true) reload();
                        },
                        child: const Text('Entregar')),
                  if (open)
                    TextButton(
                        onPressed: () async {
                          final why = await ask(context, '¿Por qué no se entregó?');
                          if (why != null && why.isNotEmpty && context.mounted) {
                            await setStatus(context, d['id'], {'status': 'fallida', 'notes': why}, reload);
                          }
                        },
                        child: const Text('No se pudo')),
                ]),
              ]),
            ),
          );
        },
      );
}

Future<String?> ask(BuildContext context, String title, {TextInputType? keyboard}) {
  var value = '';
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(autofocus: true, keyboardType: keyboard, onChanged: (v) => value = v),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(onPressed: () => Navigator.pop(context, value.trim()), child: const Text('Aceptar')),
      ],
    ),
  );
}

/// Nombre de quien recibe y firma con el dedo.
class SignDelivery extends StatefulWidget {
  const SignDelivery({super.key, required this.id});
  final int id;
  @override
  State<SignDelivery> createState() => _SignDeliveryState();
}

class _SignDeliveryState extends State<SignDelivery> {
  static const size = Size(320, 180);
  final name = TextEditingController();
  final points = <Offset?>[];
  final paidAmount = TextEditingController();
  bool paid = false;
  bool busy = false;

  Future<void> save() async {
    if (name.text.trim().isEmpty || points.isEmpty) {
      toast(context, 'Faltan el nombre y la firma');
      return;
    }
    final value = double.tryParse(paidAmount.text.replaceAll(',', ''));
    if (paid && paidAmount.text.isNotEmpty && (value == null || value <= 0)) {
      toast(context, 'Revisa el monto');
      return;
    }
    setState(() => busy = true);
    try {
      final recorder = ui.PictureRecorder();
      SignaturePainter(points).paint(Canvas(recorder), size);
      final image = await recorder.endRecording().toImage(size.width.toInt(), size.height.toInt());
      final png = await image.toByteData(format: ui.ImageByteFormat.png);
      await api('/deliveries/${widget.id}/status', body: {
        'status': 'entregada',
        'received_by': name.text.trim(),
        'signature': base64Encode(png!.buffer.asUint8List()),
        'paid': paid,
        if (paid && value != null) 'paid_amount': value,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        toast(context, e);
        setState(() => busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Confirmar entrega')),
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: ListView(children: [
            TextField(controller: name, decoration: const InputDecoration(labelText: '¿Quién recibe?')),
            const SizedBox(height: 16),
            const Text('Firma'),
            Center(child: Container(
              decoration: BoxDecoration(border: Border.all()),
              child: GestureDetector(
                onVerticalDragStart: (d) => setState(() => points.add(d.localPosition)),
                onVerticalDragUpdate: (d) => setState(() => points.add(d.localPosition)),
                onVerticalDragEnd: (_) => points.add(null),
                onHorizontalDragStart: (d) => setState(() => points.add(d.localPosition)),
                onHorizontalDragUpdate: (d) => setState(() => points.add(d.localPosition)),
                onHorizontalDragEnd: (_) => points.add(null),
                child: ClipRect(child: CustomPaint(size: size, painter: SignaturePainter(points))),
              ),
            )),
            TextButton(onPressed: () => setState(points.clear), child: const Text('Borrar firma')),
            SwitchListTile(
              title: const Text('El cliente pagó'),
              subtitle: const Text('Solo es un aviso; la oficina captura el pago.'),
              value: paid,
              onChanged: (v) => setState(() => paid = v),
            ),
            if (paid)
              TextField(
                controller: paidAmount,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Cuánto pagó (opcional)'),
              ),
            FilledButton(onPressed: busy ? null : save, child: const Text('Entregado')),
          ]),
        ),
      );
}

class SignaturePainter extends CustomPainter {
  SignaturePainter(this.points);
  final List<Offset?> points;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = Colors.black
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i + 1 < points.length; i++) {
      final a = points[i], b = points[i + 1];
      if (a != null && b != null) canvas.drawLine(a, b, pen);
    }
  }

  @override
  bool shouldRepaint(SignaturePainter old) => true;
}

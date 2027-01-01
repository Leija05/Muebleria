import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' show ImageByteFormat;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';

class SignaturePad extends StatefulWidget {
  const SignaturePad({super.key});

  @override
  State<SignaturePad> createState() => SignaturePadState();
}

class SignaturePadState extends State<SignaturePad> {
  final GlobalKey _paintKey = GlobalKey();
  final List<List<Offset>> _strokes = [];
  List<Offset>? _current;

  bool get hasSignature => _strokes.any((stroke) => stroke.length > 1) ||
      (_current?.length ?? 0) > 1;

  void _start(DragStartDetails details, RenderBox box) {
    final point = box.globalToLocal(details.globalPosition);
    if (!_inside(point, box.size)) return;
    setState(() {
      _current = [point];
      _strokes.add(_current!);
    });
  }

  void _move(DragUpdateDetails details, RenderBox box) {
    final point = box.globalToLocal(details.globalPosition);
    if (!_inside(point, box.size)) {
      if (_current != null) {
        setState(() => _current = null);
      }
      return;
    }
    setState(() {
      if (_current == null) {
        _current = [point];
        _strokes.add(_current!);
      } else {
        _current!.add(point);
      }
    });
  }

  bool _inside(Offset point, Size size) =>
      point.dx >= 0 && point.dy >= 0 && point.dx <= size.width && point.dy <= size.height;

  void _finish() => setState(() => _current = null);

  void clear() => setState(() {
        _strokes.clear();
        _current = null;
      });

  Future<String?> exportDataUrl() async {
    if (!hasSignature) return null;
    final renderObject = _paintKey.currentContext?.findRenderObject();
    if (renderObject is! RenderRepaintBoundary ||
        !renderObject.hasSize ||
        renderObject.size.isEmpty) {
      return null;
    }
    final image = await renderObject.toImage(pixelRatio: 2);
    final bytes = await image.toByteData(format: ImageByteFormat.png);
    image.dispose();
    if (bytes == null) return null;
    final png = Uint8List.view(
      bytes.buffer,
      bytes.offsetInBytes,
      bytes.lengthInBytes,
    );
    return 'data:image/png;base64,${base64Encode(png)}';
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text('Firma de quien recibe',
                  style: TextStyle(fontWeight: FontWeight.w700)),
            ),
            TextButton.icon(
              onPressed: hasSignature ? clear : null,
              icon: const Icon(Icons.refresh, size: 17),
              label: const Text('Borrar'),
            ),
          ],
        ),
        RepaintBoundary(
          key: _paintKey,
          child: SizedBox(
            width: double.infinity,
            height: 150,
            child: RawGestureDetector(
              behavior: HitTestBehavior.opaque,
              gestures: <Type, GestureRecognizerFactory<_EagerSignatureRecognizer>>{
                _EagerSignatureRecognizer:
                    GestureRecognizerFactoryWithHandlers<_EagerSignatureRecognizer>(
                  () => _EagerSignatureRecognizer(),
                  (recognizer) {
                    recognizer.onStartPos = (pos) {
                      final render = _paintKey.currentContext?.findRenderObject();
                      if (render is RenderBox && render.hasSize) {
                        _start(DragStartDetails(globalPosition: pos), render);
                      }
                    };
                    recognizer.onMovePos = (pos) {
                      final render = _paintKey.currentContext?.findRenderObject();
                      if (render is RenderBox && render.hasSize) {
                        _move(
                          DragUpdateDetails(globalPosition: pos, delta: Offset.zero),
                          render,
                        );
                      }
                    };
                    recognizer.onEndPos = _finish;
                  },
                ),
              },
              child: ClipRect(
                child: CustomPaint(
                  painter: _SignaturePainter(_strokes, scheme),
                  child: const SizedBox.expand(),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 4),
        Text('El cliente debe firmar dentro del recuadro.',
            style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
      ],
    );
  }
}

class _SignaturePainter extends CustomPainter {
  final List<List<Offset>> strokes;
  final ColorScheme scheme;

  const _SignaturePainter(this.strokes, this.scheme);

  @override
  void paint(Canvas canvas, Size size) {
    final rrect = RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(12));
    canvas.save();
    canvas.clipRRect(rrect);
    canvas.drawRRect(rrect, Paint()..color = Colors.white);
    final border = Paint()
      ..color = scheme.outlineVariant
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;
    canvas.drawRRect(rrect, border);
    if (strokes.isEmpty) {
      final tp = TextPainter(
        text: const TextSpan(
          text: 'Firme dentro del recuadro',
          style: TextStyle(color: Color(0xFF9E9289), fontSize: 12.5, fontWeight: FontWeight.w500),
        ),
        textDirection: TextDirection.ltr,
      )..layout(maxWidth: size.width - 24);
      tp.paint(canvas, Offset((size.width - tp.width) / 2, (size.height - tp.height) / 2));
    }
    final ink = Paint()
      ..color = const Color(0xFF211A16)
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;
    for (final stroke in strokes) {
      if (stroke.isEmpty) continue;
      if (stroke.length == 1) {
        canvas.drawCircle(stroke.first, 1.3, ink..style = PaintingStyle.fill);
        ink.style = PaintingStyle.stroke;
        continue;
      }
      final path = Path()..moveTo(stroke.first.dx, stroke.first.dy);
      for (final point in stroke.skip(1)) {
        path.lineTo(point.dx, point.dy);
      }
      canvas.drawPath(path, ink);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _SignaturePainter oldDelegate) => true;
}

class _EagerSignatureRecognizer extends OneSequenceGestureRecognizer {
  void Function(Offset globalPos)? onStartPos;
  void Function(Offset globalPos)? onMovePos;
  VoidCallback? onEndPos;

  @override
  void addAllowedPointer(PointerDownEvent event) {
    startTrackingPointer(event.pointer, event.transform);
    resolve(GestureDisposition.accepted);
    onStartPos?.call(event.position);
  }

  @override
  void handleEvent(PointerEvent event) {
    if (event is PointerMoveEvent) {
      onMovePos?.call(event.position);
    } else if (event is PointerUpEvent || event is PointerCancelEvent) {
      stopTrackingPointer(event.pointer);
      onEndPos?.call();
    }
  }

  @override
  void didStopTrackingLastPointer(int pointer) {}

  @override
  String get debugDescription => 'eager signature pan';
}

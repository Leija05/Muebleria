import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import '../api.dart';

class SplashLoader extends StatefulWidget {
  final Widget child;
  final bool skip;

  const SplashLoader({
    super.key,
    required this.child,
    this.skip = false,
  });

  @override
  State<SplashLoader> createState() => _SplashLoaderState();
}

class _SplashLoaderState extends State<SplashLoader> with TickerProviderStateMixin {
  late final AnimationController _drawCtrl;
  late final AnimationController _glowCtrl;
  late final AnimationController _orbitCtrl;
  bool _drawn = false;
  bool _serverReady = false;
  bool _ready = false;
  int _elapsedSec = 0;
  Timer? _secTimer;

  @override
  void initState() {
    super.initState();
    _ready = widget.skip;
    _drawCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2100),
    )..addStatusListener((status) {
        if (status == AnimationStatus.completed && mounted) {
          setState(() => _drawn = true);
          _glowCtrl.repeat(reverse: true);
        }
      });
    _glowCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1300),
    );
    _orbitCtrl = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 12),
    );

    if (!widget.skip) {
      _drawCtrl.forward();
      _orbitCtrl.repeat();
      _secTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted) setState(() => _elapsedSec++);
      });
      _wakeServer();
    }
  }

  Future<void> _wakeServer() async {
    final start = DateTime.now();
    final healthUri = Uri.parse('$apiUrl/api/health');
    while (mounted) {
      try {
        final res = await http.get(healthUri).timeout(const Duration(seconds: 5));
        if (res.statusCode >= 200 && res.statusCode < 500) {
          if (mounted) setState(() => _serverReady = true);
          break;
        }
      } catch (_) {
        // Despertando servicio en la nube
      }
      if (DateTime.now().difference(start).inSeconds >= 60) break;
      await Future<void>.delayed(const Duration(milliseconds: 1500));
    }
    final remainingMs = 3000 - DateTime.now().difference(start).inMilliseconds;
    if (remainingMs > 0) {
      await Future<void>.delayed(Duration(milliseconds: remainingMs));
    }
    if (mounted) setState(() => _ready = true);
  }

  @override
  void dispose() {
    _secTimer?.cancel();
    _drawCtrl.dispose();
    _glowCtrl.dispose();
    _orbitCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_ready) return widget.child;

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Stack(
        fit: StackFit.expand,
        children: [
          BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
            child: Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [Color(0xD817120F), Color(0xCC211914), Color(0xE0120E0C)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
              ),
            ),
          ),
          Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SizedBox(
                    width: 320,
                    height: 184,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        AnimatedBuilder(
                          animation: _orbitCtrl,
                          builder: (context, _) {
                            final angle = _orbitCtrl.value * 2 * math.pi;
                            return Stack(
                              alignment: Alignment.center,
                              children: [
                                Transform.rotate(
                                  angle: angle,
                                  child: Container(
                                    width: 176,
                                    height: 176,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(color: Colors.amber.withValues(alpha: 0.14), width: 1),
                                    ),
                                  ),
                                ),
                                Transform.rotate(
                                  angle: -angle * 1.4,
                                  child: Container(
                                    width: 138,
                                    height: 138,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(color: const Color(0xFFB4532A).withValues(alpha: 0.28), width: 1.2),
                                    ),
                                  ),
                                ),
                              ],
                            );
                          },
                        ),
                        AnimatedBuilder(
                          animation: Listenable.merge([_drawCtrl, _glowCtrl]),
                          builder: (context, _) {
                            return CustomPaint(
                              size: const Size(310, 130),
                              painter: _NovaSvgDrawPainter(
                                progress: Curves.easeInOutCubic.transform(_drawCtrl.value),
                                glow: _drawn ? (0.45 + 0.55 * _glowCtrl.value) : 0.0,
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  AnimatedOpacity(
                    duration: const Duration(milliseconds: 450),
                    opacity: _drawn ? 1.0 : 0.78,
                    child: Column(
                      children: [
                        Text(
                          _serverReady
                              ? 'SISTEMA CONECTADO'
                              : _drawn
                                  ? 'INICIANDO SISTEMA...'
                                  : 'PREPARANDO ESPACIO...',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.8,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          _elapsedSec >= 4 && !_serverReady
                              ? 'Activando servicios en la nube (${_elapsedSec}s), un momento...'
                              : 'Cargando módulos, catálogo 3D y licencias',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                        const SizedBox(height: 14),
                        SizedBox(
                          width: 210,
                          child: ClipRRect(
                            borderRadius: const BorderRadius.all(Radius.circular(99)),
                            child: LinearProgressIndicator(
                              value: _serverReady ? 1.0 : null,
                              minHeight: 4,
                              backgroundColor: Colors.white12,
                              color: _serverReady ? const Color(0xFF34D399) : const Color(0xFFF6AD55),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          alignment: WrapAlignment.center,
                          children: [
                            _BootChip(label: 'Identidad', active: !_drawn, done: _drawn),
                            _BootChip(label: 'Nube y BD', active: _drawn && !_serverReady, done: _serverReady),
                            _BootChip(label: 'Listo', active: false, done: _serverReady),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SvgStrokeGroup {
  final List<Path> paths;
  final double strokeWidth;
  final double startAt;
  final double endAt;

  const _SvgStrokeGroup(this.paths, this.strokeWidth, this.startAt, this.endAt);
}

class _NovaSvgDrawPainter extends CustomPainter {
  final double progress;
  final double glow;

  _NovaSvgDrawPainter({required this.progress, required this.glow});

  static List<_SvgStrokeGroup> _buildGroups() {
    Path star(double cx, double cy, double r) => Path()
      ..moveTo(cx, cy - r)
      ..quadraticBezierTo(cx, cy, cx + r, cy)
      ..quadraticBezierTo(cx, cy, cx, cy + r)
      ..quadraticBezierTo(cx, cy, cx - r, cy)
      ..quadraticBezierTo(cx, cy, cx, cy - r)
      ..close();

    final sofa = <Path>[
      Path()
        ..moveTo(122, 228)
        ..lineTo(122, 208)
        ..cubicTo(122, 193, 135, 186, 155, 186)
        ..lineTo(315, 186)
        ..cubicTo(335, 186, 348, 193, 348, 208)
        ..lineTo(348, 228),
      Path()
        ..moveTo(122, 222)
        ..cubicTo(102, 222, 92, 238, 95, 262)
        ..cubicTo(98, 286, 112, 300, 135, 300)
        ..lineTo(335, 300)
        ..cubicTo(358, 300, 372, 286, 375, 262)
        ..cubicTo(378, 238, 368, 222, 348, 222),
      Path()
        ..moveTo(122, 222)
        ..cubicTo(132, 232, 135, 250, 138, 265)
        ..cubicTo(140, 275, 146, 280, 158, 280)
        ..lineTo(312, 280)
        ..cubicTo(324, 280, 330, 275, 332, 265)
        ..cubicTo(335, 250, 338, 232, 348, 222),
      Path()..moveTo(137, 254)..lineTo(333, 254),
      Path()
        ..moveTo(134, 236)
        ..cubicTo(165, 230, 205, 230, 235, 236)
        ..cubicTo(265, 230, 305, 230, 336, 236),
      Path()..moveTo(135, 300)..lineTo(118, 320)..lineTo(165, 300),
      Path()..moveTo(335, 300)..lineTo(352, 320)..lineTo(305, 300),
    ];

    final nova = <Path>[
      Path()
        ..moveTo(472, 260)
        ..lineTo(472, 180)
        ..cubicTo(472, 162, 490, 158, 502, 170)
        ..lineTo(578, 250)
        ..cubicTo(590, 262, 608, 258, 608, 240)
        ..lineTo(608, 160),
      Path()..addRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(642, 160, 128, 100), const Radius.circular(50))),
      Path()
        ..moveTo(798, 160)
        ..lineTo(852, 246)
        ..cubicTo(860, 258, 876, 258, 884, 246)
        ..lineTo(938, 160),
      Path()
        ..moveTo(948, 260)
        ..lineTo(1002, 174)
        ..cubicTo(1010, 162, 1026, 162, 1034, 174)
        ..lineTo(1088, 260),
      Path()..moveTo(998, 226)..lineTo(1068, 226),
    ];

    final furniture = <Path>[
      Path()
        ..moveTo(472, 322)
        ..lineTo(472, 302)
        ..cubicTo(472, 292, 480, 288, 490, 288)
        ..lineTo(528, 288),
      Path()..moveTo(472, 305)..lineTo(518, 305),
      Path()
        ..moveTo(548, 288)
        ..lineTo(548, 308)
        ..cubicTo(548, 318, 556, 322, 566, 322)
        ..lineTo(592, 322)
        ..cubicTo(602, 322, 610, 318, 610, 308)
        ..lineTo(610, 288),
      Path()
        ..moveTo(632, 322)
        ..lineTo(632, 288)
        ..lineTo(672, 288)
        ..cubicTo(682, 288, 688, 294, 688, 300)
        ..cubicTo(688, 306, 682, 310, 672, 310)
        ..lineTo(632, 310),
      Path()..moveTo(668, 310)..lineTo(688, 322),
      Path()
        ..moveTo(710, 322)
        ..lineTo(710, 293)
        ..cubicTo(710, 287, 716, 286, 721, 290)
        ..lineTo(755, 320)
        ..cubicTo(760, 324, 766, 323, 766, 317)
        ..lineTo(766, 288),
      Path()..moveTo(788, 288)..lineTo(788, 322),
      Path()..moveTo(810, 288)..lineTo(866, 288),
      Path()..moveTo(838, 288)..lineTo(838, 322),
      Path()
        ..moveTo(888, 288)
        ..lineTo(888, 308)
        ..cubicTo(888, 318, 896, 322, 906, 322)
        ..lineTo(932, 322)
        ..cubicTo(942, 322, 950, 318, 950, 308)
        ..lineTo(950, 288),
      Path()
        ..moveTo(972, 322)
        ..lineTo(972, 288)
        ..lineTo(1012, 288)
        ..cubicTo(1022, 288, 1028, 294, 1028, 300)
        ..cubicTo(1028, 306, 1022, 310, 1012, 310)
        ..lineTo(972, 310),
      Path()..moveTo(1008, 310)..lineTo(1028, 322),
      Path()
        ..moveTo(1098, 288)
        ..lineTo(1062, 288)
        ..cubicTo(1052, 288, 1048, 295, 1048, 305)
        ..cubicTo(1048, 315, 1052, 322, 1062, 322)
        ..lineTo(1098, 322),
      Path()..moveTo(1048, 305)..lineTo(1092, 305),
    ];

    final sparkles = <Path>[
      star(235, 112, 22),
      star(335, 140, 22),
      star(235, 352, 20),
    ];

    return [
      _SvgStrokeGroup(sofa, 6, 0.00, 0.55),
      _SvgStrokeGroup(nova, 14, 0.20, 0.72),
      _SvgStrokeGroup(furniture, 7, 0.42, 0.90),
      _SvgStrokeGroup(sparkles, 5, 0.68, 1.00),
    ];
  }

  static final List<_SvgStrokeGroup> _groups = _buildGroups();

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 1200.0;
    final sy = size.height / 500.0;
    final s = sx < sy ? sx : sy;

    canvas.save();
    canvas.translate((size.width - 1200 * s) / 2, (size.height - 500 * s) / 2);
    canvas.scale(s, s);

    for (final group in _groups) {
      final t = ((progress - group.startAt) / (group.endAt - group.startAt)).clamp(0.0, 1.0);
      if (t <= 0) continue;

      final mainPaint = Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = group.strokeWidth
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;

      final glowPaint = glow > 0
          ? (Paint()
            ..color = Color.fromRGBO(246, 173, 85, 0.55 * glow)
            ..style = PaintingStyle.stroke
            ..strokeWidth = group.strokeWidth + 8 * glow
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round
            ..maskFilter = MaskFilter.blur(BlurStyle.normal, 12 * glow))
          : null;

      for (final path in group.paths) {
        final partial = Path();
        for (final metric in path.computeMetrics()) {
          partial.addPath(metric.extractPath(0, metric.length * t), Offset.zero);
        }
        if (glowPaint != null) canvas.drawPath(partial, glowPaint);
        canvas.drawPath(partial, mainPaint);
      }
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _NovaSvgDrawPainter old) =>
      old.progress != progress || old.glow != glow;
}

class _BootChip extends StatelessWidget {
  final String label;
  final bool active;
  final bool done;

  const _BootChip({
    required this.label,
    required this.active,
    required this.done,
  });

  @override
  Widget build(BuildContext context) {
    final bg = done
        ? const Color(0xFF10B981).withValues(alpha: 0.18)
        : active
            ? const Color(0xFFF6AD55).withValues(alpha: 0.18)
            : Colors.white.withValues(alpha: 0.06);
    final border = done
        ? const Color(0xFF34D399).withValues(alpha: 0.5)
        : active
            ? const Color(0xFFF6AD55).withValues(alpha: 0.55)
            : Colors.white12;
    final fg = done
        ? const Color(0xFFA7F3D0)
        : active
            ? const Color(0xFFFDE68A)
            : Colors.white54;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        label,
        style: TextStyle(color: fg, fontSize: 10.5, fontWeight: FontWeight.w700),
      ),
    );
  }
}

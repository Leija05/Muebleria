import 'dart:async';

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
  late final AnimationController _sheenCtrl;
  late final AnimationController _exitCtrl;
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
      duration: const Duration(milliseconds: 1950),
    )..addStatusListener((status) {
        if (status == AnimationStatus.completed && mounted) {
          setState(() => _drawn = true);
          _glowCtrl.repeat(reverse: true);
          _sheenCtrl.repeat();
        }
      });
    _glowCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    );
    _sheenCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2200),
    );
    _exitCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 280),
      value: 1.0,
    );

    if (!widget.skip) {
      _drawCtrl.forward();
      _secTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted) setState(() => _elapsedSec++);
      });
      _wakeServer();
    }
  }

  Future<void> _wakeServer() async {
    final start = DateTime.now();
    final hasCachedSession = Session.token != null && Session.token!.isNotEmpty;
    final maxWaitSec = hasCachedSession ? 8 : 20;
    final minHoldMs = hasCachedSession ? 2200 : 2500;
    final healthUri = Uri.parse('$apiUrl/api/health');
    while (mounted) {
      try {
        final res = await http.get(healthUri).timeout(const Duration(seconds: 4));
        if (res.statusCode >= 200 && res.statusCode < 500) {
          if (mounted) setState(() => _serverReady = true);
          break;
        }
      } catch (_) {
        // Despertando servicio en la nube
      }
      if (DateTime.now().difference(start).inSeconds >= maxWaitSec) break;
      await Future<void>.delayed(const Duration(milliseconds: 1200));
    }
    final remainingMs = minHoldMs - DateTime.now().difference(start).inMilliseconds;
    if (remainingMs > 0) {
      await Future<void>.delayed(Duration(milliseconds: remainingMs));
    }
    if (!mounted) return;
    setState(() => _drawn = true);
    await _exitCtrl.reverse();
    if (mounted) setState(() => _ready = true);
  }

  @override
  void dispose() {
    _secTimer?.cancel();
    _drawCtrl.dispose();
    _glowCtrl.dispose();
    _sheenCtrl.dispose();
    _exitCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_ready) return widget.child;

    final logoWidth = (MediaQuery.sizeOf(context).width - 44).clamp(290.0, 520.0);
    return FadeTransition(
      opacity: _exitCtrl,
      child: Scaffold(
        backgroundColor: const Color(0xFF090706),
        body: Stack(
          fit: StackFit.expand,
          children: [
            Container(
              decoration: const BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment.center,
                  radius: 1.05,
                  colors: [
                    Color(0xFF311B11),
                    Color(0xFF140E0B),
                    Color(0xFF090706),
                  ],
                  stops: [0.0, 0.56, 1.0],
                ),
              ),
            ),
            Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 22),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    AnimatedBuilder(
                      animation: Listenable.merge([_drawCtrl, _glowCtrl, _sheenCtrl]),
                      builder: (context, _) {
                        final glowAlpha = _drawn ? (0.20 + 0.18 * _glowCtrl.value) : 0.08 * _drawCtrl.value;
                        final scale = _drawn ? (1.0 + 0.025 * Curves.easeOut.transform(_glowCtrl.value.clamp(0.0, 1.0))) : 1.0;
                        return Transform.scale(
                          scale: scale,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              boxShadow: [
                                BoxShadow(
                                  color: Color.fromRGBO(246, 173, 85, glowAlpha),
                                  blurRadius: 84,
                                  spreadRadius: 10,
                                ),
                              ],
                            ),
                            child: CustomPaint(
                              size: Size(logoWidth, logoWidth * 500 / 1200),
                              painter: _NovaSvgDrawPainter(
                                progress: Curves.easeInOutCubic.transform(_drawCtrl.value),
                                glow: _drawn ? (0.45 + 0.55 * _glowCtrl.value) : 0.0,
                                sheen: _drawn ? _sheenCtrl.value : -1.0,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                    const SizedBox(height: 14),
                    AnimatedOpacity(
                      duration: const Duration(milliseconds: 500),
                      opacity: _drawn ? 1.0 : 0.80,
                      child: Column(
                        children: [
                          Text(
                            _serverReady
                                ? 'BIENVENIDO'
                                : _drawn
                                    ? 'INICIANDO SISTEMA'
                                    : 'NOVA FURNITURE',
                            style: const TextStyle(
                              color: Color(0xFFFEF3C7),
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 3.4,
                            ),
                          ),
                          const SizedBox(height: 10),
                          SizedBox(
                            width: 164,
                            height: 2,
                            child: ClipRRect(
                              borderRadius: const BorderRadius.all(Radius.circular(99)),
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  Container(color: Colors.white12),
                                  FractionallySizedBox(
                                    alignment: Alignment.centerLeft,
                                    widthFactor: _serverReady ? 1.0 : _drawn ? 0.78 : 0.42,
                                    child: Container(
                                      decoration: const BoxDecoration(
                                        gradient: LinearGradient(
                                          colors: [Color(0xFFB4532A), Color(0xFFF6AD55), Color(0xFFFFF0CC)],
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          if (_elapsedSec >= 5 && !_serverReady) ...[
                            const SizedBox(height: 8),
                            const Text(
                              'Conectando servicios en la nube...',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Colors.white60, fontSize: 11),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SvgStrokeStep {
  final Path path;
  final double strokeWidth;
  final double startAt;
  final double endAt;
  final bool isSparkle;

  const _SvgStrokeStep(
    this.path,
    this.strokeWidth,
    this.startAt,
    this.endAt, {
    this.isSparkle = false,
  });
}

class _NovaSvgDrawPainter extends CustomPainter {
  final double progress;
  final double glow;
  final double sheen;

  _NovaSvgDrawPainter({
    required this.progress,
    required this.glow,
    required this.sheen,
  });

  static List<_SvgStrokeStep> _buildSteps() {
    Path star(double cx, double cy, double r) => Path()
      ..moveTo(cx, cy - r)
      ..quadraticBezierTo(cx, cy, cx + r, cy)
      ..quadraticBezierTo(cx, cy, cx, cy + r)
      ..quadraticBezierTo(cx, cy, cx - r, cy)
      ..quadraticBezierTo(cx, cy, cx, cy - r)
      ..close();

    return [
      // Sofá (0.02 -> 0.56)
      _SvgStrokeStep(
        Path()
          ..moveTo(122, 228)
          ..lineTo(122, 208)
          ..cubicTo(122, 193, 135, 186, 155, 186)
          ..lineTo(315, 186)
          ..cubicTo(335, 186, 348, 193, 348, 208)
          ..lineTo(348, 228),
        6,
        0.02,
        0.34,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(122, 222)
          ..cubicTo(102, 222, 92, 238, 95, 262)
          ..cubicTo(98, 286, 112, 300, 135, 300)
          ..lineTo(335, 300)
          ..cubicTo(358, 300, 372, 286, 375, 262)
          ..cubicTo(378, 238, 368, 222, 348, 222),
        6,
        0.08,
        0.44,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(122, 222)
          ..cubicTo(132, 232, 135, 250, 138, 265)
          ..cubicTo(140, 275, 146, 280, 158, 280)
          ..lineTo(312, 280)
          ..cubicTo(324, 280, 330, 275, 332, 265)
          ..cubicTo(335, 250, 338, 232, 348, 222),
        6,
        0.15,
        0.48,
      ),
      _SvgStrokeStep(Path()..moveTo(137, 254)..lineTo(333, 254), 6, 0.22, 0.45),
      _SvgStrokeStep(
        Path()
          ..moveTo(134, 236)
          ..cubicTo(165, 230, 205, 230, 235, 236)
          ..cubicTo(265, 230, 305, 230, 336, 236),
        6,
        0.26,
        0.52,
      ),
      _SvgStrokeStep(Path()..moveTo(135, 300)..lineTo(118, 320)..lineTo(165, 300), 6, 0.34, 0.54),
      _SvgStrokeStep(Path()..moveTo(335, 300)..lineTo(352, 320)..lineTo(305, 300), 6, 0.38, 0.56),

      // NOVA letra por letra (0.18 -> 0.72)
      _SvgStrokeStep(
        Path()
          ..moveTo(472, 260)
          ..lineTo(472, 180)
          ..cubicTo(472, 162, 490, 158, 502, 170)
          ..lineTo(578, 250)
          ..cubicTo(590, 262, 608, 258, 608, 240)
          ..lineTo(608, 160),
        14,
        0.18,
        0.52,
      ),
      _SvgStrokeStep(
        Path()..addRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(642, 160, 128, 100), const Radius.circular(50))),
        14,
        0.26,
        0.58,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(798, 160)
          ..lineTo(852, 246)
          ..cubicTo(860, 258, 876, 258, 884, 246)
          ..lineTo(938, 160),
        14,
        0.34,
        0.64,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(948, 260)
          ..lineTo(1002, 174)
          ..cubicTo(1010, 162, 1026, 162, 1034, 174)
          ..lineTo(1088, 260),
        14,
        0.41,
        0.70,
      ),
      _SvgStrokeStep(Path()..moveTo(998, 226)..lineTo(1068, 226), 14, 0.52, 0.72),

      // FURNITURE letra por letra (0.40 -> 0.92)
      _SvgStrokeStep(
        Path()
          ..moveTo(472, 322)
          ..lineTo(472, 302)
          ..cubicTo(472, 292, 480, 288, 490, 288)
          ..lineTo(528, 288),
        7,
        0.40,
        0.58,
      ),
      _SvgStrokeStep(Path()..moveTo(472, 305)..lineTo(518, 305), 7, 0.44, 0.60),
      _SvgStrokeStep(
        Path()
          ..moveTo(548, 288)
          ..lineTo(548, 308)
          ..cubicTo(548, 318, 556, 322, 566, 322)
          ..lineTo(592, 322)
          ..cubicTo(602, 322, 610, 318, 610, 308)
          ..lineTo(610, 288),
        7,
        0.45,
        0.64,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(632, 322)
          ..lineTo(632, 288)
          ..lineTo(672, 288)
          ..cubicTo(682, 288, 688, 294, 688, 300)
          ..cubicTo(688, 306, 682, 310, 672, 310)
          ..lineTo(632, 310),
        7,
        0.50,
        0.69,
      ),
      _SvgStrokeStep(Path()..moveTo(668, 310)..lineTo(688, 322), 7, 0.54, 0.71),
      _SvgStrokeStep(
        Path()
          ..moveTo(710, 322)
          ..lineTo(710, 293)
          ..cubicTo(710, 287, 716, 286, 721, 290)
          ..lineTo(755, 320)
          ..cubicTo(760, 324, 766, 323, 766, 317)
          ..lineTo(766, 288),
        7,
        0.55,
        0.74,
      ),
      _SvgStrokeStep(Path()..moveTo(788, 288)..lineTo(788, 322), 7, 0.60, 0.76),
      _SvgStrokeStep(Path()..moveTo(810, 288)..lineTo(866, 288), 7, 0.64, 0.80),
      _SvgStrokeStep(Path()..moveTo(838, 288)..lineTo(838, 322), 7, 0.67, 0.82),
      _SvgStrokeStep(
        Path()
          ..moveTo(888, 288)
          ..lineTo(888, 308)
          ..cubicTo(888, 318, 896, 322, 906, 322)
          ..lineTo(932, 322)
          ..cubicTo(942, 322, 950, 318, 950, 308)
          ..lineTo(950, 288),
        7,
        0.69,
        0.86,
      ),
      _SvgStrokeStep(
        Path()
          ..moveTo(972, 322)
          ..lineTo(972, 288)
          ..lineTo(1012, 288)
          ..cubicTo(1022, 288, 1028, 294, 1028, 300)
          ..cubicTo(1028, 306, 1022, 310, 1012, 310)
          ..lineTo(972, 310),
        7,
        0.74,
        0.90,
      ),
      _SvgStrokeStep(Path()..moveTo(1008, 310)..lineTo(1028, 322), 7, 0.78, 0.91),
      _SvgStrokeStep(
        Path()
          ..moveTo(1098, 288)
          ..lineTo(1062, 288)
          ..cubicTo(1052, 288, 1048, 295, 1048, 305)
          ..cubicTo(1048, 315, 1052, 322, 1062, 322)
          ..lineTo(1098, 322),
        7,
        0.79,
        0.94,
      ),
      _SvgStrokeStep(Path()..moveTo(1048, 305)..lineTo(1092, 305), 7, 0.83, 0.95),

      // Destellos alrededor del sofá (0.72 -> 1.00)
      _SvgStrokeStep(star(235, 112, 22), 5, 0.72, 0.94, isSparkle: true),
      _SvgStrokeStep(star(335, 140, 22), 5, 0.78, 0.97, isSparkle: true),
      _SvgStrokeStep(star(235, 352, 20), 5, 0.82, 1.00, isSparkle: true),
    ];
  }

  static final List<_SvgStrokeStep> _steps = _buildSteps();

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 1200.0;
    final sy = size.height / 500.0;
    final s = sx < sy ? sx : sy;

    canvas.save();
    canvas.translate((size.width - 1200 * s) / 2, (size.height - 500 * s) / 2);
    canvas.scale(s, s);

    // 1) Guía arquitectónica tenue de base
    for (final step in _steps) {
      canvas.drawPath(
        step.path,
        Paint()
          ..color = const Color(0x1AF6AD55)
          ..style = PaintingStyle.stroke
          ..strokeWidth = step.strokeWidth
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
    }

    final shader = const LinearGradient(
      colors: [Color(0xFFFFFBF5), Color(0xFFFFE1B0), Color(0xFFE89448)],
      stops: [0.0, 0.50, 1.0],
    ).createShader(const Rect.fromLTRB(95, 120, 1100, 360));

    Shader? sheenShader;
    if (sheen >= 0) {
      final centerX = -200.0 + 1600.0 * sheen;
      sheenShader = const LinearGradient(
        colors: [
          Color(0x00FFFFFF),
          Color(0x45FFF8EA),
          Color(0xF5FFFFFF),
          Color(0x55FFE4B5),
          Color(0x00FFFFFF),
        ],
        stops: [0.0, 0.38, 0.50, 0.62, 1.0],
      ).createShader(Rect.fromLTWH(centerX - 160, 80, 320, 300));
    }

    for (final step in _steps) {
      final t = ((progress - step.startAt) / (step.endAt - step.startAt)).clamp(0.0, 1.0);
      if (t <= 0) continue;

      final mainPaint = Paint()
        ..shader = shader
        ..style = PaintingStyle.stroke
        ..strokeWidth = step.strokeWidth
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;

      final glowPaint = glow > 0
          ? (Paint()
            ..color = Color.fromRGBO(246, 173, 85, (step.isSparkle ? 0.72 : 0.45) * glow)
            ..style = PaintingStyle.stroke
            ..strokeWidth = step.strokeWidth + (step.isSparkle ? 10 : 7) * glow
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round
            ..maskFilter = MaskFilter.blur(BlurStyle.normal, 11 * glow))
          : null;

      final partial = Path();
      Offset? tipPos;
      for (final metric in step.path.computeMetrics()) {
        final len = metric.length * t;
        partial.addPath(metric.extractPath(0, len), Offset.zero);
        if (t > 0.03 && t < 0.97) {
          tipPos = metric.getTangentForOffset(len)?.position;
        }
      }

      if (glowPaint != null) canvas.drawPath(partial, glowPaint);
      canvas.drawPath(partial, mainPaint);

      if (sheenShader != null && t >= 0.99) {
        canvas.drawPath(
          partial,
          Paint()
            ..shader = sheenShader
            ..style = PaintingStyle.stroke
            ..strokeWidth = step.strokeWidth
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round,
        );
      }

      if (tipPos != null) {
        canvas.drawCircle(
          tipPos,
          step.strokeWidth * 0.95,
          Paint()
            ..color = const Color(0xFFF6AD55)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8),
        );
        canvas.drawCircle(
          tipPos,
          step.strokeWidth * 0.42,
          Paint()..color = const Color(0xFFFFFAF0),
        );
      }
    }

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _NovaSvgDrawPainter old) =>
      old.progress != progress || old.glow != glow || old.sheen != sheen;
}

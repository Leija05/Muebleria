import 'package:flutter/material.dart';

class NovaLogo extends StatefulWidget {
  final double size;
  final bool animated;

  const NovaLogo({super.key, this.size = 44, this.animated = false});

  @override
  State<NovaLogo> createState() => _NovaLogoState();
}

class _NovaLogoState extends State<NovaLogo> with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;

  @override
  void initState() {
    super.initState();
    if (widget.animated) {
      _ctrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 2800),
      )..repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final paint = SizedBox(
      width: widget.size,
      height: widget.size,
      child: CustomPaint(painter: _NovaLogoPainter()),
    );
    if (_ctrl == null) return paint;
    return AnimatedBuilder(
      animation: _ctrl!,
      builder: (context, child) {
        final dy = -3.5 * Curves.easeInOut.transform(_ctrl!.value);
        return Transform.translate(offset: Offset(0, dy), child: child);
      },
      child: paint,
    );
  }
}

class _NovaLogoPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final rrect = RRect.fromRectAndRadius(Rect.fromLTWH(0, 0, w, h), Radius.circular(w * 0.24));

    final bgPaint = Paint()
      ..shader = const LinearGradient(
        colors: [Color(0xFFD96738), Color(0xFFB4532A), Color(0xFF6E2A13)],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(Rect.fromLTWH(0, 0, w, h));
    canvas.drawRRect(rrect, bgPaint);

    // Subtle top sheen
    final sheen = Paint()..color = Colors.white.withValues(alpha: 0.12);
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.05, h * 0.05, w * 0.9, h * 0.42), Radius.circular(w * 0.18)),
      sheen,
    );

    final cream = Paint()..color = const Color(0xFFFFFAF4);
    final softCream = Paint()..color = const Color(0xFFF3E2D3);
    final gold = Paint()..color = const Color(0xFFFFDAA1);
    final seam = Paint()
      ..color = const Color(0xFFDFC6B2)
      ..strokeWidth = (w * 0.025).clamp(1.0, 3.0)
      ..strokeCap = StrokeCap.round;

    // Backrest
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.25, h * 0.30, w * 0.50, h * 0.25), Radius.circular(w * 0.07)),
      cream,
    );
    canvas.drawLine(Offset(w * 0.42, h * 0.35), Offset(w * 0.42, h * 0.49), seam);
    canvas.drawLine(Offset(w * 0.58, h * 0.35), Offset(w * 0.58, h * 0.49), seam);

    // Seat
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.20, h * 0.50, w * 0.60, h * 0.17), Radius.circular(w * 0.055)),
      Paint()..color = Colors.white,
    );

    // Armrests
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.155, h * 0.42, w * 0.11, h * 0.28), Radius.circular(w * 0.048)),
      softCream,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.735, h * 0.42, w * 0.11, h * 0.28), Radius.circular(w * 0.048)),
      softCream,
    );

    // Gold legs
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.23, h * 0.70, w * 0.065, h * 0.095), Radius.circular(w * 0.02)),
      gold,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.705, h * 0.70, w * 0.065, h * 0.095), Radius.circular(w * 0.02)),
      gold,
    );

    // Nova Spark
    final sx = w * 0.77;
    final sy = h * 0.23;
    final sr = w * 0.085;
    final path = Path()
      ..moveTo(sx, sy - sr)
      ..lineTo(sx + sr * 0.28, sy - sr * 0.28)
      ..lineTo(sx + sr, sy)
      ..lineTo(sx + sr * 0.28, sy + sr * 0.28)
      ..lineTo(sx, sy + sr)
      ..lineTo(sx - sr * 0.28, sy + sr * 0.28)
      ..lineTo(sx - sr, sy)
      ..lineTo(sx - sr * 0.28, sy - sr * 0.28)
      ..close();
    canvas.drawPath(path, gold);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

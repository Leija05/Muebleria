import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../ai.dart';
import '../design_system.dart';

class AI3DViewer extends StatefulWidget {
  final FurnitureSpec3D? spec;
  final double height;

  const AI3DViewer({super.key, required this.spec, this.height = 360});

  @override
  State<AI3DViewer> createState() => _AI3DViewerState();
}

class _AI3DViewerState extends State<AI3DViewer> {
  double _yaw = 0.65;
  double _pitch = 0.32;
  double _zoom = 1.0;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      height: widget.height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: LinearGradient(
          colors: [
            scheme.surfaceContainerHighest.withValues(alpha: .55),
            scheme.surface,
          ],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
        border: Border.all(color: scheme.outlineVariant.withValues(alpha: .6)),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: Stack(
          children: [
            if (widget.spec == null || widget.spec!.parts.isEmpty)
              Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.view_in_ar_outlined,
                        size: 52,
                        color: scheme.primary.withValues(alpha: .7)),
                    const SizedBox(height: 12),
                    Text(
                      'El modelo 3D aparecerá aquí',
                      style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: scheme.onSurface),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Sube una foto y analízala con IA',
                      style: TextStyle(
                          fontSize: 12, color: scheme.onSurfaceVariant),
                    ),
                  ],
                ),
              )
            else
              GestureDetector(
                onPanUpdate: (d) {
                  setState(() {
                    _yaw += d.delta.dx * 0.01;
                    _pitch = (_pitch + d.delta.dy * 0.006)
                        .clamp(-0.35, 1.05);
                  });
                },
                child: CustomPaint(
                  size: Size.infinite,
                  painter: _AI3DPainter(
                    spec: widget.spec!,
                    yaw: _yaw,
                    pitch: _pitch,
                    zoom: _zoom,
                    dark: scheme.brightness == Brightness.dark,
                  ),
                ),
              ),
            if (widget.spec != null && widget.spec!.parts.isNotEmpty)
              Positioned(
                left: 12,
                bottom: 12,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: scheme.surface.withValues(alpha: .9),
                    borderRadius: BorderRadius.circular(10),
                    border:
                        Border.all(color: scheme.outlineVariant.withValues(alpha: .6)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.rotate_right, size: 14, color: scheme.primary),
                      const SizedBox(width: 5),
                      Text(
                        'Arrastra para girar · ${widget.spec!.parts.length} piezas',
                        style: const TextStyle(
                            fontSize: 11, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
              ),
            if (widget.spec != null && widget.spec!.parts.isNotEmpty)
              Positioned(
                right: 10,
                bottom: 10,
                child: Column(
                  children: [
                    IconButton.filledTonal(
                      tooltip: 'Acercar',
                      icon: const Icon(Icons.add, size: 18),
                      onPressed: () =>
                          setState(() => _zoom = (_zoom + 0.15).clamp(0.5, 2.2)),
                    ),
                    const SizedBox(height: 6),
                    IconButton.filledTonal(
                      tooltip: 'Alejar',
                      icon: const Icon(Icons.remove, size: 18),
                      onPressed: () =>
                          setState(() => _zoom = (_zoom - 0.15).clamp(0.5, 2.2)),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Vec3 {
  final double x, y, z;
  const _Vec3(this.x, this.y, this.z);
}

class _Face {
  final List<Offset> points;
  final double depth;
  final Color color;
  final double shade;

  const _Face(this.points, this.depth, this.color, this.shade);
}

class _AI3DPainter extends CustomPainter {
  final FurnitureSpec3D spec;
  final double yaw;
  final double pitch;
  final double zoom;
  final bool dark;

  _AI3DPainter({
    required this.spec,
    required this.yaw,
    required this.pitch,
    required this.zoom,
    required this.dark,
  });

  _Vec3 _rotate(_Vec3 p) {
    final cy = math.cos(yaw);
    final sy = math.sin(yaw);
    final x1 = p.x * cy + p.z * sy;
    final z1 = -p.x * sy + p.z * cy;
    final cp = math.cos(pitch);
    final sp = math.sin(pitch);
    final y2 = p.y * cp - z1 * sp;
    final z2 = p.y * sp + z1 * cp;
    return _Vec3(x1, y2, z2);
  }

  Offset _project(_Vec3 p, Size size, double scale) {
    const fov = 3.2;
    final perspective = fov / (fov + p.z + 1.4);
    return Offset(
      size.width / 2 + p.x * scale * perspective,
      size.height * 0.66 - p.y * scale * perspective + p.z * scale * 0.12,
    );
  }

  @override
  void paint(Canvas canvas, Size size) {
    final scale = math.min(size.width, size.height) * 0.46 * zoom;
    const light = _Vec3(-0.45, 0.82, 0.36);

    final gridPaint = Paint()
      ..color = (dark ? Colors.white : AppColors.brandDark)
          .withValues(alpha: .12)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (var i = -2; i <= 2; i++) {
      final a = _project(_rotate(_Vec3(i * 0.5, 0, -1.2)), size, scale);
      final b = _project(_rotate(_Vec3(i * 0.5, 0, 1.2)), size, scale);
      canvas.drawLine(a, b, gridPaint);
      final c = _project(_rotate(_Vec3(-1.2, 0, i * 0.5)), size, scale);
      final d = _project(_rotate(_Vec3(1.2, 0, i * 0.5)), size, scale);
      canvas.drawLine(c, d, gridPaint);
    }

    final faces = <_Face>[];
    for (final part in spec.parts) {
      final w = part.size[0] / 2;
      final h = part.size[1] / 2;
      final d = part.size[2] / 2;
      final cx = part.position[0];
      final cy = part.position[1];
      final cz = part.position[2];
      final baseColor = parseHex(part.colorHex, AppColors.brand);

      final local = <_Vec3>[
        _Vec3(-w, -h, -d),
        _Vec3(w, -h, -d),
        _Vec3(w, h, -d),
        _Vec3(-w, h, -d),
        _Vec3(-w, -h, d),
        _Vec3(w, -h, d),
        _Vec3(w, h, d),
        _Vec3(-w, h, d),
      ];
      final world = local
          .map((p) => _Vec3(p.x + cx, p.y + cy, p.z + cz))
          .toList();
      final rotated = world.map(_rotate).toList();

      const quads = <List<int>>[
        [4, 5, 6, 7],
        [1, 0, 3, 2],
        [0, 4, 7, 3],
        [5, 1, 2, 6],
        [3, 7, 6, 2],
        [0, 1, 5, 4],
      ];
      for (final q in quads) {
        final a = rotated[q[0]];
        final b = rotated[q[1]];
        final c = rotated[q[2]];
        final ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
        final vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
        var nx = uy * vz - uz * vy;
        var ny = uz * vx - ux * vz;
        var nz = ux * vy - uy * vx;
        final len = math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len < 1e-6) continue;
        nx /= len;
        ny /= len;
        nz /= len;
        final dot = nx * light.x + ny * light.y + nz * light.z;
        final shade = 0.55 + 0.45 * dot.abs();
        final depth = (rotated[q[0]].z +
                rotated[q[1]].z +
                rotated[q[2]].z +
                rotated[q[3]].z) /
            4;
        faces.add(_Face(
          q.map((i) => _project(rotated[i], size, scale)).toList(),
          depth,
          baseColor,
          shade,
        ));
      }
    }

    faces.sort((a, b) => b.depth.compareTo(a.depth));
    final stroke = Paint()
      ..color = dark ? Colors.black.withValues(alpha: .35) : Colors.black.withValues(alpha: .12)
      ..style = PaintingStyle.stroke
      ..strokeWidth = .7;

    for (final face in faces) {
      final fill = Paint()
        ..color = Color.fromARGB(
          255,
          (face.color.r * face.shade * 255).round().clamp(0, 255),
          (face.color.g * face.shade * 255).round().clamp(0, 255),
          (face.color.b * face.shade * 255).round().clamp(0, 255),
        )
        ..style = PaintingStyle.fill;
      final path = Path()..moveTo(face.points[0].dx, face.points[0].dy);
      for (var i = 1; i < face.points.length; i++) {
        path.lineTo(face.points[i].dx, face.points[i].dy);
      }
      path.close();
      canvas.drawPath(path, fill);
      canvas.drawPath(path, stroke);
    }
  }

  @override
  bool shouldRepaint(covariant _AI3DPainter old) =>
      old.spec != spec ||
      old.yaw != yaw ||
      old.pitch != pitch ||
      old.zoom != zoom ||
      old.dark != dark;
}

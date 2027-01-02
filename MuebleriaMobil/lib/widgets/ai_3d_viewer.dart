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
  double _yaw = 0.62;
  double _pitch = 0.34;
  double _zoom = 1.0;
  double _baseZoom = 1.0;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final hasModel = widget.spec != null && widget.spec!.parts.isNotEmpty;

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
            if (!hasModel)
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
                behavior: HitTestBehavior.opaque,
                onScaleStart: (details) => _baseZoom = _zoom,
                onScaleUpdate: (details) {
                  setState(() {
                    if (details.pointerCount >= 2) {
                      _zoom = (_baseZoom * details.scale).clamp(0.55, 2.2);
                    } else {
                      _yaw += details.focalPointDelta.dx * 0.011;
                      _pitch = (_pitch + details.focalPointDelta.dy * 0.008).clamp(0.05, 1.32);
                    }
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
            if (hasModel)
              Positioned(
                top: 10,
                left: 10,
                right: 10,
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  runSpacing: 6,
                  spacing: 6,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: scheme.surface.withValues(alpha: .92),
                        borderRadius: BorderRadius.circular(99),
                        border: Border.all(color: scheme.outlineVariant.withValues(alpha: .6)),
                      ),
                      child: Text(
                        widget.spec!.model.isNotEmpty
                            ? '${widget.spec!.model} · ${widget.spec!.widthCm} × ${widget.spec!.heightCm} × ${widget.spec!.depthCm} cm'
                            : '${widget.spec!.widthCm} × ${widget.spec!.heightCm} × ${widget.spec!.depthCm} cm',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                      decoration: BoxDecoration(
                        color: scheme.surface.withValues(alpha: .9),
                        borderRadius: BorderRadius.circular(99),
                        border: Border.all(color: scheme.outlineVariant.withValues(alpha: .6)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.pan_tool_alt_outlined,
                              size: 13, color: scheme.onSurfaceVariant),
                          const SizedBox(width: 5),
                          Text('Arrastra o pellizca',
                              style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                  color: scheme.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            if (hasModel)
              Positioned(
                left: 10,
                bottom: 10,
                child: Wrap(
                  spacing: 4,
                  children: [
                    _PresetPill(
                      label: '3D',
                      onTap: () => setState(() {
                        _yaw = 0.62;
                        _pitch = 0.34;
                        _zoom = 1.0;
                      }),
                    ),
                    _PresetPill(
                      label: 'Frontal',
                      onTap: () => setState(() {
                        _yaw = 0;
                        _pitch = 0.16;
                        _zoom = 1.0;
                      }),
                    ),
                    _PresetPill(
                      label: 'Lateral',
                      onTap: () => setState(() {
                        _yaw = math.pi / 2;
                        _pitch = 0.16;
                        _zoom = 1.0;
                      }),
                    ),
                    _PresetPill(
                      label: 'Superior',
                      onTap: () => setState(() {
                        _yaw = 0;
                        _pitch = 1.25;
                        _zoom = 1.0;
                      }),
                    ),
                  ],
                ),
              ),
            if (hasModel)
              Positioned(
                right: 10,
                bottom: 10,
                child: Column(
                  children: [
                    IconButton.filledTonal(
                      tooltip: 'Acercar',
                      icon: const Icon(Icons.add, size: 18),
                      onPressed: () =>
                          setState(() => _zoom = (_zoom + 0.15).clamp(0.55, 2.2)),
                    ),
                    const SizedBox(height: 6),
                    IconButton.filledTonal(
                      tooltip: 'Alejar',
                      icon: const Icon(Icons.remove, size: 18),
                      onPressed: () =>
                          setState(() => _zoom = (_zoom - 0.15).clamp(0.55, 2.2)),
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

class _PresetPill extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _PresetPill({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        decoration: BoxDecoration(
          color: scheme.surface.withValues(alpha: .9),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: scheme.outlineVariant.withValues(alpha: .6)),
        ),
        child: Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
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

  _Vec3 _rotateCamera(_Vec3 p) {
    final cy = math.cos(yaw);
    final sy = math.sin(yaw);
    final cp = math.cos(pitch);
    final sp = math.sin(pitch);

    final x1 = p.x * cy - p.z * sy;
    final z1 = p.x * sy + p.z * cy;
    final y2 = p.y * cp - z1 * sp;
    final z2 = p.y * sp + z1 * cp;
    return _Vec3(x1, y2, z2);
  }

  _Vec3 _rotateLocal(_Vec3 p, List<double> rot) {
    var x = p.x;
    var y = p.y;
    var z = p.z;
    final rx = rot.isNotEmpty ? rot[0] : 0.0;
    final ry = rot.length > 1 ? rot[1] : 0.0;
    final rz = rot.length > 2 ? rot[2] : 0.0;

    if (rz != 0) {
      final c = math.cos(rz), s = math.sin(rz);
      final nx = x * c - y * s;
      final ny = x * s + y * c;
      x = nx;
      y = ny;
    }
    if (rx != 0) {
      final c = math.cos(rx), s = math.sin(rx);
      final ny = y * c - z * s;
      final nz = y * s + z * c;
      y = ny;
      z = nz;
    }
    if (ry != 0) {
      final c = math.cos(ry), s = math.sin(ry);
      final nx = x * c - z * s;
      final nz = x * s + z * c;
      x = nx;
      z = nz;
    }
    return _Vec3(x, y, z);
  }

  Offset _project(_Vec3 cam, Size size, double scale) {
    final perspective = 1.0 / math.max(0.35, 1.0 - cam.z * 0.075);
    return Offset(
      size.width * 0.5 + cam.x * scale * perspective,
      size.height * 0.52 - cam.y * scale * perspective,
    );
  }

  @override
  void paint(Canvas canvas, Size size) {
    final maxSpan = math.max(
      1.2,
      math.max(spec.widthCm, math.max(spec.heightCm, spec.depthCm)) / 100.0,
    );
    final midY = (spec.heightCm / 100.0) * 0.45;
    final scale = (math.min(size.width, size.height) * 0.44 * zoom) / maxSpan;
    const light = _Vec3(0.45, 0.82, 0.36);

    final gridPaint = Paint()
      ..color = (dark ? Colors.white : AppColors.brandDark).withValues(alpha: .12)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (var i = -2; i <= 2; i++) {
      final a = _project(_rotateCamera(_Vec3(i * 0.5, -midY, -1.2)), size, scale);
      final b = _project(_rotateCamera(_Vec3(i * 0.5, -midY, 1.2)), size, scale);
      canvas.drawLine(a, b, gridPaint);
      final c = _project(_rotateCamera(_Vec3(-1.2, -midY, i * 0.5)), size, scale);
      final d = _project(_rotateCamera(_Vec3(1.2, -midY, i * 0.5)), size, scale);
      canvas.drawLine(c, d, gridPaint);
    }

    // Soft contact shadow under the piece so it settles realistically on the studio floor
    final shadowCenter = _project(_rotateCamera(_Vec3(0, -midY + 0.005, 0)), size, scale);
    final shadowW = (spec.widthCm / 100.0) * scale * 0.56;
    final shadowD = (spec.depthCm / 100.0) * scale * 0.42;
    canvas.drawOval(
      Rect.fromCenter(center: shadowCenter, width: shadowW * 2, height: math.max(18.0, shadowD)),
      Paint()
        ..color = Colors.black.withValues(alpha: dark ? 0.34 : 0.14)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );

    final faces = <_Face>[];
    for (final part in spec.parts) {
      final w = part.size[0] / 2;
      final h = part.size[1] / 2;
      final d = part.size[2] / 2;
      final cx = part.position[0];
      final cy = part.position[1];
      final cz = part.position[2];
      final baseColor = parseHex(part.colorHex, AppColors.brand);
      final isRound = part.kind == 'cylinder' || part.kind == 'sphere';

      List<_Vec3> rotated;
      List<List<int>> quads;
      if (isRound) {
        const sides = 14;
        final rx = w;
        final rz = d;
        final local = <_Vec3>[];
        for (var i = 0; i < sides; i++) {
          final a = (i * 2 * math.pi) / sides;
          local.add(_Vec3(rx * math.cos(a), -h, rz * math.sin(a)));
        }
        for (var i = 0; i < sides; i++) {
          final a = (i * 2 * math.pi) / sides;
          local.add(_Vec3(rx * math.cos(a), h, rz * math.sin(a)));
        }
        rotated = local.map((p) {
          final r = _rotateLocal(p, part.rotation);
          return _rotateCamera(_Vec3(r.x + cx, r.y + cy - midY, r.z + cz));
        }).toList();
        quads = <List<int>>[
          for (var i = 0; i < sides; i++)
            [i, (i + 1) % sides, sides + ((i + 1) % sides), sides + i],
          [for (var i = sides - 1; i >= 0; i--) i],
          [for (var i = sides; i < sides * 2; i++) i],
        ];
      } else {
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
        rotated = local.map((p) {
          final r = _rotateLocal(p, part.rotation);
          return _rotateCamera(_Vec3(r.x + cx, r.y + cy - midY, r.z + cz));
        }).toList();
        // Strictly outward CCW faces
        quads = const <List<int>>[
          [4, 5, 6, 7],
          [1, 0, 3, 2],
          [5, 1, 2, 6],
          [0, 4, 7, 3],
          [7, 6, 2, 3],
          [0, 1, 5, 4],
        ];
      }
      final projected = rotated.map((c) => _project(c, size, scale)).toList();
      for (final q in quads) {
        final p0 = projected[q[0]];
        final p1 = projected[q[1]];
        final p2 = projected[q[2]];
        // Backface culling in screen space (only draw outward front faces)
        final area2 = (p1.dx - p0.dx) * (p2.dy - p0.dy) - (p1.dy - p0.dy) * (p2.dx - p0.dx);
        if (area2 >= 0.05) continue;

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
        final isGloss = part.material == 'metal' || part.material == 'glass' || part.material == 'wood';
        final dot = (nx * light.x + ny * light.y + nz * light.z).clamp(0.0, 1.0);
        final rim = math.max(0.0, nz).clamp(0.0, 1.0);
        final specBoost = isGloss ? math.pow(dot, 6) * 0.22 : dot * 0.04;
        final shade = (0.64 + 0.36 * dot + 0.08 * rim + specBoost).clamp(0.5, 1.25);
        final avgD = (rotated[q[0]].z + rotated[q[1]].z + rotated[q[2]].z + rotated[q[3]].z) / 4;
        final maxD = math.max(
          math.max(rotated[q[0]].z, rotated[q[1]].z),
          math.max(rotated[q[2]].z, rotated[q[3]].z),
        );
        faces.add(_Face(
          q.map((i) => projected[i]).toList(),
          avgD * 0.78 + maxD * 0.22,
          baseColor,
          shade,
        ));
      }
    }

    faces.sort((a, b) => b.depth.compareTo(a.depth));
    final stroke = Paint()
      ..color = dark ? Colors.black.withValues(alpha: .16) : Colors.black.withValues(alpha: .06)
      ..style = PaintingStyle.stroke
      ..strokeWidth = .55
      ..strokeJoin = StrokeJoin.round;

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

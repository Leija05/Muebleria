import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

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
  bool _interacting = false;

  ui.Image? _frameImage;
  int _renderEpoch = 0;
  bool _renderInFlight = false;
  bool _needsRerender = false;
  Size _viewportSize = const Size(420, 320);

  @override
  void initState() {
    super.initState();
    _scheduleRender();
  }

  @override
  void didUpdateWidget(covariant AI3DViewer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.spec != widget.spec) {
      _scheduleRender();
    }
  }

  @override
  void dispose() {
    _renderEpoch++;
    _frameImage?.dispose();
    _frameImage = null;
    super.dispose();
  }

  void _scheduleRender() {
    if (widget.spec == null || widget.spec!.parts.isEmpty) {
      if (_frameImage != null) {
        _frameImage!.dispose();
        _frameImage = null;
      }
      return;
    }
    if (_renderInFlight) {
      _needsRerender = true;
      return;
    }
    _renderNow();
  }

  void _renderNow() {
    final spec = widget.spec;
    if (!mounted || spec == null || spec.parts.isEmpty) return;
    _renderInFlight = true;
    _needsRerender = false;
    final epoch = ++_renderEpoch;

    final quality = _interacting ? 0.62 : 1.0;
    final aspect = _viewportSize.height > 0 ? _viewportSize.width / _viewportSize.height : 1.25;
    final bufW = (460 * quality).round().clamp(220, 520);
    final bufH = (bufW / aspect.clamp(0.75, 2.0)).round().clamp(180, 420);

    final rgba = _ZBufferRasterizer.render(
      spec: spec,
      width: bufW,
      height: bufH,
      yaw: _yaw,
      pitch: _pitch,
      zoom: _zoom,
    );

    ui.decodeImageFromPixels(
      rgba,
      bufW,
      bufH,
      ui.PixelFormat.rgba8888,
      (ui.Image img) {
        if (!mounted || epoch != _renderEpoch) {
          img.dispose();
          _renderInFlight = false;
          if (_needsRerender && mounted) _renderNow();
          return;
        }
        final previous = _frameImage;
        setState(() {
          _frameImage = img;
        });
        if (previous != null && previous != img) {
          WidgetsBinding.instance.addPostFrameCallback((_) => previous.dispose());
        }
        _renderInFlight = false;
        if (_needsRerender && mounted) {
          _renderNow();
        }
      },
    );
  }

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
        child: LayoutBuilder(
          builder: (context, constraints) {
            final newSize = Size(
              constraints.maxWidth > 0 ? constraints.maxWidth : 420,
              constraints.maxHeight > 0 ? constraints.maxHeight : widget.height,
            );
            if ((newSize.width - _viewportSize.width).abs() > 8 ||
                (newSize.height - _viewportSize.height).abs() > 8) {
              _viewportSize = newSize;
              if (hasModel && _frameImage == null) {
                WidgetsBinding.instance.addPostFrameCallback((_) => _scheduleRender());
              }
            }
            return Stack(
              children: [
                if (!hasModel)
                  Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.view_in_ar_outlined,
                          size: 52,
                          color: scheme.primary.withValues(alpha: .7),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'El modelo 3D aparecerá aquí',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: scheme.onSurface,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Sube una foto y analízala con IA',
                          style: TextStyle(
                            fontSize: 12,
                            color: scheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onScaleStart: (_) {
                      _baseZoom = _zoom;
                      _interacting = true;
                    },
                    onScaleUpdate: (details) {
                      setState(() {
                        if (details.pointerCount >= 2) {
                          _zoom = (_baseZoom * details.scale).clamp(0.55, 2.2);
                        } else {
                          _yaw += details.focalPointDelta.dx * 0.011;
                          _pitch = (_pitch + details.focalPointDelta.dy * 0.008)
                              .clamp(0.05, 1.32);
                        }
                      });
                      _scheduleRender();
                    },
                    onScaleEnd: (_) {
                      _interacting = false;
                      _scheduleRender();
                    },
                    child: CustomPaint(
                      size: Size.infinite,
                      painter: _StudioStagePainter(
                        spec: widget.spec!,
                        frameImage: _frameImage,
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
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: scheme.surface.withValues(alpha: .92),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(
                              color: scheme.outlineVariant.withValues(alpha: .6),
                            ),
                          ),
                          child: Text(
                            widget.spec!.model.isNotEmpty
                                ? '${widget.spec!.model} · ${widget.spec!.widthCm} × ${widget.spec!.heightCm} × ${widget.spec!.depthCm} cm'
                                : '${widget.spec!.widthCm} × ${widget.spec!.heightCm} × ${widget.spec!.depthCm} cm',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: scheme.surface.withValues(alpha: .9),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(
                              color: scheme.outlineVariant.withValues(alpha: .6),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.pan_tool_alt_outlined,
                                size: 13,
                                color: scheme.onSurfaceVariant,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                'Arrastra o pellizca',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                  color: scheme.onSurfaceVariant,
                                ),
                              ),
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
                          onTap: () {
                            setState(() {
                              _yaw = 0.62;
                              _pitch = 0.34;
                              _zoom = 1.0;
                            });
                            _scheduleRender();
                          },
                        ),
                        _PresetPill(
                          label: 'Frontal',
                          onTap: () {
                            setState(() {
                              _yaw = 0;
                              _pitch = 0.16;
                              _zoom = 1.0;
                            });
                            _scheduleRender();
                          },
                        ),
                        _PresetPill(
                          label: 'Lateral',
                          onTap: () {
                            setState(() {
                              _yaw = math.pi / 2;
                              _pitch = 0.16;
                              _zoom = 1.0;
                            });
                            _scheduleRender();
                          },
                        ),
                        _PresetPill(
                          label: 'Superior',
                          onTap: () {
                            setState(() {
                              _yaw = 0;
                              _pitch = 1.25;
                              _zoom = 1.0;
                            });
                            _scheduleRender();
                          },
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
                          onPressed: () {
                            setState(() => _zoom = (_zoom + 0.15).clamp(0.55, 2.2));
                            _scheduleRender();
                          },
                        ),
                        const SizedBox(height: 6),
                        IconButton.filledTonal(
                          tooltip: 'Alejar',
                          icon: const Icon(Icons.remove, size: 18),
                          onPressed: () {
                            setState(() => _zoom = (_zoom - 0.15).clamp(0.55, 2.2));
                            _scheduleRender();
                          },
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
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
        child: Text(
          label,
          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}

class _Vec3 {
  final double x, y, z;
  const _Vec3(this.x, this.y, this.z);
}

class _StudioStagePainter extends CustomPainter {
  final FurnitureSpec3D spec;
  final ui.Image? frameImage;
  final double yaw;
  final double pitch;
  final double zoom;
  final bool dark;

  const _StudioStagePainter({
    required this.spec,
    required this.frameImage,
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

  Offset _project(_Vec3 cam, Size size, double scale) {
    final perspective = 1.0 / math.max(0.35, 1.0 - cam.z * 0.08);
    return Offset(
      size.width * 0.5 + cam.x * scale * perspective,
      size.height * 0.54 - cam.y * scale * perspective,
    );
  }

  @override
  void paint(Canvas canvas, Size size) {
    final maxSpan = math.max(
      1.2,
      math.max(spec.widthCm, math.max(spec.heightCm, spec.depthCm)) / 100.0,
    );
    final midY = (spec.heightCm / 100.0) * 0.44;
    final scale = (math.min(size.width, size.height) * 0.46 * zoom) / maxSpan;

    // Piso en perspectiva y sombra de contacto
    final gridPaint = Paint()
      ..color = (dark ? Colors.white : AppColors.brandDark).withValues(alpha: .11)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (var i = -2; i <= 2; i++) {
      final a = _project(_rotateCamera(_Vec3(i * 0.55, -midY, -1.35)), size, scale);
      final b = _project(_rotateCamera(_Vec3(i * 0.55, -midY, 1.35)), size, scale);
      canvas.drawLine(a, b, gridPaint);
      final c = _project(_rotateCamera(_Vec3(-1.35, -midY, i * 0.55)), size, scale);
      final d = _project(_rotateCamera(_Vec3(1.35, -midY, i * 0.55)), size, scale);
      canvas.drawLine(c, d, gridPaint);
    }

    final shadowCenter = _project(_rotateCamera(_Vec3(0, -midY + 0.005, 0)), size, scale);
    final shadowW = (spec.widthCm / 100.0) * scale * 0.56;
    final shadowD = (spec.depthCm / 100.0) * scale * 0.42;
    canvas.drawOval(
      Rect.fromCenter(center: shadowCenter, width: shadowW * 2, height: math.max(18.0, shadowD)),
      Paint()
        ..color = Colors.black.withValues(alpha: dark ? 0.34 : 0.14)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );

    if (frameImage != null) {
      paintImage(
        canvas: canvas,
        rect: Offset.zero & size,
        image: frameImage!,
        fit: BoxFit.fill,
        filterQuality: FilterQuality.medium,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _StudioStagePainter old) =>
      old.frameImage != frameImage ||
      old.spec != spec ||
      old.yaw != yaw ||
      old.pitch != pitch ||
      old.zoom != zoom ||
      old.dark != dark;
}

class _Vert {
  final double sx, sy, depth, wy;
  const _Vert(this.sx, this.sy, this.depth, this.wy);
}

class _Tri {
  final _Vert a, b, c;
  final double shade;
  final double specular;
  final int r, g, bCol;
  final String material;
  final bool translucent;

  const _Tri({
    required this.a,
    required this.b,
    required this.c,
    required this.shade,
    required this.specular,
    required this.r,
    required this.g,
    required this.bCol,
    required this.material,
    this.translucent = false,
  });
}

class _ZBufferRasterizer {
  static _Vec3 _rotLocal(_Vec3 p, List<double> rot) {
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

  static _Vec3 _norm(_Vec3 v) {
    final l = math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (l < 1e-6) return const _Vec3(0, 1, 0);
    return _Vec3(v.x / l, v.y / l, v.z / l);
  }

  static _Vec3 _rotCam(_Vec3 p, double yaw, double pitch, double midY) {
    final cy = math.cos(yaw), sy = math.sin(yaw);
    final cp = math.cos(pitch), sp = math.sin(pitch);
    final x1 = p.x * cy - p.z * sy;
    final z1 = p.x * sy + p.z * cy;
    final py = p.y - midY;
    final y2 = py * cp - z1 * sp;
    final z2 = py * sp + z1 * cp;
    return _Vec3(x1, y2, z2);
  }

  static _Vert _proj(_Vec3 world, double yaw, double pitch, double midY, double scale, double cx, double cy) {
    final c = _rotCam(world, yaw, pitch, midY);
    final persp = 1.0 / math.max(0.35, 1.0 - c.z * 0.08);
    return _Vert(
      cx + c.x * scale * persp,
      cy - c.y * scale * persp,
      c.z,
      world.y,
    );
  }

  static Uint8List render({
    required FurnitureSpec3D spec,
    required int width,
    required int height,
    required double yaw,
    required double pitch,
    required double zoom,
  }) {
    final rgba = Uint8List(width * height * 4);
    final zBuf = Float32List(width * height);
    for (var i = 0; i < zBuf.length; i++) {
      zBuf[i] = -1e9;
    }

    final parts = spec.parts;
    if (parts.isEmpty) return rgba;

    // Normaliza centro X/Z y apoya base en Y = 0 para coherencia visual exacta
    var minX = double.infinity;
    var maxX = double.negativeInfinity;
    var minY = double.infinity;
    var maxY = double.negativeInfinity;
    var minZ = double.infinity;
    var maxZ = double.negativeInfinity;
    for (final p in parts) {
      final px = p.position[0];
      final py = p.position[1];
      final pz = p.position[2];
      final sx = p.size[0] / 2;
      final sy = p.size[1] / 2;
      final sz = p.size[2] / 2;
      if (px - sx < minX) minX = px - sx;
      if (px + sx > maxX) maxX = px + sx;
      if (py - sy < minY) minY = py - sy;
      if (py + sy > maxY) maxY = py + sy;
      if (pz - sz < minZ) minZ = pz - sz;
      if (pz + sz > maxZ) maxZ = pz + sz;
    }

    final shiftX = -((minX + maxX) / 2);
    final shiftY = -minY;
    final shiftZ = -((minZ + maxZ) / 2);
    final spanX = math.max(0.6, maxX - minX);
    final spanY = math.max(0.6, maxY - minY);
    final spanZ = math.max(0.6, maxZ - minZ);
    final maxSpan = math.max(1.2, math.max(spanX, math.max(spanY, spanZ)));
    final midY = spanY * 0.44;
    final scale = (math.min(width, height) * 0.46 * zoom) / maxSpan;
    final cxScreen = width * 0.5;
    final cyScreen = height * 0.54;

    final keyLight = _norm(const _Vec3(0.48, 0.84, 0.36));
    final fillLight = _norm(const _Vec3(-0.62, 0.40, -0.32));
    final rimLight = _norm(const _Vec3(0.06, 0.36, -0.88));
    final viewVec = _norm(_Vec3(
      -math.sin(yaw) * math.cos(pitch),
      math.sin(pitch),
      math.cos(yaw) * math.cos(pitch),
    ));
    final halfVec = _norm(_Vec3(
      keyLight.x + viewVec.x,
      keyLight.y + viewVec.y,
      keyLight.z + viewVec.z,
    ));

    final opaqueTris = <_Tri>[];
    final glassTris = <_Tri>[];

    void addWorldTri(
      _Vec3 w0,
      _Vec3 w1,
      _Vec3 w2,
      _Vec3 nWorld,
      Color color,
      String material,
      bool isTranslucent,
    ) {
      final v0 = _proj(w0, yaw, pitch, midY, scale, cxScreen, cyScreen);
      final v1 = _proj(w1, yaw, pitch, midY, scale, cxScreen, cyScreen);
      final v2 = _proj(w2, yaw, pitch, midY, scale, cxScreen, cyScreen);
      // Culling de caras ocultas en pantalla (+Y pantalla hacia abajo -> front CCW tiene area2 < 0)
      final area2 = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v1.sy - v0.sy) * (v2.sx - v0.sx);
      if (area2 >= -0.02) return;

      final nw = _norm(nWorld);
      final key = math.max(0.0, nw.x * keyLight.x + nw.y * keyLight.y + nw.z * keyLight.z);
      final fill = math.max(0.0, nw.x * fillLight.x + nw.y * fillLight.y + nw.z * fillLight.z);
      final rim = math.max(0.0, nw.x * rimLight.x + nw.y * rimLight.y + nw.z * rimLight.z);
      final specDot = math.max(0.0, nw.x * halfVec.x + nw.y * halfVec.y + nw.z * halfVec.z);

      double specPow = 12;
      double specStr = 0.04;
      if (material == 'metal') {
        specPow = 24;
        specStr = 0.24;
      } else if (material == 'glass') {
        specPow = 36;
        specStr = 0.32;
      } else if (material == 'wood') {
        specPow = 16;
        specStr = 0.08;
      } else if (material == 'leather' || material == 'ceramic') {
        specPow = 20;
        specStr = 0.13;
      } else {
        specPow = 9;
        specStr = 0.05;
      }
      final specular = math.pow(specDot, specPow) * specStr;
      final shade = 0.68 + key * 0.34 + fill * 0.11 + rim * 0.07;

      final tri = _Tri(
        a: v0,
        b: v1,
        c: v2,
        shade: shade,
        specular: specular,
        r: (color.r * 255).round().clamp(0, 255),
        g: (color.g * 255).round().clamp(0, 255),
        bCol: (color.b * 255).round().clamp(0, 255),
        material: material,
        translucent: isTranslucent,
      );
      if (isTranslucent) {
        glassTris.add(tri);
      } else {
        opaqueTris.add(tri);
      }
    }

    for (final part in parts) {
      final w = part.size[0];
      final h = part.size[1];
      final d = part.size[2];
      final hw = w / 2;
      final hh = h / 2;
      final hd = d / 2;
      final pcx = part.position[0] + shiftX;
      final pcy = part.position[1] + shiftY;
      final pcz = part.position[2] + shiftZ;
      final baseColor = parseHex(part.colorHex, AppColors.brand);
      final mat = part.material;
      final isGlass = mat == 'glass';
      final lbl = part.label.toLowerCase();

      _Vec3 toWorld(_Vec3 local) {
        final r = _rotLocal(local, part.rotation);
        return _Vec3(r.x + pcx, r.y + pcy, r.z + pcz);
      }

      if (part.kind == 'cylinder') {
        const sides = 14;
        final topVerts = <_Vec3>[];
        final botVerts = <_Vec3>[];
        final topC = toWorld(_Vec3(0, hh, 0));
        final botC = toWorld(_Vec3(0, -hh, 0));
        for (var i = 0; i < sides; i++) {
          final a = (i * 2 * math.pi) / sides;
          final x = hw * math.cos(a);
          final z = hd * math.sin(a);
          topVerts.add(toWorld(_Vec3(x, hh, z)));
          botVerts.add(toWorld(_Vec3(x, -hh, z)));
        }
        final topN = _rotLocal(const _Vec3(0, 1, 0), part.rotation);
        final botN = _rotLocal(const _Vec3(0, -1, 0), part.rotation);
        for (var i = 0; i < sides; i++) {
          final next = (i + 1) % sides;
          final midA = ((i + 0.5) * 2 * math.pi) / sides;
          final sideN = _rotLocal(_Vec3(math.cos(midA), 0, math.sin(midA)), part.rotation);
          addWorldTri(botVerts[next], botVerts[i], topVerts[next], sideN, baseColor, mat, isGlass);
          addWorldTri(botVerts[i], topVerts[i], topVerts[next], sideN, baseColor, mat, isGlass);
          addWorldTri(topC, topVerts[next], topVerts[i], topN, baseColor, mat, isGlass);
          addWorldTri(botC, botVerts[i], botVerts[next], botN, baseColor, mat, isGlass);
        }
        continue;
      }

      if (part.kind == 'sphere') {
        const stacks = 7;
        const slices = 12;
        final grid = <List<_Vec3>>[];
        for (var st = 0; st <= stacks; st++) {
          final phi = (st / stacks) * math.pi;
          final row = <_Vec3>[];
          for (var sl = 0; sl <= slices; sl++) {
            final theta = (sl / slices) * 2 * math.pi;
            row.add(toWorld(_Vec3(
              math.sin(phi) * math.cos(theta) * hw,
              math.cos(phi) * hh,
              math.sin(phi) * math.sin(theta) * hd,
            )));
          }
          grid.add(row);
        }
        for (var st = 0; st < stacks; st++) {
          for (var sl = 0; sl < slices; sl++) {
            final p00 = grid[st][sl];
            final p10 = grid[st + 1][sl];
            final p11 = grid[st + 1][sl + 1];
            final p01 = grid[st][sl + 1];
            final midPhi = ((st + 0.5) / stacks) * math.pi;
            final midTheta = ((sl + 0.5) / slices) * 2 * math.pi;
            final n = _rotLocal(
              _Vec3(
                math.sin(midPhi) * math.cos(midTheta),
                math.cos(midPhi),
                math.sin(midPhi) * math.sin(midTheta),
              ),
              part.rotation,
            );
            if (st > 0) addWorldTri(p00, p01, p11, n, baseColor, mat, isGlass);
            if (st < stacks - 1) addWorldTri(p00, p11, p10, n, baseColor, mat, isGlass);
          }
        }
        continue;
      }

      // Usa bisel suave (bevel 3-seg) para cojines, tapices y tableros gruesos
      final useBevel = (mat == 'fabric' || mat == 'leather' || (mat == 'wood' && (lbl.contains('cubierta') || lbl.contains('tapa') || lbl.contains('cabecera')))) &&
          math.min(w, math.min(h, d)) >= 0.032;

      if (useBevel) {
        final radius = math.min(0.042, math.min(w * 0.14, math.min(h * 0.28, d * 0.14)));
        final coreX = math.max(0.0, hw - radius);
        final coreY = math.max(0.0, hh - radius);
        final coreZ = math.max(0.0, hd - radius);
        const segs = 3;

        _Vec3 roundedPoint(_Vec3 pt) {
          final cx = pt.x.clamp(-coreX, coreX);
          final cy = pt.y.clamp(-coreY, coreY);
          final cz = pt.z.clamp(-coreZ, coreZ);
          final dx = pt.x - cx, dy = pt.y - cy, dz = pt.z - cz;
          final len = math.sqrt(dx * dx + dy * dy + dz * dz);
          if (len < 1e-6) return pt;
          return _Vec3(cx + (dx / len) * radius, cy + (dy / len) * radius, cz + (dz / len) * radius);
        }

        final corners = <_Vec3>[
          _Vec3(-hw, -hh, -hd),
          _Vec3(hw, -hh, -hd),
          _Vec3(hw, hh, -hd),
          _Vec3(-hw, hh, -hd),
          _Vec3(-hw, -hh, hd),
          _Vec3(hw, -hh, hd),
          _Vec3(hw, hh, hd),
          _Vec3(-hw, hh, hd),
        ];
        const facesIdx = <List<int>>[
          [4, 5, 6, 7],
          [1, 0, 3, 2],
          [5, 1, 2, 6],
          [0, 4, 7, 3],
          [7, 6, 2, 3],
          [0, 1, 5, 4],
        ];
        const faceNorms = <_Vec3>[
          _Vec3(0, 0, 1),
          _Vec3(0, 0, -1),
          _Vec3(1, 0, 0),
          _Vec3(-1, 0, 0),
          _Vec3(0, 1, 0),
          _Vec3(0, -1, 0),
        ];

        for (var f = 0; f < 6; f++) {
          final cIdx = facesIdx[f];
          final pA = corners[cIdx[0]];
          final pB = corners[cIdx[1]];
          final pC = corners[cIdx[2]];
          final pD = corners[cIdx[3]];
          final grid = <List<_Vec3>>[];
          for (var r = 0; r <= segs; r++) {
            final v = r / segs;
            final row = <_Vec3>[];
            for (var c = 0; c <= segs; c++) {
              final u = c / segs;
              final lx = (pA.x * (1 - u) + pB.x * u) * (1 - v) + (pD.x * (1 - u) + pC.x * u) * v;
              final ly = (pA.y * (1 - u) + pB.y * u) * (1 - v) + (pD.y * (1 - u) + pC.y * u) * v;
              final lz = (pA.z * (1 - u) + pB.z * u) * (1 - v) + (pD.z * (1 - u) + pC.z * u) * v;
              row.add(toWorld(roundedPoint(_Vec3(lx, ly, lz))));
            }
            grid.add(row);
          }
          final fNorm = _rotLocal(faceNorms[f], part.rotation);
          for (var r = 0; r < segs; r++) {
            for (var c = 0; c < segs; c++) {
              addWorldTri(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], fNorm, baseColor, mat, isGlass);
              addWorldTri(grid[r][c], grid[r + 1][c + 1], grid[r + 1][c], fNorm, baseColor, mat, isGlass);
            }
          }
        }
        continue;
      }

      // Caja nítida para postes, jaladeras y molduras delgadas
      final pts = <_Vec3>[
        toWorld(_Vec3(-hw, -hh, -hd)),
        toWorld(_Vec3(hw, -hh, -hd)),
        toWorld(_Vec3(hw, hh, -hd)),
        toWorld(_Vec3(-hw, hh, -hd)),
        toWorld(_Vec3(-hw, -hh, hd)),
        toWorld(_Vec3(hw, -hh, hd)),
        toWorld(_Vec3(hw, hh, hd)),
        toWorld(_Vec3(-hw, hh, hd)),
      ];
      const boxFaces = <List<int>>[
        [4, 5, 6, 7],
        [1, 0, 3, 2],
        [5, 1, 2, 6],
        [0, 4, 7, 3],
        [7, 6, 2, 3],
        [0, 1, 5, 4],
      ];
      const boxNorms = <_Vec3>[
        _Vec3(0, 0, 1),
        _Vec3(0, 0, -1),
        _Vec3(1, 0, 0),
        _Vec3(-1, 0, 0),
        _Vec3(0, 1, 0),
        _Vec3(0, -1, 0),
      ];
      for (var f = 0; f < 6; f++) {
        final q = boxFaces[f];
        final n = _rotLocal(boxNorms[f], part.rotation);
        addWorldTri(pts[q[0]], pts[q[1]], pts[q[2]], n, baseColor, mat, isGlass);
        addWorldTri(pts[q[0]], pts[q[2]], pts[q[3]], n, baseColor, mat, isGlass);
      }
    }

    for (final t in opaqueTris) {
      _rasterizeTri(t, width, height, rgba, zBuf);
    }
    for (final t in glassTris) {
      _rasterizeTri(t, width, height, rgba, zBuf);
    }

    return rgba;
  }

  static void _rasterizeTri(
    _Tri tri,
    int width,
    int height,
    Uint8List rgba,
    Float32List zBuf,
  ) {
    final v0 = tri.a, v1 = tri.b, v2 = tri.c;
    final area = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v1.sy - v0.sy) * (v2.sx - v0.sx);
    if (area.abs() < 1e-4) return;
    final invArea = 1.0 / area;

    final minX = math.max(0, math.min(v0.sx, math.min(v1.sx, v2.sx)).floor());
    final maxX = math.min(width - 1, math.max(v0.sx, math.max(v1.sx, v2.sx)).ceil());
    final minY = math.max(0, math.min(v0.sy, math.min(v1.sy, v2.sy)).floor());
    final maxY = math.min(height - 1, math.max(v0.sy, math.max(v1.sy, v2.sy)).ceil());
    if (minX > maxX || minY > maxY) return;

    final specLift = (tri.specular * 255).round();
    final isWood = tri.material == 'wood';
    final isFabric = tri.material == 'fabric';
    final alphaVal = tri.translucent ? 168 : 255;

    for (var py = minY; py <= maxY; py++) {
      final fy = py + 0.5;
      for (var px = minX; px <= maxX; px++) {
        final fx = px + 0.5;
        final w0 = ((v1.sx - fx) * (v2.sy - fy) - (v1.sy - fy) * (v2.sx - fx)) * invArea;
        final w1 = ((v2.sx - fx) * (v0.sy - fy) - (v2.sy - fy) * (v0.sx - fx)) * invArea;
        final w2 = 1.0 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;

        final pz = w0 * v0.depth + w1 * v1.depth + w2 * v2.depth;
        final idx = py * width + px;
        if (pz <= zBuf[idx]) continue;

        final worldY = w0 * v0.wy + w1 * v1.wy + w2 * v2.wy;
        final aoFloor = 0.87 + 0.13 * (worldY / 0.25).clamp(0.0, 1.0);

        // Micro-variación sutil de veta o tejido sin artefactos de patrón
        var grain = 1.0;
        if (isWood) {
          grain = 0.96 + 0.04 * math.sin((px * 0.28 + py * 0.09) + worldY * 14.0);
        } else if (isFabric) {
          grain = ((px + py) & 1) == 0 ? 1.015 : 0.985;
        }

        final f = tri.shade * aoFloor * grain;
        final nr = (tri.r * f + specLift).round().clamp(0, 255);
        final ng = (tri.g * f + specLift * 0.96).round().clamp(0, 255);
        final nb = (tri.bCol * f + specLift * 0.90).round().clamp(0, 255);
        final pOff = idx * 4;

        if (!tri.translucent) {
          zBuf[idx] = pz;
          rgba[pOff] = nr;
          rgba[pOff + 1] = ng;
          rgba[pOff + 2] = nb;
          rgba[pOff + 3] = 255;
        } else {
          final invA = 255 - alphaVal;
          rgba[pOff] = ((nr * alphaVal + rgba[pOff] * invA) ~/ 255).clamp(0, 255);
          rgba[pOff + 1] = ((ng * alphaVal + rgba[pOff + 1] * invA) ~/ 255).clamp(0, 255);
          rgba[pOff + 2] = ((nb * alphaVal + rgba[pOff + 2] * invA) ~/ 255).clamp(0, 255);
          rgba[pOff + 3] = math.max(rgba[pOff + 3], alphaVal);
        }
      }
    }
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

class NovaLogo extends StatefulWidget {
  final double size;
  final bool animated;
  final String? assetPath;
  final Color? color;

  const NovaLogo({
    super.key,
    this.size = 120,
    this.animated = false,
    this.assetPath,
    this.color,
  });

  @override
  State<NovaLogo> createState() => _NovaLogoState();
}

class _NovaLogoState extends State<NovaLogo> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2800),
    );
    if (widget.animated) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  void didUpdateWidget(NovaLogo oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.animated && !_controller.isAnimating) {
      _controller.repeat(reverse: true);
    } else if (!widget.animated && _controller.isAnimating) {
      _controller.stop();
      _controller.reset();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final image = SvgPicture.asset(
      widget.assetPath ?? 'assets/logo-nova.svg',
      width: widget.size,
      height: widget.size * 500 / 1200,
      fit: BoxFit.contain,
      colorFilter: ColorFilter.mode(widget.color ?? scheme.onSurface, BlendMode.srcIn),
    );

    if (!widget.animated) return image;

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        final dy = -3.5 * Curves.easeInOut.transform(_controller.value);
        return Transform.translate(offset: Offset(0, dy), child: child);
      },
      child: image,
    );
  }
}

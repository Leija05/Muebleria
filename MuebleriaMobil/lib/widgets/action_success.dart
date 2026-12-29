import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../design_system.dart';

Future<void> showActionSuccess(
  BuildContext context, {
  required String title,
  String? detail,
  String? amount,
  IconData icon = Icons.check_rounded,
}) async {
  final reducedMotion = MediaQuery.of(context).disableAnimations;
  await showGeneralDialog<void>(
    context: context,
    barrierDismissible: false,
    barrierLabel: title,
    barrierColor: const Color(0x520B1510),
    transitionDuration: reducedMotion ? Duration.zero : const Duration(milliseconds: 240),
    pageBuilder: (dialogContext, _, __) => _ActionSuccessDialog(
      title: title,
      detail: detail,
      amount: amount,
      icon: icon,
      reducedMotion: reducedMotion,
    ),
    transitionBuilder: (dialogContext, animation, _, child) {
      final curved = CurvedAnimation(parent: animation, curve: Curves.easeOutCubic);
      return FadeTransition(
        opacity: curved,
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.92, end: 1).animate(curved),
          child: child,
        ),
      );
    },
  );
}

class _ActionSuccessDialog extends StatefulWidget {
  final String title;
  final String? detail;
  final String? amount;
  final IconData icon;
  final bool reducedMotion;

  const _ActionSuccessDialog({
    required this.title,
    required this.detail,
    required this.amount,
    required this.icon,
    required this.reducedMotion,
  });

  @override
  State<_ActionSuccessDialog> createState() => _ActionSuccessDialogState();
}

class _ActionSuccessDialogState extends State<_ActionSuccessDialog> {
  Timer? _dismissTimer;

  @override
  void initState() {
    super.initState();
    _dismissTimer = Timer(const Duration(milliseconds: 1900), () {
      if (mounted) Navigator.of(context).pop();
    });
  }

  @override
  void dispose() {
    _dismissTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = [
      AppColors.brand,
      AppColors.success,
      const Color(0xFFE3AD45),
      const Color(0xFF58A9CF),
    ];
    final duration = widget.reducedMotion ? Duration.zero : const Duration(milliseconds: 720);

    return Dialog(
      backgroundColor: Colors.transparent,
      elevation: 0,
      insetPadding: const EdgeInsets.symmetric(horizontal: 28),
      child: Semantics(
        liveRegion: true,
        child: Container(
          width: 360,
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 24),
          decoration: BoxDecoration(
            color: theme.colorScheme.surface,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: theme.colorScheme.outlineVariant.withAlpha(153)),
            boxShadow: const [
              BoxShadow(color: Color(0x26000000), blurRadius: 36, offset: Offset(0, 18)),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 116,
                height: 116,
                child: Stack(
                  alignment: Alignment.center,
                  clipBehavior: Clip.none,
                  children: [
                    for (var i = 0; i < 8; i++)
                      TweenAnimationBuilder<double>(
                        tween: Tween(begin: 0, end: 1),
                        duration: duration,
                        curve: Curves.easeOutCubic,
                        builder: (context, progress, child) {
                          final angle = i * math.pi / 4;
                          final distance = 48 * progress;
                          return Transform.translate(
                            offset: Offset(math.cos(angle) * distance, math.sin(angle) * distance),
                            child: Opacity(opacity: (1 - progress).clamp(0, 1).toDouble(), child: child),
                          );
                        },
                        child: Container(
                          width: 9,
                          height: 13,
                          decoration: BoxDecoration(
                            color: colors[i % colors.length],
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                      ),
                    TweenAnimationBuilder<double>(
                      tween: Tween(begin: widget.reducedMotion ? 1 : 0.45, end: 1),
                      duration: duration,
                      curve: Curves.elasticOut,
                      builder: (context, scale, child) => Transform.scale(scale: scale, child: child),
                      child: Container(
                        width: 76,
                        height: 76,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: const LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFF43C987), Color(0xFF168753)],
                          ),
                          boxShadow: [
                            BoxShadow(color: AppColors.success.withAlpha(71), blurRadius: 20, offset: const Offset(0, 8)),
                          ],
                        ),
                        child: Icon(widget.icon, color: Colors.white, size: 38),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Text(
                widget.title,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              if (widget.detail != null) ...[
                const SizedBox(height: 6),
                Text(widget.detail!, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium),
              ],
              if (widget.amount != null) ...[
                const SizedBox(height: 12),
                Text(
                  widget.amount!,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.titleLarge?.copyWith(color: AppColors.success, fontWeight: FontWeight.w800),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

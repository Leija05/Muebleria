import 'package:flutter/material.dart';

import '../design_system.dart';

enum NovaDialogTone { brand, danger, warning, success, info }

extension NovaDialogToneX on NovaDialogTone {
  Color get color {
    switch (this) {
      case NovaDialogTone.brand:
        return AppColors.brand;
      case NovaDialogTone.danger:
        return AppColors.error;
      case NovaDialogTone.warning:
        return AppColors.warning;
      case NovaDialogTone.success:
        return AppColors.success;
      case NovaDialogTone.info:
        return AppColors.info;
    }
  }

  IconData get fallbackIcon {
    switch (this) {
      case NovaDialogTone.brand:
        return Icons.auto_awesome_rounded;
      case NovaDialogTone.danger:
        return Icons.warning_amber_rounded;
      case NovaDialogTone.warning:
        return Icons.info_outline_rounded;
      case NovaDialogTone.success:
        return Icons.check_circle_outline_rounded;
      case NovaDialogTone.info:
        return Icons.info_outline_rounded;
    }
  }
}

class NovaDialogAction {
  final String label;
  final VoidCallback onPressed;
  final bool filled;
  final bool danger;
  final IconData? icon;

  const NovaDialogAction({
    required this.label,
    required this.onPressed,
    this.filled = false,
    this.danger = false,
    this.icon,
  });
}

Future<T?> showNovaDialog<T>({
  required BuildContext context,
  required String title,
  String? subtitle,
  IconData? icon,
  NovaDialogTone tone = NovaDialogTone.brand,
  required List<Widget> children,
  required List<NovaDialogAction> Function(BuildContext ctx) actionsBuilder,
  bool barrierDismissible = true,
}) {
  final scheme = Theme.of(context).colorScheme;
  final accent = tone.color;
  final dark = scheme.brightness == Brightness.dark;
  final maxHeight = MediaQuery.sizeOf(context).height * 0.62;
  return showDialog<T>(
    context: context,
    barrierDismissible: barrierDismissible,
    builder: (ctx) => Dialog(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: BorderSide(color: scheme.outlineVariant, width: 0.8),
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: 520),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: dark ? 0.16 : 0.09),
                  border: Border(bottom: BorderSide(color: accent.withValues(alpha: 0.18))),
                ),
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
                child: Row(
                  children: [
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: accent,
                        borderRadius: BorderRadius.circular(13),
                      ),
                      child: Icon(icon ?? tone.fallbackIcon, color: Colors.white, size: 22),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            title,
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: scheme.onSurface,
                              height: 1.2,
                            ),
                          ),
                          if (subtitle != null && subtitle.trim().isNotEmpty) ...[
                            const SizedBox(height: 3),
                            Text(
                              subtitle,
                              style: TextStyle(
                                fontSize: 12.5,
                                color: scheme.onSurfaceVariant,
                                height: 1.35,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Cerrar',
                      onPressed: () => Navigator.of(ctx).pop(),
                      icon: Icon(Icons.close, size: 20, color: scheme.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: maxHeight),
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: children,
                  ),
                ),
              ),
              if (actionsBuilder(ctx).isNotEmpty)
                Container(
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainerLow,
                    border: Border(top: BorderSide(color: scheme.outlineVariant)),
                  ),
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 14),
                  child: SafeArea(
                    top: false,
                    child: Wrap(
                      alignment: WrapAlignment.end,
                      spacing: 10,
                      runSpacing: 8,
                      children: actionsBuilder(ctx).map((a) {
                        final label = a.icon == null ? a.label : null;
                        if (a.filled) {
                          return FilledButton.icon(
                            onPressed: a.onPressed,
                            icon: Icon(a.icon ?? Icons.check_rounded, size: 17),
                            label: Text(label ?? a.label),
                            style: a.danger
                                ? FilledButton.styleFrom(backgroundColor: AppColors.error, foregroundColor: Colors.white)
                                : null,
                          );
                        }
                        if (a.icon != null) {
                          return OutlinedButton.icon(
                            onPressed: a.onPressed,
                            icon: Icon(a.icon, size: 17),
                            label: Text(a.label),
                          );
                        }
                        return TextButton(onPressed: a.onPressed, child: Text(label ?? a.label));
                      }).toList(),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  );
}

class NovaDialogSection extends StatelessWidget {
  final String title;
  final Widget child;

  const NovaDialogSection({super.key, required this.title, required this.child});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title.toUpperCase(),
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.9,
              color: scheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 7),
          child,
        ],
      ),
    );
  }
}

class NovaDialogKeyValue extends StatelessWidget {
  final String label;
  final String value;
  final Widget? trailing;

  const NovaDialogKeyValue({super.key, required this.label, required this.value, this.trailing});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 104,
            child: Text(label, style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant)),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: scheme.onSurface),
              softWrap: true,
            ),
          ),
          if (trailing != null) ...[const SizedBox(width: 8), trailing!],
        ],
      ),
    );
  }
}

class NovaDialogField extends StatelessWidget {
  final TextEditingController controller;
  final String label;
  final String? hint;
  final IconData? icon;
  final TextInputType? keyboardType;
  final int? maxLines;
  final bool autofocus;
  final bool obscureText;
  final String? Function(String?)? validator;

  const NovaDialogField({
    super.key,
    required this.controller,
    required this.label,
    this.hint,
    this.icon,
    this.keyboardType,
    this.maxLines = 1,
    this.autofocus = false,
    this.obscureText = false,
    this.validator,
  });

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: controller,
        autofocus: autofocus,
        keyboardType: keyboardType,
        maxLines: maxLines,
        obscureText: obscureText,
        validator: validator,
        decoration: fieldDecoration(label, hint: hint, prefix: icon == null ? null : Icon(icon, size: 20)),
      );
}

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../design_system.dart';
import '../license.dart';

Future<void> showRenewalSheet(BuildContext context, LicenseState status) async {
  final paidPlans = status.plans
      .where((p) => p.renewalPrice > 0 && p.id != 'personalizado')
      .toList();
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Theme.of(context).colorScheme.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _RenewalSheet(status: status, plans: paidPlans),
  );
}

class _RenewalSheet extends StatefulWidget {
  final LicenseState status;
  final List<LicensePlan> plans;

  const _RenewalSheet({required this.status, required this.plans});

  @override
  State<_RenewalSheet> createState() => _RenewalSheetState();
}

class _RenewalSheetState extends State<_RenewalSheet> {
  String? _selectedId;

  String _money(int v) {
    final s = v.toString();
    final buf = StringBuffer();
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 == 0) buf.write(',');
      buf.write(s[i]);
    }
    return '\$$buf MXN';
  }

  String get _message {
    final chosen = widget.plans.where((p) => p.id == _selectedId).toList();
    final lines = <String>[
      'Hola, quiero renovar la licencia de Nova Furniture.',
      'Código de dispositivo: ${widget.status.deviceCode}',
      if (widget.status.expiresAt != null && widget.status.expiresAt!.isNotEmpty)
        'Vencimiento actual: ${widget.status.expiresAt}',
      '',
      'Licencia seleccionada:',
      ...chosen.map((p) =>
          '- ${p.renewalName} · ${_money(p.renewalPrice)} (${p.months} mes${p.months == 1 ? '' : 'es'})'),
      '',
      '¿Me compartes los pasos y el token para activarla?',
    ];
    return lines.join('\n');
  }

  Future<void> _launchUri(Uri uri, String label) async {
    try {
      final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!ok) {
        final fallback = await launchUrl(uri, mode: LaunchMode.platformDefault);
        if (!fallback && mounted) {
          toast(context, 'No se pudo abrir $label', error: true);
        }
      }
    } catch (_) {
      try {
        final fallback = await launchUrl(uri, mode: LaunchMode.platformDefault);
        if (!fallback && mounted) {
          toast(context, 'No se pudo abrir $label', error: true);
        }
      } catch (_) {
        if (mounted) toast(context, 'No se pudo abrir $label', error: true);
      }
    }
  }

  Future<void> _send(bool whatsapp, {bool requirePlan = true}) async {
    if (requirePlan && _selectedId == null) {
      toast(context, 'Selecciona 1 licencia para continuar', error: true);
      return;
    }
    final text = _selectedId != null
        ? _message
        : 'Hola, quiero renovar la licencia de Nova Furniture.\nCódigo de dispositivo: ${widget.status.deviceCode}';
    final encoded = Uri.encodeComponent(text);
    final uri = whatsapp
        ? Uri.parse('https://wa.me/${widget.status.whatsapp}?text=$encoded')
        : Uri.parse('mailto:${widget.status.email}?subject=${Uri.encodeComponent('Renovación de licencia Nova Furniture')}&body=$encoded');
    await _launchUri(uri, whatsapp ? 'WhatsApp' : 'el correo');
  }

  void _selectOne(LicensePlan plan) {
    setState(() {
      _selectedId = _selectedId == plan.id ? null : plan.id;
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        12,
        20,
        MediaQuery.viewInsetsOf(context).bottom + 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 42,
              height: 4,
              decoration: BoxDecoration(
                color: scheme.outlineVariant,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.brand.withValues(alpha: .12),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: const Icon(Icons.autorenew_rounded, color: AppColors.brand, size: 23),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Renovar licencia',
                        style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 2),
                    Text(
                      'Selecciona 1 licencia para enviar tu solicitud',
                      style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (widget.plans.isEmpty)
            const AppCard(
              child: Text('No hay planes de renovación disponibles. Contacta al desarrollador.'),
            )
          else
            ConstrainedBox(
              constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.44),
              child: ListView.separated(
                shrinkWrap: true,
                itemCount: widget.plans.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (_, index) {
                  final plan = widget.plans[index];
                  final active = _selectedId == plan.id;
                  return Material(
                    color: active
                        ? AppColors.brand.withValues(alpha: .08)
                        : scheme.surfaceContainerLow,
                    borderRadius: BorderRadius.circular(16),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () => _selectOne(plan),
                      child: Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: active ? AppColors.brand : scheme.outlineVariant,
                            width: active ? 2 : 1,
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 22,
                              height: 22,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: active ? AppColors.brand : Colors.transparent,
                                border: Border.all(
                                    color: active ? AppColors.brand : scheme.outline),
                              ),
                              child: active
                                  ? const Icon(Icons.check, size: 14, color: Colors.white)
                                  : null,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(plan.renewalName,
                                      style: const TextStyle(
                                          fontSize: 14.5, fontWeight: FontWeight.w800)),
                                  if (plan.renewalIncludes.isNotEmpty) ...[
                                    const SizedBox(height: 2),
                                    Text(plan.renewalIncludes,
                                        style: TextStyle(
                                            fontSize: 11.5, color: scheme.onSurfaceVariant)),
                                  ],
                                  if (plan.detail.isNotEmpty) ...[
                                    const SizedBox(height: 2),
                                    Text(plan.detail,
                                        style: TextStyle(
                                            fontSize: 11, color: AppColors.brandDark)),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              _money(plan.renewalPrice),
                              style: const TextStyle(
                                  fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.brand),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          const SizedBox(height: 14),
          if (_selectedId != null) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: scheme.surfaceContainerLow,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: scheme.outlineVariant),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('MENSAJE QUE SE ENVIARÁ',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: .8)),
                  const SizedBox(height: 6),
                  Text(
                    _message,
                    style: TextStyle(fontSize: 12, height: 1.45, color: scheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ],
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: _selectedId == null ? null : () => _send(true),
                  icon: const Icon(Icons.chat_rounded, size: 18),
                  label: const Text('WhatsApp'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _selectedId == null ? null : () => _send(false),
                  icon: const Icon(Icons.mail_rounded, size: 18),
                  label: const Text('Correo'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: scheme.surfaceContainerLow,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: scheme.outlineVariant),
            ),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 6,
              children: [
                ActionChip(
                  avatar: const Icon(Icons.chat_rounded, color: Color(0xFF16A34A), size: 17),
                  label: Text(widget.status.phone, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                  onPressed: () => _send(true, requirePlan: false),
                ),
                ActionChip(
                  avatar: Icon(Icons.mail_outline_rounded, color: AppColors.brand, size: 17),
                  label: Text(widget.status.email, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12)),
                  onPressed: () => _send(false, requirePlan: false),
                ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          TextButton.icon(
            onPressed: _selectedId == null
                ? null
                : () async {
                    await Clipboard.setData(ClipboardData(text: _message));
                    if (context.mounted) toast(context, 'Mensaje copiado');
                  },
            icon: const Icon(Icons.copy_all_outlined, size: 16),
            label: const Text('Copiar mensaje'),
          ),
        ],
      ),
    );
  }
}

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ai.dart';
import '../api.dart';
import '../design_system.dart';
import '../widgets/action_success.dart';
import '../widgets/ai_3d_viewer.dart';
import '../widgets/nova_dialog.dart';

class AIStudioPage extends StatefulWidget {
  const AIStudioPage({super.key});

  @override
  State<AIStudioPage> createState() => _AIStudioPageState();
}

class _AIStudioPageState extends State<AIStudioPage>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  final List<String> _photos = [];
  FurnitureSpec3D? _spec;
  List<FurnitureSpec3D> _detectedItems = [];
  int _selectedIdx = 0;
  bool _analyzing = false;
  bool _savingAll = false;
  bool _generatingDesc = false;
  final _sku = TextEditingController();
  final _model = TextEditingController();
  final _priceCash = TextEditingController();
  final _priceCredit = TextEditingController();

  final _question = TextEditingController();
  final _chatScroll = ScrollController();
  final List<_ChatMessage> _messages = [
    _ChatMessage(
      role: 'ai',
      text: '¡Hola! Puedo consultar tus ventas y también ayudarte a registrar datos. Si me pides agregar un cliente o ajustar stock, primero te mostraré la confirmación antes de hacer cualquier cambio.',
    ),
  ];
  bool _asking = false;
  Map<String, dynamic>? _pendingAction;
  bool _confirming = false;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    _sku.dispose();
    _model.dispose();
    _priceCash.dispose();
    _priceCredit.dispose();
    _question.dispose();
    _chatScroll.dispose();
    super.dispose();
  }

  void _applySpec(FurnitureSpec3D target) {
    final prefix = target.shape3d.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '').toUpperCase();
    final shortPrefix = prefix.isEmpty ? 'MUEBL' : prefix.substring(0, prefix.length > 5 ? 5 : prefix.length);
    final estCash = ((target.widthCm * target.depthCm * 0.48) / 100).round() * 100;
    final cashFinal = estCash < 1200 ? 1200 : estCash;
    setState(() {
      _spec = target;
      _sku.text = 'MOD-$shortPrefix-${100 + DateTime.now().millisecond % 900}';
      _model.text = target.model;
      _priceCash.text = '$cashFinal';
      _priceCredit.text = '${((cashFinal * 1.16) / 100).round() * 100}';
    });
  }

  Future<void> _pick(ImageSource source) async {
    try {
      if (source == ImageSource.gallery) {
        final files = await ImagePicker().pickMultiImage(imageQuality: 85, maxWidth: 1200);
        if (files.isEmpty) return;
        for (final x in files.take(4 - _photos.length)) {
          final bytes = await x.readAsBytes();
          final data = await compressToDataUrl(bytes);
          _photos.add(data);
        }
      } else {
        final x = await ImagePicker().pickImage(source: source, imageQuality: 85, maxWidth: 1200);
        if (x == null) return;
        final bytes = await x.readAsBytes();
        final data = await compressToDataUrl(bytes);
        if (_photos.length < 4) _photos.add(data);
      }
      if (!mounted) return;
      setState(() {
        _spec = null;
        _detectedItems = [];
      });
    } catch (e) {
      if (mounted) toast(context, 'No se pudo abrir la imagen: ${cleanError(e)}', error: true);
    }
  }

  Future<void> _analyze() async {
    if (_photos.isEmpty) {
      toast(context, 'Primero toma o elige al menos una foto del mueble', error: true);
      return;
    }
    setState(() => _analyzing = true);
    try {
      final spec = await AIService.analyzePhotos(_photos);
      if (!mounted) return;
      final list = spec.detectedItems.isNotEmpty
          ? (spec.detectedItems.length > 1 && spec.detectedItems.first.name != spec.name
              ? [spec, ...spec.detectedItems]
              : spec.detectedItems)
          : [spec];
      _detectedItems = list;
      _selectedIdx = 0;
      _applySpec(spec);
      if (spec.fallbackNote != null && spec.fallbackNote!.isNotEmpty) {
        toast(
          context,
          'IA en la nube no respondió (${cleanError(spec.fallbackNote!)}); se usó estimación local.',
          error: true,
        );
      } else {
        toast(context, 'Modelo 3D listo: ${spec.parts.length} piezas · ${list.length} mueble(s) detectado(s)');
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _analyzing = false);
    }
  }

  Future<void> _saveProduct() async {
    final spec = _spec;
    if (spec == null) return;
    if (_sku.text.trim().isEmpty) {
      toast(context, 'Ingresa una clave SKU', error: true);
      return;
    }
    try {
      await Api.post('/products', {
        'sku': _sku.text.trim().toUpperCase(),
        'name': spec.name,
        if (_model.text.trim().isNotEmpty) 'model': _model.text.trim(),
        'category': spec.category,
        'shape_3d': spec.shape3d,
        'width_cm': spec.widthCm,
        'height_cm': spec.heightCm,
        'depth_cm': spec.depthCm,
        'color_hex': spec.colorHex,
        'material': spec.material,
        'image_url': _photos.isNotEmpty ? _photos.first : null,
        'spec_3d': spec.toJson(),
        'price_cash': num.tryParse(_priceCash.text) ?? 0,
        'price_credit': num.tryParse(_priceCredit.text) ?? 0,
        'cost': 0,
        'min_stock': 1,
      });
      if (mounted) toast(context, 'Mueble 3D guardado en el catálogo');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  Future<void> _saveAllDetected() async {
    if (_detectedItems.length <= 1 || _savingAll) return;
    setState(() => _savingAll = true);
    var saved = 0;
    try {
      for (var i = 0; i < _detectedItems.length; i++) {
        final item = _detectedItems[i];
        final pfx = item.shape3d.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '').toUpperCase();
        final sp = pfx.isEmpty ? 'MUEBL' : pfx.substring(0, pfx.length > 5 ? 5 : pfx.length);
        final est = (((item.widthCm * item.depthCm * 0.48) / 100).round() * 100).clamp(1200, 999999);
        await Api.post('/products', {
          'sku': 'IA-$sp-${DateTime.now().microsecondsSinceEpoch % 100000}-${i + 1}',
          'name': item.name,
          if (item.model.trim().isNotEmpty) 'model': item.model.trim(),
          'category': item.category,
          'shape_3d': item.shape3d,
          'width_cm': item.widthCm,
          'height_cm': item.heightCm,
          'depth_cm': item.depthCm,
          'color_hex': item.colorHex,
          'material': item.material,
          'image_url': _photos.isNotEmpty ? _photos.first : null,
          'spec_3d': item.toJson(),
          'price_cash': est,
          'price_credit': ((est * 1.16) / 100).round() * 100,
          'cost': 0,
          'min_stock': 1,
        });
        saved++;
      }
      if (mounted) toast(context, '$saved muebles 3D guardados en el catálogo');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _savingAll = false);
    }
  }

  Future<void> _generateContent() async {
    final spec = _spec;
    if (spec == null || _generatingDesc) return;
    setState(() => _generatingDesc = true);
    try {
      final res = await AIService.describeProduct({
        'name': spec.name,
        'category': spec.category,
        'material': spec.material,
        'width_cm': spec.widthCm,
        'height_cm': spec.heightCm,
        'depth_cm': spec.depthCm,
        'price_cash': num.tryParse(_priceCash.text) ?? 0,
        'price_credit': num.tryParse(_priceCredit.text) ?? 0,
      });
      if (!mounted) return;
      final scheme = Theme.of(context).colorScheme;
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: .75,
          builder: (ctx, ctrl) => ListView(
            controller: ctrl,
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
            children: [
              _SafeText(_safeWrap(res.title),
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 12),
              _SafeText(_safeWrap(res.description)),
              if (res.features.isNotEmpty) ...[
                const SizedBox(height: 12),
                ...res.features.map((f) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: _SafeText(_safeWrap('• $f')),
                    )),
              ],
              const SizedBox(height: 16),
              AppCard(
                backgroundColor: scheme.primaryContainer.withValues(alpha: .42),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _SafeText(
                      _safeWrap(res.whatsapp),
                      style: TextStyle(fontSize: 13, height: 1.5, color: scheme.onSurface),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () async {
                              await Clipboard.setData(ClipboardData(text: res.whatsapp));
                              if (ctx.mounted) toast(ctx, 'Mensaje copiado');
                            },
                            icon: const Icon(Icons.copy_rounded, size: 17),
                            label: const Text('Copiar'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: () async {
                              final uri = Uri.parse(
                                'https://wa.me/?text=${Uri.encodeComponent(res.whatsapp)}',
                              );
                              await launchUrl(uri, mode: LaunchMode.externalApplication);
                            },
                            icon: const Icon(Icons.send_rounded, size: 17),
                            label: const Text('WhatsApp'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      if (mounted) setState(() => _generatingDesc = false);
    }
  }

  void _scrollChatToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_chatScroll.hasClients) {
        _chatScroll.animateTo(
          _chatScroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _ask([String? text]) async {
    final q = (text ?? _question.text).trim();
    if (q.isEmpty || _asking) return;
    setState(() {
      _messages.add(_ChatMessage(role: 'user', text: q));
      _question.clear();
      _asking = true;
    });
    try {
      final res = await AIService.assistantDetailed(q);
      if (!mounted) return;
      setState(() {
        final ans = '${res['answer'] ?? ''}';
        final provider = '${res['provider'] ?? ''}';
        String? template;
        if (provider == 'guia' && ans.contains('\n\n')) {
          template = ans.split('\n\n').skip(1).join('\n\n').trim();
        }
        _messages.add(_ChatMessage(
          role: 'ai',
          text: ans,
          template: template,
        ));
        final action = res['pending_action'];
        _pendingAction = action is Map<String, dynamic> ? action : null;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _messages.add(_ChatMessage(role: 'ai', text: cleanError(e))));
      }
    } finally {
      if (mounted) setState(() => _asking = false);
      _scrollChatToBottom();
    }
  }

  Future<void> _confirmAction() async {
    final action = _pendingAction;
    if (action == null || _confirming) return;
    final token = '${action['action_token'] ?? ''}';
    if (token.isEmpty) return;
    setState(() => _confirming = true);
    try {
      final res = await AIService.confirmAssistantAction(token);
      if (!mounted) return;
      final msg = '${res['message'] ?? 'Cambio aplicado correctamente.'}';
      setState(() {
        _pendingAction = null;
        _messages.add(_ChatMessage(role: 'ai', text: msg, confirmed: true));
      });
      await showActionSuccess(
        context,
        title: '¡Cambio confirmado!',
        detail: msg,
        icon: Icons.verified_rounded,
      );
    } catch (e) {
      if (mounted) {
        toast(context, e, error: true);
        setState(() => _messages.add(_ChatMessage(role: 'ai', text: cleanError(e))));
      }
    } finally {
      if (mounted) setState(() => _confirming = false);
    }
  }

  void _cancelAction() {
    setState(() {
      _pendingAction = null;
      _messages.add(const _ChatMessage(
        role: 'ai',
        text: 'Acción cancelada. No se realizó ningún cambio.',
      ));
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              colors: [scheme.primary, AppColors.brandDark],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: const BorderRadius.vertical(bottom: Radius.circular(22)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: .18),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.auto_awesome, color: Colors.white),
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Estudio IA 3D',
                            style: TextStyle(
                                color: Colors.white,
                                fontSize: 18,
                                fontWeight: FontWeight.w800)),
                        Text('Multi-vista → Todos los muebles en 3D',
                            style: TextStyle(
                                color: Colors.white70, fontSize: 12)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
            ],
          ),
        ),
        TabBar(
          controller: _tabs,
          labelStyle: const TextStyle(fontWeight: FontWeight.w700),
          tabs: const [
            Tab(text: 'Foto → 3D'),
            Tab(text: 'Asistente'),
          ],
        ),
        Expanded(
          child: TabBarView(
            controller: _tabs,
            children: [_photoTab(), _assistantTab()],
          ),
        ),
      ],
    );
  }

  Widget _photoTab() => ListView(
        primary: false,
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('1. Toma o sube hasta 4 fotos (${_photos.length}/4)',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (_photos.isNotEmpty)
                  SizedBox(
                    height: 140,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: _photos.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 10),
                      itemBuilder: (_, idx) => Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: Image.memory(
                              base64Decode(_photos[idx].split(',').last),
                              width: 132,
                              height: 140,
                              fit: BoxFit.cover,
                            ),
                          ),
                          Positioned(
                            top: 6,
                            right: 6,
                            child: InkWell(
                              onTap: () => setState(() {
                                _photos.removeAt(idx);
                                _spec = null;
                                _detectedItems = [];
                              }),
                              child: const CircleAvatar(
                                radius: 13,
                                backgroundColor: Colors.black87,
                                child: Icon(Icons.close, size: 15, color: Colors.white),
                              ),
                            ),
                          ),
                          Positioned(
                            bottom: 6,
                            left: 6,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: Colors.black87,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text('Vista ${idx + 1}', style: const TextStyle(color: Colors.white, fontSize: 10)),
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  Container(
                    height: 120,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surfaceContainerHighest.withValues(alpha: .5),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.add_a_photo_outlined, size: 34),
                        SizedBox(height: 6),
                        Text('Sube ángulos del mueble o habitación completa',
                            style: TextStyle(fontSize: 12)),
                      ],
                    ),
                  ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _photos.length >= 4 ? null : () => _pick(ImageSource.camera),
                        icon: const Icon(Icons.photo_camera_outlined, size: 18),
                        label: const Text('Cámara'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _photos.length >= 4 ? null : () => _pick(ImageSource.gallery),
                        icon: const Icon(Icons.photo_library_outlined, size: 18),
                        label: const Text('Galería'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                FilledButton.icon(
                  onPressed: _analyzing ? null : _analyze,
                  icon: _analyzing
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                              strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.auto_awesome),
                  label: Text(_analyzing
                      ? 'Analizando todos los muebles...'
                      : 'Analizar y crear modelo 3D'),
                  style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(46)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (_detectedItems.length > 1) ...[
            SectionHeader(title: 'Muebles detectados (${_detectedItems.length}) · Nombre, modelo y medidas'),
            const SizedBox(height: 8),
            SizedBox(
              height: 92,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _detectedItems.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final item = _detectedItems[i];
                  final selected = _selectedIdx == i;
                  return InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () {
                      _selectedIdx = i;
                      _applySpec(item);
                    },
                    child: Container(
                      width: 215,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        color: selected
                            ? Theme.of(context).colorScheme.primaryContainer.withValues(alpha: .55)
                            : Theme.of(context).colorScheme.surface,
                        border: Border.all(
                          color: selected
                              ? Theme.of(context).colorScheme.primary
                              : Theme.of(context).colorScheme.outlineVariant,
                          width: selected ? 1.6 : 1,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            i == 0 ? 'Conjunto: ${item.name}' : item.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Modelo: ${item.model}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: Theme.of(context).colorScheme.primary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${item.widthCm} × ${item.heightCm} × ${item.depthCm} cm · ${item.parts.length} pzas',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11,
                              color: Theme.of(context).colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
          ],
          const SectionHeader(title: '2. Modelo 3D detallado'),
          const SizedBox(height: 10),
          AI3DViewer(spec: _spec),
          if (_spec != null) ...[
            const SizedBox(height: 16),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StatusChip(
                    label: '${_spec!.name.length > 30 ? '${_spec!.name.substring(0, 30)}…' : _spec!.name} · ${(_spec!.confidence * 100).round()}% confianza',
                    color: AppColors.success,
                    icon: Icons.check_circle_outline,
                  ),
                  const SizedBox(height: 10),
                  if (_spec!.description.isNotEmpty)
                    Text(_spec!.description,
                        style: const TextStyle(fontSize: 13, height: 1.45)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      StatusChip(
                          label: '${_spec!.shape3d} · ${_spec!.parts.length} piezas',
                          color: AppColors.info,
                          compact: true),
                      StatusChip(
                          label: '${_spec!.widthCm} × ${_spec!.heightCm} × ${_spec!.depthCm} cm',
                          color: AppColors.brand,
                          compact: true),
                      StatusChip(
                          label: '${_spec!.material} · ${_spec!.colorHex}',
                          color: AppColors.warning,
                          compact: true),
                    ],
                  ),
                  if (_spec!.notes.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    ..._spec!.notes.map((n) => Padding(
                          padding: const EdgeInsets.only(bottom: 3),
                          child: Text('• $n',
                              style: const TextStyle(fontSize: 12)),
                        )),
                  ],
                  const SizedBox(height: 14),
                  const Divider(height: 1),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _sku,
                          decoration: fieldDecoration('Clave SKU'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _model,
                          decoration: fieldDecoration('Modelo'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          controller: _priceCash,
                          keyboardType:
                              const TextInputType.numberWithOptions(decimal: true),
                          decoration: fieldDecoration('Precio contado'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextFormField(
                          controller: _priceCredit,
                          keyboardType:
                              const TextInputType.numberWithOptions(decimal: true),
                          decoration: fieldDecoration('Precio crédito'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Flexible(
                        child: OutlinedButton.icon(
                          onPressed: _generatingDesc ? null : _generateContent,
                          icon: _generatingDesc
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              : const Icon(Icons.description_outlined, size: 18),
                          label: Text(
                            _generatingDesc ? 'Generando...' : 'WhatsApp',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Flexible(
                        child: FilledButton.icon(
                          onPressed: _saveProduct,
                          icon: const Icon(Icons.save_outlined, size: 18),
                          label: const Text('Guardar mueble', overflow: TextOverflow.ellipsis),
                        ),
                      ),
                    ],
                  ),
                  if (_detectedItems.length > 1) ...[
                    const SizedBox(height: 8),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: _savingAll ? null : _saveAllDetected,
                        icon: const Icon(Icons.library_add_outlined, size: 18),
                        label: Text(_savingAll
                            ? 'Guardando todos...'
                            : 'Guardar los ${_detectedItems.length} muebles detectados'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      );

  Widget _assistantTab() => Column(
        children: [
          Container(
            width: double.infinity,
            margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.brand.withValues(alpha: .09),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.brand.withValues(alpha: .22)),
            ),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: AppColors.brand,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 20),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Asistente de negocio',
                          style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
                      const SizedBox(height: 2),
                      Text(
                        'Consultas y cambios con confirmación previa',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                StatusChip(
                  label: 'Activo',
                  color: AppColors.success,
                  compact: true,
                ),
              ],
            ),
          ),
          Expanded(
            child: LayoutBuilder(
              builder: (context, constraints) => ListView(
                controller: _chatScroll,
                primary: false,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
                children: [
                  ..._messages.map((m) => Align(
                        alignment:
                            m.role == 'user' ? Alignment.centerRight : Alignment.centerLeft,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                              maxWidth: (constraints.maxWidth * .88).clamp(180.0, 620.0)),
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 10),
                            decoration: BoxDecoration(
                              color: m.role == 'user'
                                  ? Theme.of(context).colorScheme.primary
                                  : m.confirmed
                                      ? AppColors.success.withValues(alpha: .12)
                                      : Theme.of(context).colorScheme.surface,
                              borderRadius: BorderRadius.circular(16),
                              border: m.role == 'user'
                                  ? null
                                  : Border.all(
                                      color: m.confirmed
                                          ? AppColors.success.withValues(alpha: .35)
                                          : Theme.of(context).colorScheme.outlineVariant),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (m.role == 'ai') ...[
                                  Icon(
                                    m.confirmed
                                        ? Icons.verified_rounded
                                        : Icons.auto_awesome_rounded,
                                    size: 15,
                                    color: m.confirmed ? AppColors.success : AppColors.brand,
                                  ),
                                  const SizedBox(width: 8),
                                ],
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      _SafeText(
                                        _safeWrap(m.text),
                                        style: TextStyle(
                                          fontSize: 13,
                                          height: 1.45,
                                          color: m.role == 'user'
                                              ? Theme.of(context).colorScheme.onPrimary
                                              : Theme.of(context).colorScheme.onSurface,
                                        ),
                                      ),
                                      if (m.template != null && m.template!.isNotEmpty) ...[
                                        const SizedBox(height: 8),
                                        ActionChip(
                                          avatar: const Icon(Icons.edit_note_rounded, size: 16),
                                          label: const Text('Llenar plantilla aquí', style: TextStyle(fontSize: 11.5)),
                                          onPressed: () {
                                            _question.text = m.template!;
                                            _question.selection = TextSelection.fromPosition(
                                              TextPosition(offset: _question.text.length),
                                            );
                                          },
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      )),
                  if (_pendingAction != null) _buildActionCard(context, _pendingAction!),
                  if (_asking)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 8),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                ],
              ),
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                for (final q in [
                  'Agregar cliente',
                  'Modificar cliente',
                  'Agregar producto',
                  'Modificar producto',
                  'Ajustar stock',
                  '¿Cuánto se vendió hoy?',
                  '¿Qué tiene stock bajo?',
                  '¿Cuánto hay por cobrar?',
                  '¿Entregas pendientes?',
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ActionChip(
                      label: Text(q,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5)),
                      onPressed: () => _ask(q),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(
                16, 8, 16, MediaQuery.viewInsetsOf(context).bottom + 14),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _question,
                    minLines: 1,
                    maxLines: 5,
                    keyboardType: TextInputType.multiline,
                    textInputAction: TextInputAction.newline,
                    decoration: fieldDecoration('Pregunta o pega la plantilla con datos...'),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  onPressed: _asking || _confirming ? null : () => _ask(),
                  icon: const Icon(Icons.send_rounded),
                ),
              ],
            ),
          ),
        ],
      );

  Widget _buildActionCard(BuildContext context, Map<String, dynamic> action) {
    final scheme = Theme.of(context).colorScheme;
    final payload = Map<String, dynamic>.from(action['payload'] as Map? ?? {});
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.warning.withValues(alpha: .10),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.warning.withValues(alpha: .4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.rate_review_outlined,
                  size: 19, color: AppColors.warning),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Confirma antes de aplicar · ${action['label'] ?? 'Cambio de datos'}',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ...payload.entries.map((e) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: NovaDialogKeyValue(
                  label: _actionLabel(e.key),
                  value: '${e.value}',
                ),
              )),
          const SizedBox(height: 10),
          _SafeText(
            _safeWrap('${action['confirm_message'] ?? '¿Confirmas este cambio?'}'),
            style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant, height: 1.4),
          ),
          const SizedBox(height: 12),
          Wrap(
            alignment: WrapAlignment.end,
            spacing: 8,
            runSpacing: 6,
            children: [
              OutlinedButton(
                onPressed: _confirming ? null : _cancelAction,
                child: const Text('No aplicar'),
              ),
              FilledButton.icon(
                onPressed: _confirming ? null : _confirmAction,
                icon: _confirming
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.check_rounded, size: 17),
                label: const Text('Confirmar cambio'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  String _actionLabel(String key) {
    const labels = {
      'search_name': 'Buscar',
      'name': 'Nombre',
      'phone': 'Teléfono',
      'address': 'Dirección',
      'neighborhood': 'Colonia',
      'city': 'Ciudad',
      'references_text': 'Referencias',
      'emergency_contact_name': 'Contacto respaldo',
      'emergency_contact_phone': 'Tel. respaldo',
      'credit_limit': 'Crédito',
      'credit_approved': 'Crédito aprobado',
      'id_checked': 'ID verificada',
      'sku': 'Clave SKU',
      'category': 'Categoría',
      'shape_3d': 'Forma 3D',
      'material': 'Material',
      'color': 'Color',
      'width_cm': 'Ancho (cm)',
      'height_cm': 'Alto (cm)',
      'depth_cm': 'Fondo (cm)',
      'price_cash': 'Precio contado',
      'price_credit': 'Precio crédito',
      'cost': 'Costo',
      'stock': 'Stock',
      'min_stock': 'Stock mínimo',
      'zone': 'Zona',
      'qty': 'Cantidad',
      'reason': 'Motivo',
      'concept': 'Concepto',
      'amount': 'Monto',
      'method': 'Método',
    };
    return labels[key] ?? key;
  }
}

String _safeWrap(String text) => text.replaceAllMapped(
      RegExp(r'\S{36,}'),
      (m) => m.group(0)!.replaceAll('', '\u200B'),
    );

class _SafeText extends StatelessWidget {
  final String text;
  final TextStyle? style;

  const _SafeText(this.text, {this.style});

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: style,
        softWrap: true,
        maxLines: null,
      );
}

class _ChatMessage {
  final String role;
  final String text;
  final bool confirmed;
  final String? template;

  const _ChatMessage({
    required this.role,
    required this.text,
    this.confirmed = false,
    this.template,
  });
}

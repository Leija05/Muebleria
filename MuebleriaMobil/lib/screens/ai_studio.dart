import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../ai.dart';
import '../api.dart';
import '../design_system.dart';
import '../widgets/ai_3d_viewer.dart';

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
  final _sku = TextEditingController();
  final _priceCash = TextEditingController();
  final _priceCredit = TextEditingController();

  final _question = TextEditingController();
  final List<Map<String, String>> _messages = [
    {'role': 'ai', 'text': '¡Hola! Pregúntame sobre ventas de hoy, cobros vencidos, stock bajo o entregas pendientes.'},
  ];
  bool _asking = false;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    _sku.dispose();
    _priceCash.dispose();
    _priceCredit.dispose();
    _question.dispose();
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
          'sku': 'IA-$sp-${100 + DateTime.now().millisecond % 900}-${i + 1}',
          'name': item.name,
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
    if (spec == null) return;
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
              Text(res.title,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 12),
              Text(res.description),
              if (res.features.isNotEmpty) ...[
                const SizedBox(height: 12),
                ...res.features.map((f) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text('• $f'),
                    )),
              ],
              const SizedBox(height: 16),
              AppCard(
                backgroundColor: const Color(0xFFE7F5EC),
                child: Text(res.whatsapp,
                    style: const TextStyle(fontSize: 13, height: 1.5)),
              ),
            ],
          ),
        ),
      );
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    }
  }

  Future<void> _ask([String? text]) async {
    final q = (text ?? _question.text).trim();
    if (q.isEmpty) return;
    setState(() {
      _messages.add({'role': 'user', 'text': q});
      _question.clear();
      _asking = true;
    });
    try {
      final answer = await AIService.assistant(q);
      if (mounted) {
        setState(() => _messages.add({'role': 'ai', 'text': answer}));
      }
    } catch (e) {
      if (mounted) {
        setState(() => _messages.add({'role': 'ai', 'text': cleanError(e)}));
      }
    } finally {
      if (mounted) setState(() => _asking = false);
    }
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
            SectionHeader(title: 'Muebles detectados (${_detectedItems.length})'),
            const SizedBox(height: 8),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (var i = 0; i < _detectedItems.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(
                          i == 0 ? 'Conjunto: ${_detectedItems[i].name}' : _detectedItems[i].name,
                          style: const TextStyle(fontSize: 12),
                        ),
                        selected: _selectedIdx == i,
                        onSelected: (_) {
                          _selectedIdx = i;
                          _applySpec(_detectedItems[i]);
                        },
                      ),
                    ),
                ],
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
                    label: '${_spec!.name} · ${(_spec!.confidence * 100).round()}% confianza',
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
                  TextField(
                    controller: _sku,
                    decoration: fieldDecoration('Clave SKU'),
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
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _generateContent,
                          icon: const Icon(Icons.description_outlined, size: 18),
                          label: const Text('WhatsApp'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: _saveProduct,
                          icon: const Icon(Icons.save_outlined, size: 18),
                          label: const Text('Guardar mueble'),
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
          Expanded(
            child: ListView(
              primary: false,
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
              children: [
                ..._messages.map((m) => Align(
                      alignment: m['role'] == 'user'
                          ? Alignment.centerRight
                          : Alignment.centerLeft,
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.symmetric(
                            horizontal: 14, vertical: 10),
                        constraints: BoxConstraints(
                            maxWidth: MediaQuery.of(context).size.width * .82),
                        decoration: BoxDecoration(
                          color: m['role'] == 'user'
                              ? Theme.of(context).colorScheme.primary
                              : Theme.of(context).colorScheme.surface,
                          borderRadius: BorderRadius.circular(16),
                          border: m['role'] == 'user'
                              ? null
                              : Border.all(
                                  color: Theme.of(context)
                                      .colorScheme
                                      .outlineVariant),
                        ),
                        child: Text(
                          m['text'] ?? '',
                          style: TextStyle(
                              fontSize: 13,
                              height: 1.45,
                              color: m['role'] == 'user'
                                  ? Colors.white
                                  : Theme.of(context).colorScheme.onSurface),
                        ),
                      ),
                    )),
                if (_asking)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Center(child: CircularProgressIndicator()),
                  ),
              ],
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                for (final q in [
                  '¿Cuánto se vendió hoy?',
                  '¿Qué tiene stock bajo?',
                  '¿Cuánto hay por cobrar?',
                  '¿Entregas pendientes?',
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ActionChip(
                      label: Text(q, style: const TextStyle(fontSize: 11)),
                      onPressed: () => _ask(q),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _question,
                    textInputAction: TextInputAction.send,
                    onSubmitted: (_) => _ask(),
                    decoration: fieldDecoration('Pregunta a la IA...'),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  onPressed: _asking ? null : () => _ask(),
                  icon: const Icon(Icons.send),
                ),
              ],
            ),
          ),
        ],
      );
}

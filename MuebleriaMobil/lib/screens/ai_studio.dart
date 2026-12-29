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
  String? _photoData;
  FurnitureSpec3D? _spec;
  bool _analyzing = false;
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

  Future<void> _pick(ImageSource source) async {
    try {
      final x = await ImagePicker().pickImage(
        source: source,
        imageQuality: 85,
        maxWidth: 1200,
      );
      if (x == null) return;
      final bytes = await x.readAsBytes();
      final data = await compressToDataUrl(bytes);
      if (!mounted) return;
      setState(() {
        _photoData = data;
        _spec = null;
      });
    } catch (e) {
      if (mounted) toast(context, 'No se pudo abrir la imagen: ${cleanError(e)}', error: true);
    }
  }

  Future<void> _analyze() async {
    if (_photoData == null) {
      toast(context, 'Primero toma o elige una foto del mueble', error: true);
      return;
    }
    setState(() => _analyzing = true);
    try {
      final spec = await AIService.analyzePhoto(_photoData!);
      if (!mounted) return;
      setState(() {
        _spec = spec;
        _sku.text = 'IA-${spec.shape3d.toUpperCase().substring(0, spec.shape3d.length > 6 ? 6 : spec.shape3d.length)}-${100 + DateTime.now().millisecond % 900}';
        _priceCash.text = '${((spec.widthCm * spec.depthCm * 0.45) / 100).round() * 100}';
        _priceCredit.text = '${(((num.tryParse(_priceCash.text) ?? 0) * 1.15) / 100).round() * 100}';
      });
      toast(context, 'Modelo 3D listo: ${spec.parts.length} piezas detectadas');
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
        'image_url': _photoData,
        'price_cash': num.tryParse(_priceCash.text) ?? 0,
        'price_credit': num.tryParse(_priceCredit.text) ?? 0,
        'cost': 0,
        'min_stock': 1,
      });
      if (mounted) toast(context, 'Mueble guardado en el catálogo');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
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
                        Text('Foto → Modelo 3D · Asistente',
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
                const Text('1. Toma o sube la foto',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (_photoData != null)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: Image.memory(
                      base64Decode(_photoData!.split(',').last),
                      height: 180,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => const SizedBox(
                          height: 120, child: Icon(Icons.broken_image_outlined)),
                    ),
                  )
                else
                  Container(
                    height: 130,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surfaceContainerHighest
                          .withValues(alpha: .5),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.add_a_photo_outlined, size: 34),
                        SizedBox(height: 6),
                        Text('Selecciona una foto del mueble',
                            style: TextStyle(fontSize: 13)),
                      ],
                    ),
                  ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _pick(ImageSource.camera),
                        icon: const Icon(Icons.photo_camera_outlined, size: 18),
                        label: const Text('Cámara'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _pick(ImageSource.gallery),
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
                      ? 'Construyendo modelo 3D...'
                      : 'Analizar y crear modelo 3D'),
                  style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(46)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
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
                          label: const Text('Texto / WhatsApp'),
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

import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ai.dart' show compressToDataUrl;
import '../api.dart';
import '../design_system.dart';
import '../geo.dart';
import '../models.dart';
import '../offline_queue.dart';
import '../widgets/action_success.dart';
import '../widgets/nova_dialog.dart';
import '../widgets/signature_pad.dart';

class DeliveriesPage extends StatefulWidget {
  const DeliveriesPage({super.key});

  /// Ordena entregas por ruta optimizada (paradas / vecino más cercano) o distancia directa al origen.
  static List<Delivery> sortDeliveries(
    List<Delivery> rows, {
    String mode = 'optimized',
    RoutePoint? origin,
  }) {
    final list = List<Delivery>.from(rows);
    if (mode == 'date') {
      list.sort((a, b) {
        final d = a.scheduledDate.compareTo(b.scheduledDate);
        return d != 0 ? d : a.id.compareTo(b.id);
      });
      return list;
    }

    RoutePoint? effectiveOrigin = origin;
    if (effectiveOrigin == null) {
      for (final d in list) {
        final bp = GeoService.parse(d.branchLat, d.branchLng);
        if (bp != null) {
          effectiveOrigin = bp;
          break;
        }
      }
    }

    double? directMeters(Delivery d) {
      if (effectiveOrigin == null) return null;
      final pt = GeoService.parse(d.lat, d.lng);
      if (pt == null) return null;
      return GeoService.distanceMeters(effectiveOrigin, pt);
    }

    if (mode == 'nearest') {
      list.sort((a, b) {
        final da = directMeters(a);
        final db = directMeters(b);
        if (da != null && db != null) {
          final cmp = da.compareTo(db);
          if (cmp != 0) return cmp;
        } else if (da != null) {
          return -1;
        } else if (db != null) {
          return 1;
        }
        final sa = a.stopOrder > 0 ? a.stopOrder : 9999;
        final sb = b.stopOrder > 0 ? b.stopOrder : 9999;
        return sa != sb ? sa.compareTo(sb) : a.id.compareTo(b.id);
      });
      return list;
    }

    // Modo 'optimized': primero entregas ya asignadas con stopOrder > 0 en orden,
    // luego secuencia vecino más cercano (greedy TSP) desde origen / última parada con GPS,
    // y al final entregadas/canceladas.
    final active = list.where((d) => d.status != 'entregada' && d.status != 'cancelada').toList();
    final done = list.where((d) => d.status == 'entregada' || d.status == 'cancelada').toList();

    final withStop = active.where((d) => d.stopOrder > 0).toList()
      ..sort((a, b) {
        final r = a.route.compareTo(b.route);
        if (r != 0) return r;
        final s = a.stopOrder.compareTo(b.stopOrder);
        return s != 0 ? s : a.id.compareTo(b.id);
      });

    final pool = active.where((d) => d.stopOrder <= 0).toList();
    final greedy = <Delivery>[];
    var cursor = effectiveOrigin;
    if (withStop.isNotEmpty) {
      for (final d in withStop.reversed) {
        final pt = GeoService.parse(d.lat, d.lng);
        if (pt != null) {
          cursor = pt;
          break;
        }
      }
    }
    while (pool.isNotEmpty) {
      if (cursor == null) {
        pool.sort((a, b) => a.id.compareTo(b.id));
        greedy.addAll(pool);
        break;
      }
      var bestIdx = 0;
      var bestDist = double.infinity;
      for (var i = 0; i < pool.length; i++) {
        final pt = GeoService.parse(pool[i].lat, pool[i].lng);
        if (pt == null) continue;
        final dist = GeoService.distanceMeters(cursor, pt);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      if (bestDist == double.infinity) {
        greedy.addAll(pool);
        break;
      }
      final chosen = pool.removeAt(bestIdx);
      greedy.add(chosen);
      cursor = GeoService.parse(chosen.lat, chosen.lng) ?? cursor;
    }

    return [...withStop, ...greedy, ...done];
  }

  @override
  State<DeliveriesPage> createState() => _DeliveriesPageState();
}

class _DeliveriesPageState extends State<DeliveriesPage> {
  String? _date;
  String _status = 'abiertas';
  String _sortMode = 'optimized';
  RoutePoint? _driverOrigin;
  bool _locatingSort = false;
  Future<List<Delivery>>? _future;
  Timer? _refreshTimer;
  Timer? _heartbeatTimer;
  StreamSubscription<RoutePoint>? _trackingSub;
  bool _trackingActive = false;
  bool _returningToBranch = false;
  int? _trackingDeliveryId;
  double? _branchDistanceM;
  DateTime? _lastLocationSent;

  @override
  void initState() {
    super.initState();
    unawaited(
      OfflineQueue.init()
          .then((_) => OfflineQueue.flushAll())
          .catchError((_) => 0),
    );
    unawaited(
      GeoService.currentPosition().then((pt) {
        if (mounted && pt != null) setState(() => _driverOrigin = pt);
      }).catchError((_) => null),
    );
    _reload();
    _refreshTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted && Session.isLoggedIn) _reload(silent: true);
    });
  }

  @override
  void dispose() {
    _heartbeatTimer?.cancel();
    _trackingSub?.cancel();
    _refreshTimer?.cancel();
    if (_trackingActive && Session.isLoggedIn) {
      unawaited(GeoService.stopDriverLocation(reason: 'Sesión finalizada'));
    }
    super.dispose();
  }

  Future<void> _pushDriverPoint(
    RoutePoint point, {
    int? deliveryId,
    bool returningToBranch = false,
  }) async {
    final res = await GeoService.sendDriverLocation(
      point,
      deliveryId: deliveryId,
      returningToBranch: returningToBranch,
    );
    if (!mounted || res == null) return;
    final arrived = res['arrived_at_branch'] == true || res['tracking'] == false;
    final dist = (res['distance_to_branch_m'] as num?)?.toDouble();
    setState(() {
      _branchDistanceM = dist;
    });
    if (arrived && _trackingActive) {
      await _stopLiveTracking(notifyServer: false);
      if (mounted) {
        toast(context, 'Llegaste a sucursal · Rastreo detenido automáticamente');
      }
    }
  }

  Future<bool> _beginLiveTracking({
    int? deliveryId,
    bool returningToBranch = false,
    RoutePoint? initialPoint,
  }) async {
    _heartbeatTimer?.cancel();
    await _trackingSub?.cancel();
    final hasPermission = await GeoService.ensurePermission();
    if (!hasPermission) {
      if (mounted) {
        setState(() {
          _trackingActive = false;
          _returningToBranch = false;
          _trackingDeliveryId = null;
        });
        toast(context, 'Activa el permiso de ubicación para transmitir GPS en vivo', error: true);
      }
      return false;
    }
    if (!mounted) return false;
    setState(() {
      _trackingActive = true;
      _returningToBranch = returningToBranch;
      _trackingDeliveryId = deliveryId;
      _lastLocationSent = null;
    });

    final seed = initialPoint ?? await GeoService.currentPosition();
    if (!mounted || !_trackingActive) return false;
    if (seed != null) {
      _lastLocationSent = DateTime.now();
      await _pushDriverPoint(
        seed,
        deliveryId: deliveryId,
        returningToBranch: returningToBranch,
      );
    }

    if (!mounted || !_trackingActive) return false;
    _trackingSub = GeoService.positionStream().listen(
      (point) {
        final now = DateTime.now();
        if (_lastLocationSent != null &&
            now.difference(_lastLocationSent!).inSeconds < 5) {
          return;
        }
        _lastLocationSent = now;
        _pushDriverPoint(
          point,
          deliveryId: _trackingDeliveryId,
          returningToBranch: _returningToBranch,
        );
      },
      onError: (_) {
        if (mounted) {
          setState(() => _trackingActive = false);
          toast(context, 'Se perdió la señal GPS en vivo', error: true);
        }
      },
      onDone: () {
        if (mounted && _trackingActive) {
          setState(() => _trackingActive = false);
        }
      },
    );
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 15), (_) async {
      if (!mounted || !_trackingActive || !Session.isLoggedIn) return;
      final now = DateTime.now();
      if (_lastLocationSent != null &&
          now.difference(_lastLocationSent!).inSeconds < 14) {
        return;
      }
      final pt = await GeoService.currentPosition();
      if (!mounted || !_trackingActive || pt == null) return;
      _lastLocationSent = DateTime.now();
      await _pushDriverPoint(
        pt,
        deliveryId: _trackingDeliveryId,
        returningToBranch: _returningToBranch,
      );
    });
    return true;
  }

  Future<void> _stopLiveTracking({bool notifyServer = true}) async {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
    await _trackingSub?.cancel();
    _trackingSub = null;
    if (notifyServer) {
      await GeoService.stopDriverLocation(reason: 'Llegó a sucursal');
    }
    if (mounted) {
      setState(() {
        _trackingActive = false;
        _returningToBranch = false;
        _trackingDeliveryId = null;
      });
    }
  }

  Future<void> _arriveAtBranch() async {
    await _stopLiveTracking(notifyServer: true);
    if (mounted) toast(context, 'Rastreo detenido en sucursal');
  }

  List<Delivery>? _lastRows;

  Future<void> _reload({bool silent = false}) async {
    final request = Api.getList('/deliveries', _date == null ? null : {'date': _date!})
        .then((rows) {
          final parsed = rows.map(Delivery.fromJson).toList();
          _lastRows = parsed;
          return parsed;
        })
        .catchError((Object err, StackTrace st) {
          if (silent && _lastRows != null) return _lastRows!;
          return Future<List<Delivery>>.error(err, st);
        });
    if (!silent || _future == null) {
      setState(() {
        _future = request;
      });
    } else {
      try {
        final refreshed = await request;
        if (mounted) setState(() => _future = Future.value(refreshed));
      } catch (_) {}
      return;
    }
    try {
      await request;
    } catch (_) {
      // FutureBuilder muestra el error y permite reintentar.
    }
  }

  List<Delivery> _filter(List<Delivery> rows) {
    final filtered = switch (_status) {
      'abiertas' => rows
          .where((d) =>
              d.status == 'programada' ||
              d.status == 'en_ruta' ||
              d.status == 'fallida')
          .toList(),
      'fallidas' => rows.where((d) => d.status == 'fallida').toList(),
      'entregadas' => rows.where((d) => d.status == 'entregada').toList(),
      _ => rows,
    };
    return DeliveriesPage.sortDeliveries(
      filtered,
      mode: _sortMode,
      origin: _driverOrigin,
    );
  }

  int? _distanceMetersTo(Delivery d) {
    final dest = GeoService.parse(d.lat, d.lng);
    if (dest == null) return null;
    final ref = _driverOrigin ?? GeoService.parse(d.branchLat, d.branchLng);
    if (ref == null) return null;
    return GeoService.distanceMeters(ref, dest).round();
  }

  Future<void> _refreshGpsAndOptimize() async {
    if (_locatingSort) return;
    setState(() => _locatingSort = true);
    try {
      final pos = await GeoService.currentPosition();
      if (mounted && pos != null) {
        setState(() {
          _driverOrigin = pos;
          _sortMode = 'optimized';
        });
      }
      if (Session.can(['bodega', 'vendedor'])) {
        await Api.post('/deliveries/optimize', {
          if (_date != null) 'date': _date,
          if (pos != null) 'origin': {'lat': pos.lat, 'lng': pos.lng},
        });
        if (mounted) await _reload();
      }
      if (mounted) {
        toast(
          context,
          pos != null
              ? 'Entregas ordenadas desde tu ubicación actual'
              : 'Entregas ordenadas por ruta optimizada',
        );
      }
    } catch (_) {
      if (mounted) toast(context, 'Orden local por cercanía actualizado');
    } finally {
      if (mounted) setState(() => _locatingSort = false);
    }
  }

  Future<void> _pickDate() async {
    final initial = _date == null
        ? DateTime.now()
        : DateTime.tryParse(_date!) ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2035),
      helpText: 'Selecciona la fecha de entrega',
    );
    if (picked != null && mounted) {
      setState(() {
        _date =
            '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
      });
      _reload();
    }
  }

  Future<bool> _changeStatus(Delivery d, String status,
      {_DeliveryEvidence? evidence, String? notes, RoutePoint? gps}) async {
    final body = <String, dynamic>{'status': status};
    if (gps != null) {
      body['gps_coords'] = {'lat': gps.lat, 'lng': gps.lng};
      if (gps.accuracy != null) body['gps_accuracy'] = gps.accuracy;
    }
    if (status == 'entregada' && evidence != null) {
      body.addAll({
        'received_by': evidence.receivedBy,
        'signature': evidence.signature,
        'delivery_photos': evidence.photos,
        'receiver_id_photo': evidence.idPhoto,
        'payment_proof_photo': evidence.paymentProof,
        'receiver_relationship': evidence.relationship,
        'receiver_phone': evidence.receiverPhone,
        'condition_ok': evidence.conditionOk,
      });
      if (evidence.paid) {
        body['paid'] = true;
        body['paid_method'] = evidence.paidMethod;
        if (evidence.paidAmount != null) body['paid_amount'] = evidence.paidAmount;
      }
      if (evidence.notes != null && evidence.notes!.trim().isNotEmpty) {
        body['notes'] = evidence.notes!.trim();
      }
    }
    if (status == 'fallida') body['notes'] = notes;
    try {
      final res = await Api.postQueuedIfOffline(
        '/deliveries/${d.id}/status',
        body,
        label: 'Entrega #${d.id} -> $status',
      );
      if (mounted) {
        _reload();
        if (res['queued'] == true) {
          toast(context, 'Sin señal: entrega #${d.id} guardada para sincronizar al volver la red');
        } else if (status == 'entregada') {
          await showActionSuccess(
            context,
            title: '¡Entrega completada!',
            detail: 'Pedido #${d.id} recibido por ${evidence?.receivedBy ?? 'el cliente'}',
            amount: evidence?.paid == true && evidence?.paidAmount != null
                ? money(evidence!.paidAmount)
                : null,
            icon: Icons.local_shipping_rounded,
          );
        } else {
          toast(context, 'Entrega #${d.id} actualizada');
        }
      }
      return true;
    } catch (e) {
      if (mounted) toast(context, e, error: true);
      return false;
    }
  }

  Future<bool> _openChecklistSheet(Delivery d) async {
    late Map<String, dynamic> data;
    try {
      data = await Api.getMap('/deliveries/${d.id}/checklist');
    } catch (e) {
      if (mounted) toast(context, e, error: true);
      return false;
    }
    if (!mounted) return false;
    final items = (data['items'] as List? ?? [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    if (items.isEmpty) return true;

    final counts = <String, int>{
      for (final item in items)
        '${item['key']}': ((item['qty_checked'] as num?)?.toInt() ?? 0),
    };
    final preLoadPhotos = (data['pre_load_photos'] as List? ?? []).map((e) => '$e').toList();
    var saving = false;

    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetCtx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final allOk = items.every(
            (it) => (counts['${it['key']}'] ?? 0) >= ((it['qty_expected'] as num?)?.toInt() ?? 1),
          );
          Future<void> addPreLoadPhoto() async {
            final picker = ImagePicker();
            final picked = await picker.pickImage(source: ImageSource.camera, imageQuality: 75);
            if (picked == null) return;
            final bytes = await picked.readAsBytes();
            final url = await compressToDataUrl(bytes);
            if (!ctx.mounted) return;
            setSheetState(() => preLoadPhotos.add(url));
          }

          Future<void> submit({bool markAll = false}) async {
            if (markAll) {
              for (final it in items) {
                counts['${it['key']}'] = (it['qty_expected'] as num?)?.toInt() ?? 1;
              }
            }
            setSheetState(() => saving = true);
            try {
              await Api.postQueuedIfOffline(
                '/deliveries/${d.id}/checklist',
                {
                  'confirmed': true,
                  if (preLoadPhotos.isNotEmpty) 'pre_load_photos': preLoadPhotos,
                  'items': items
                      .map((it) => {
                            'key': it['key'],
                            'qty_checked': counts['${it['key']}'] ?? 0,
                          })
                      .toList(),
                },
                label: 'Checklist entrega #${d.id}',
              );
              if (sheetCtx.mounted) Navigator.pop(sheetCtx, true);
            } catch (e) {
              if (ctx.mounted) toast(ctx, e, error: true);
              if (ctx.mounted) setSheetState(() => saving = false);
            }
          }

          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Checklist de carga · Entrega #${d.id}',
                    style: Theme.of(ctx).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Confirma las piezas antes de iniciar la ruta y activar el rastreo GPS.',
                    style: Theme.of(ctx).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 14),
                  ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(ctx).height * .45),
                    child: ListView.separated(
                      shrinkWrap: true,
                      itemCount: items.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, idx) {
                        final item = items[idx];
                        final key = '${item['key']}';
                        final expected = (item['qty_expected'] as num?)?.toInt() ?? 1;
                        final current = counts[key] ?? 0;
                        final done = current >= expected;
                        return AppCard(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          child: Row(
                            children: [
                              Checkbox(
                                value: done,
                                onChanged: saving
                                    ? null
                                    : (checked) => setSheetState(
                                          () => counts[key] = checked == true ? expected : 0,
                                        ),
                              ),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${item['part_name'] ?? item['product'] ?? 'Mueble'}',
                                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                                    ),
                                    Text(
                                      '${item['product'] ?? ''} · Requeridas: $expected pza(s)',
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        color: Theme.of(ctx).colorScheme.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                '$current/$expected',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: done ? AppColors.success : AppColors.warning,
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        onPressed: saving || preLoadPhotos.length >= 4 ? null : addPreLoadPhoto,
                        icon: const Icon(Icons.photo_camera_outlined, size: 17),
                        label: Text('Foto carga (${preLoadPhotos.length})'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: saving ? null : () => submit(markAll: true),
                          icon: const Icon(Icons.done_all_rounded, size: 18),
                          label: const Text('Todo completo'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: saving || !allOk ? null : () => submit(),
                          icon: const Icon(Icons.check_circle_outline_rounded, size: 18),
                          label: Text(saving ? 'Guardando...' : 'Confirmar carga'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
    if (confirmed == true && mounted) _reload();
    return confirmed == true;
  }

  Future<void> _startRoute(Delivery d) async {
    try {
      final chk = await Api.getMap('/deliveries/${d.id}/checklist');
      if (chk['can_start_route'] != true) {
        if (!mounted) return;
        final confirmed = await _openChecklistSheet(d);
        if (!confirmed || !mounted) return;
      }
    } catch (e) {
      if (mounted) toast(context, e, error: true);
      return;
    }
    final gps = await GeoService.currentPosition();
    if (!await _changeStatus(d, 'en_ruta', gps: gps)) return;
    final started = await _beginLiveTracking(deliveryId: d.id, returningToBranch: false, initialPoint: gps);
    if (!started && mounted) {
      toast(context, 'Ruta iniciada. Activa el permiso GPS para transmitir tu ubicación en el mapa.');
    }
    await _openDirections(d);
  }

  Future<void> _goToBranch(Delivery d) async {
    await _beginLiveTracking(returningToBranch: true);
    final branch = GeoService.parse(d.branchLat, d.branchLng);
    final address = d.branchAddress ?? '';
    final ok = await GeoService.openDirections(null, branch, address);
    if (!ok && mounted) toast(context, 'No se pudo abrir Google Maps', error: true);
  }

  Future<void> _afterDelivered(Delivery d) async {
    late final List<Delivery> remaining;
    try {
      final rows = await Api.getList('/deliveries');
      final donePoint = GeoService.parse(d.lat, d.lng) ?? _driverOrigin;
      remaining = DeliveriesPage.sortDeliveries(
        rows
            .map(Delivery.fromJson)
            .where((x) => x.status == 'programada' || x.status == 'en_ruta')
            .toList(),
        mode: 'nearest',
        origin: donePoint,
      );
    } catch (e) {
      if (mounted) toast(context, 'No se pudo consultar las siguientes entregas: $e', error: true);
      return;
    }
    if (!mounted) return;
    if (remaining.isEmpty) {
      await _goToBranch(d);
      return;
    }
    final choice = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: const Text('Entrega completada'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('¿Deseas marcar la siguiente ubicación de entrega?',
                style: const TextStyle(fontSize: 14)),
            const SizedBox(height: 12),
            ...remaining.take(5).map(
                  (x) => ListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    leading: const Icon(Icons.place_outlined, size: 18),
                    title: Text('Entrega #${x.id} · ${x.customer}',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                    subtitle: Text(x.address,
                        maxLines: 1, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12)),
                    onTap: () => Navigator.pop(ctx, 'next:${x.id}'),
                  ),
                ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, 'close'),
              child: const Text('Cerrar')),
          OutlinedButton.icon(
            onPressed: () => Navigator.pop(ctx, 'branch'),
            icon: const Icon(Icons.storefront_outlined, size: 17),
            label: const Text('Regresar a sucursal'),
          ),
        ],
      ),
    );
    if (!mounted || choice == null || choice == 'close') return;
    if (choice == 'branch') {
      await _goToBranch(d);
      return;
    }
    final nextId = int.tryParse(choice.replaceFirst('next:', ''));
    final next = remaining.where((x) => x.id == nextId).firstOrNull;
    if (next != null) await _startRoute(next);
  }

  Future<void> _openDirections(Delivery d) async {
    final dest = GeoService.parse(d.lat, d.lng);
    final ok = await GeoService.openDirections(null, dest, d.address);
    if (!ok && mounted) toast(context, 'No se pudo abrir Maps', error: true);
  }

  Future<void> _callPhone(String phone) async {
    final clean = phone.replaceAll(RegExp(r'[^0-9+]'), '');
    final uri = Uri.parse('tel:$clean');
    if (!await launchUrl(uri) && mounted) {
      toast(context, 'No se pudo iniciar la llamada', error: true);
    }
  }

  Future<void> _deliver(Delivery d) async {
    final received = TextEditingController();
    final receiverPhone = TextEditingController();
    final mustCollect = d.collectOnDelivery && d.saleBalance > 0;
    final amount = TextEditingController(
      text: mustCollect && d.amountToCollect > 0 ? d.amountToCollect.toStringAsFixed(2) : '',
    );
    final notesCtrl = TextEditingController();
    final signatureKey = GlobalKey<SignaturePadState>();
    final picker = ImagePicker();
    String? relationship = 'Propietario';
    List<String> photos = [];
    String? idPhoto;
    String? paymentProof;
    bool conditionOk = true;
    bool paid = mustCollect;
    String paidMethod = 'efectivo';
    final alreadyLiquidated =
        d.saleStatus == 'cancelada' || (d.saleBalance <= 0 && d.saleStatus == 'liquidada');

    Future<String?> capturePhoto() async {
      final picked = await picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 78,
        maxWidth: 1200,
      );
      if (picked == null) return null;
      final bytes = await picked.readAsBytes();
      return compressToDataUrl(bytes, maxSide: 720);
    }

    try {
      final evidence = await showNovaDialog<_DeliveryEvidence>(
        context: context,
        title: 'Evidencia de entrega #${d.id}',
        subtitle: '${d.customer.isEmpty ? 'Cliente' : d.customer} · ${d.address.isEmpty ? 'Domicilio' : d.address}',
        icon: Icons.fact_check_rounded,
        tone: NovaDialogTone.success,
        children: [
          StatefulBuilder(
            builder: (ctx, setDialogState) => Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                NovaDialogSection(
                  title: '1. Quién recibe',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      NovaDialogField(
                        controller: received,
                        label: 'Nombre completo de quien recibe',
                        icon: Icons.person_outline_rounded,
                        autofocus: true,
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        children: ['Propietario', 'Familiar', 'Empleado', 'Otro'].map((r) {
                          return ChoiceChip(
                            label: Text(r),
                            selected: relationship == r,
                            onSelected: (_) => setDialogState(() => relationship = r),
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 10),
                      NovaDialogField(
                        controller: receiverPhone,
                        label: 'Teléfono del receptor (opcional)',
                        icon: Icons.call_outlined,
                        keyboardType: TextInputType.phone,
                      ),
                    ],
                  ),
                ),
                NovaDialogSection(
                  title: '2. Fotografías de evidencia (mínimo 1)',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          ActionChip(
                            avatar: const Icon(Icons.add_a_photo_outlined, size: 18),
                            label: Text(photos.isEmpty ? 'Tomar foto del pedido' : 'Agregar foto (${photos.length}/3)'),
                            onPressed: photos.length >= 3
                                ? null
                                : () async {
                                    final url = await capturePhoto();
                                    if (url == null || !ctx.mounted) return;
                                    setDialogState(() => photos.add(url));
                                  },
                          ),
                          ActionChip(
                            avatar: const Icon(Icons.badge_outlined, size: 18),
                            label: Text(idPhoto == null ? 'Foto de identificación' : 'Identificación lista'),
                            onPressed: () async {
                              final url = await capturePhoto();
                              if (url == null || !ctx.mounted) return;
                              setDialogState(() => idPhoto = url);
                            },
                          ),
                        ],
                      ),
                      if (photos.isNotEmpty || idPhoto != null) ...[
                        const SizedBox(height: 10),
                        SizedBox(
                          height: 76,
                          child: ListView(
                            scrollDirection: Axis.horizontal,
                            children: [
                              ...photos.asMap().entries.map((entry) => Stack(
                                    children: [
                                      _EvidenceThumb(url: entry.value),
                                      Positioned(
                                        top: 2,
                                        right: 2,
                                        child: IconButton.filled(
                                          visualDensity: VisualDensity.compact,
                                          padding: EdgeInsets.zero,
                                          constraints: const BoxConstraints.tightFor(width: 22, height: 22),
                                          icon: const Icon(Icons.close, size: 14),
                                          onPressed: () => setDialogState(() => photos.removeAt(entry.key)),
                                        ),
                                      ),
                                    ],
                                  )),
                              if (idPhoto != null)
                                Stack(
                                  children: [
                                    _EvidenceThumb(url: idPhoto!, tag: 'INE'),
                                    Positioned(
                                      top: 2,
                                      right: 2,
                                      child: IconButton.filled(
                                        visualDensity: VisualDensity.compact,
                                        padding: EdgeInsets.zero,
                                        constraints: const BoxConstraints.tightFor(width: 22, height: 22),
                                        icon: const Icon(Icons.close, size: 14),
                                        onPressed: () => setDialogState(() => idPhoto = null),
                                      ),
                                    ),
                                  ],
                                ),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                NovaDialogSection(
                  title: '3. Firma y estado del pedido',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SignaturePad(key: signatureKey),
                      const SizedBox(height: 6),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        value: conditionOk,
                        title: const Text('Muebles y piezas entregados en buen estado',
                            style: TextStyle(fontSize: 12.5)),
                        onChanged: (v) => setDialogState(() => conditionOk = v ?? true),
                      ),
                      NovaDialogField(
                        controller: notesCtrl,
                        label: 'Notas de entrega (opcional)',
                        icon: Icons.notes_rounded,
                        maxLines: 2,
                      ),
                    ],
                  ),
                ),
                NovaDialogSection(
                  title: '4. Pago en domicilio',
                  child: alreadyLiquidated
                      ? StatusChip(
                          label: d.saleStatus == 'cancelada'
                              ? 'Venta cancelada · No cobrar al entregar'
                              : 'Venta liquidada en sucursal · No cobrar al entregar',
                          color: d.saleStatus == 'cancelada' ? AppColors.error : AppColors.success,
                          icon: Icons.check_circle_outline,
                        )
                      : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (d.saleBalance > 0)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: StatusChip(
                            label: d.collectOnDelivery && d.amountToCollect > 0
                                ? 'Cobrar al entregar: ${money(d.amountToCollect)}'
                                : 'Saldo venta pendiente: ${money(d.saleBalance)}',
                            color: d.collectOnDelivery ? AppColors.warning : AppColors.info,
                            icon: Icons.payments_outlined,
                          ),
                        ),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        value: paid,
                        title: const Text('Se recibió pago en domicilio',
                            style: TextStyle(fontSize: 12.5)),
                        onChanged: (v) => setDialogState(() => paid = v),
                      ),
                      if (paid) ...[
                        NovaDialogField(
                          controller: amount,
                          label: 'Monto reportado',
                          icon: Icons.attach_money_rounded,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        ),
                        const SizedBox(height: 10),
                        DropdownButtonFormField<String>(
                          initialValue: paidMethod,
                          decoration: fieldDecoration('Forma de pago'),
                          items: const [
                            DropdownMenuItem(value: 'efectivo', child: Text('Efectivo')),
                            DropdownMenuItem(value: 'tarjeta', child: Text('Tarjeta')),
                            DropdownMenuItem(value: 'transferencia', child: Text('Transferencia')),
                          ],
                          onChanged: (v) => setDialogState(() => paidMethod = v ?? 'efectivo'),
                        ),
                        const SizedBox(height: 10),
                        ActionChip(
                          avatar: const Icon(Icons.receipt_long_outlined, size: 18),
                          label: Text(paymentProof == null
                              ? 'Foto del comprobante de pago'
                              : 'Comprobante adjuntado'),
                          onPressed: () async {
                            final url = await capturePhoto();
                            if (url == null || !ctx.mounted) return;
                            setDialogState(() => paymentProof = url);
                          },
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
        actionsBuilder: (ctx) => [
          NovaDialogAction(label: 'Cancelar', onPressed: () => Navigator.pop(ctx)),
          NovaDialogAction(
            label: 'Confirmar entrega',
            icon: Icons.check_rounded,
            filled: true,
            onPressed: () async {
              if (received.text.trim().isEmpty) {
                toast(ctx, 'Indica quién recibió la entrega', error: true);
                return;
              }
              if (photos.isEmpty) {
                toast(ctx, 'Toma al menos una foto del pedido entregado', error: true);
                return;
              }
              final signature = await signatureKey.currentState?.exportDataUrl();
              if (!ctx.mounted) return;
              if (signature == null) {
                toast(ctx, 'El cliente debe firmar para confirmar la entrega', error: true);
                return;
              }
              final parsed = paid ? double.tryParse(amount.text.trim()) : null;
              if (paid && (parsed == null || parsed <= 0)) {
                toast(ctx, 'Ingresa un monto válido', error: true);
                return;
              }
              Navigator.pop(
                ctx,
                _DeliveryEvidence(
                  receivedBy: received.text.trim(),
                  receiverPhone: receiverPhone.text.trim().isEmpty ? null : receiverPhone.text.trim(),
                  relationship: relationship,
                  signature: signature,
                  photos: photos,
                  idPhoto: idPhoto,
                  paymentProof: paymentProof,
                  conditionOk: conditionOk,
                  notes: notesCtrl.text,
                  paid: paid,
                  paidAmount: parsed,
                  paidMethod: paidMethod,
                ),
              );
            },
          ),
        ],
      );
      if (evidence == null || !mounted) return;
      final gps = await GeoService.currentPosition();
      final okStatus = await _changeStatus(
        d,
        'entregada',
        evidence: evidence,
        gps: gps,
      );
      if (okStatus) await _afterDelivered(d);
    } catch (e) {
      if (mounted) toast(context, e, error: true);
    } finally {
      received.dispose();
      receiverPhone.dispose();
      amount.dispose();
      notesCtrl.dispose();
    }
  }

  Future<void> _fail(Delivery d) async {
    final reason = await textPrompt(context,
        title: 'Entrega fallida', label: 'Motivo', hint: 'Ej. Cliente ausente');
    if (reason == null) return;
    await _changeStatus(d, 'fallida', notes: reason);
  }

  Future<void> _viewEvidence(Delivery d) async {
    try {
      final data = await Api.getMap('/deliveries/${d.id}/evidence');
      if (!mounted) return;
      final photos = (data['delivery_photos'] as List? ?? [])
          .whereType<String>()
          .toList();
      final single = data['delivery_photo'] as String?;
      if (photos.isEmpty && single != null && single.isNotEmpty) photos.add(single);
      final signature = data['signature'] as String?;
      final idPhoto = data['receiver_id_photo'] as String?;
      final paymentProof = data['payment_proof_photo'] as String?;
      final gps = data['gps_coords'];
      final lat = gps is Map ? gps['lat'] : null;
      final lng = gps is Map ? gps['lng'] : null;
      final items = (data['items'] as List? ?? []).cast<Map<String, dynamic>>();
      final checklist = (data['checklist_items'] as List? ?? []).cast<Map<String, dynamic>>();

      await showNovaDialog<void>(
        context: context,
        title: 'Evidencia de entrega #${d.id}',
        subtitle: '${data['customer'] ?? d.customer ?? 'Cliente'} · Folio de venta #${data['sale_id'] ?? d.saleId}',
        icon: Icons.verified_outlined,
        tone: NovaDialogTone.info,
        children: [
          NovaDialogSection(
            title: 'Receptor y fecha',
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surfaceContainerLow,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                children: [
                  NovaDialogKeyValue(label: 'Recibió', value: '${data['received_by'] ?? '—'}'),
                  if ('${data['receiver_relationship'] ?? ''}'.isNotEmpty)
                    NovaDialogKeyValue(label: 'Parentesco', value: '${data['receiver_relationship']}'),
                  if ('${data['receiver_phone'] ?? ''}'.isNotEmpty)
                    NovaDialogKeyValue(label: 'Teléfono', value: '${data['receiver_phone']}'),
                  NovaDialogKeyValue(label: 'Repartidor', value: '${data['delivered_by_name'] ?? '—'}'),
                  NovaDialogKeyValue(label: 'Fecha', value: '${data['delivered_at'] ?? '—'}'),
                  NovaDialogKeyValue(
                    label: 'Condición',
                    value: data['condition_ok'] == false ? 'Reportó novedad' : 'Buen estado',
                  ),
                ],
              ),
            ),
          ),
          if (items.isNotEmpty)
            NovaDialogSection(
              title: 'Artículos entregados',
              child: Column(
                children: items
                    .map((i) => NovaDialogKeyValue(
                          label: '${i['qty']} pieza(s)',
                          value: '${i['name'] ?? 'Artículo'}',
                        ))
                    .toList(),
              ),
            ),
          NovaDialogSection(
            title: 'Fotografías del pedido (${photos.length})',
            child: photos.isEmpty
                ? const Text('Sin fotografías adjuntas.')
                : SizedBox(
                    height: 116,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: photos.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (_, idx) => GestureDetector(
                        onTap: () => _showPhoto(context, photos[idx], 'Foto ${idx + 1}'),
                        child: _EvidenceThumb(url: photos[idx], width: 116, height: 116),
                      ),
                    ),
                  ),
          ),
          if (idPhoto != null && idPhoto.isNotEmpty)
            NovaDialogSection(
              title: 'Identificación del receptor',
              child: GestureDetector(
                onTap: () => _showPhoto(context, idPhoto, 'Identificación'),
                child: _EvidenceThumb(url: idPhoto, width: 140, height: 92, tag: 'INE'),
              ),
            ),
          NovaDialogSection(
            title: 'Firma del receptor',
            child: _EvidenceThumb(url: signature, width: double.infinity, height: 128, fit: BoxFit.contain),
          ),
          NovaDialogSection(
            title: 'Ubicación GPS',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (lat != null && lng != null) ...[
                  NovaDialogKeyValue(label: 'Coordenadas', value: '$lat, $lng'),
                  if ('${data['gps_address'] ?? ''}'.isNotEmpty)
                    NovaDialogKeyValue(label: 'Referencia', value: '${data['gps_address']}'),
                  if (data['gps_accuracy'] != null)
                    NovaDialogKeyValue(label: 'Precisión', value: '± ${data['gps_accuracy']} m'),
                  const SizedBox(height: 6),
                  TextButton.icon(
                    onPressed: () => GeoService.openDirections(
                      null,
                      RoutePoint((lat as num).toDouble(), (lng as num).toDouble()),
                      '${data['gps_address'] ?? ''}',
                    ),
                    icon: const Icon(Icons.map_outlined, size: 17),
                    label: const Text('Abrir en Maps'),
                  ),
                ] else
                  const Text('Sin coordenadas registradas.'),
              ],
            ),
          ),
          if (checklist.isNotEmpty)
            NovaDialogSection(
              title: 'Checklist de piezas',
              child: Column(
                children: checklist
                    .map((c) => NovaDialogKeyValue(
                          label: '${c['part_name'] ?? c['product'] ?? 'Pieza'}',
                          value: '${c['qty_checked'] ?? 0} / ${c['qty_expected'] ?? 0}',
                        ))
                    .toList(),
              ),
            ),
          if (data['paid_reported'] == true || paymentProof != null)
            NovaDialogSection(
              title: 'Pago reportado en domicilio',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  NovaDialogKeyValue(
                    label: 'Monto',
                    value: money(data['reported_amount'] ?? 0),
                  ),
                  NovaDialogKeyValue(
                    label: 'Método',
                    value: '${data['reported_method'] ?? '—'}',
                  ),
                  if (paymentProof != null && paymentProof.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    GestureDetector(
                      onTap: () => _showPhoto(context, paymentProof, 'Comprobante de pago'),
                      child: _EvidenceThumb(url: paymentProof, width: 140, height: 92, tag: 'PAGO'),
                    ),
                  ],
                ],
              ),
            ),
          if ('${data['notes'] ?? ''}'.trim().isNotEmpty)
            NovaDialogSection(
              title: 'Notas',
              child: Text('${data['notes']}'),
            ),
        ],
        actionsBuilder: (ctx) => [
          NovaDialogAction(label: 'Cerrar', filled: true, onPressed: () => Navigator.pop(ctx)),
        ],
      );
    } catch (error) {
      if (mounted) toast(context, error, error: true);
    }
  }

  void _showPhoto(BuildContext context, String url, String title) {
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Align(
              alignment: Alignment.topRight,
              child: IconButton(
                color: Colors.white,
                icon: const Icon(Icons.close_rounded),
                onPressed: () => Navigator.pop(ctx),
              ),
            ),
            InteractiveViewer(
              child: _EvidenceThumb(url: url, width: 360, height: 420, fit: BoxFit.contain),
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Text(title, style: const TextStyle(color: Colors.white, fontSize: 13)),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final canManage = Session.can(['repartidor', 'bodega']);

    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<List<Delivery>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done || !snap.hasData) {
            if (snap.hasError) {
              return SingleChildScrollView(
                child: ErrorState(error: snap.error!, onRetry: _reload),
              );
            }
            return const LoadingView(message: 'Cargando entregas...');
          }
          final rows = _filter(snap.data!);
          final pending = snap.data!
              .where((d) => d.status == 'programada' || d.status == 'en_ruta')
              .length;

          return ListView(
            primary: false,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              ValueListenableBuilder<int>(
                valueListenable: OfflineQueue.countNotifier,
                builder: (_, pendingCount, __) {
                  if (pendingCount == 0) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      backgroundColor: AppColors.warning.withValues(alpha: .12),
                      child: Row(
                        children: [
                          const Icon(Icons.cloud_off_outlined, color: AppColors.warning),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              '$pendingCount entrega(s) pendientes de sincronizar',
                              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                            ),
                          ),
                          FilledButton.tonal(
                            onPressed: () async {
                              final sent = await OfflineQueue.flushAll();
                              if (context.mounted) {
                                toast(context, sent > 0 ? '$sent sincronizada(s)' : 'Sin conexión todavía', error: sent == 0);
                                _reload();
                              }
                            },
                            child: const Text('Sincronizar'),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _pickDate,
                      icon: const Icon(Icons.calendar_today_outlined, size: 18),
                      label: Text(_date == null ? 'Todas las fechas' : formatDay(_date!)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton.icon(
                    onPressed: () async {
                      try {
                        final sum = await Api.getMap('/deliveries/route-close-summary');
                        if (!context.mounted) return;
                        await showDialog<void>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Cierre de ruta hoy'),
                            content: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                DetailRow(label: 'Asignadas', value: '${sum['total_assigned'] ?? 0}'),
                                DetailRow(label: 'Entregadas', value: '${sum['completed_count'] ?? 0}'),
                                DetailRow(label: 'Efectivo reportado', value: money(sum['reported_total'] ?? 0)),
                              ],
                            ),
                            actions: [
                              FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cerrar')),
                            ],
                          ),
                        );
                      } catch (e) {
                        if (context.mounted) toast(context, e, error: true);
                      }
                    },
                    icon: const Icon(Icons.summarize_outlined, size: 18),
                    label: const Text('Cierre'),
                  ),
                  if (_date != null) ...[
                    const SizedBox(width: 8),
                    IconButton.filledTonal(
                      tooltip: 'Quitar fecha',
                      onPressed: () {
                        setState(() => _date = null);
                        _reload();
                      },
                      icon: const Icon(Icons.clear),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 14),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final f in [
                      ['abiertas', 'Pendientes'],
                      ['todas', 'Todas'],
                      ['entregadas', 'Entregadas'],
                      ['fallidas', 'Fallidas'],
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(f[1]),
                          selected: _status == f[0],
                          onSelected: (_) => setState(() => _status = f[0]),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final s in [
                      ['optimized', 'Ruta optimizada'],
                      ['nearest', 'Más cercana'],
                      ['date', 'Por fecha'],
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: FilterChip(
                          label: Text(s[1], style: const TextStyle(fontSize: 12)),
                          selected: _sortMode == s[0],
                          onSelected: (_) => setState(() => _sortMode = s[0]),
                        ),
                      ),
                    ActionChip(
                      avatar: _locatingSort
                          ? const SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.route_outlined, size: 16),
                      label: const Text('Optimizar GPS', style: TextStyle(fontSize: 12)),
                      onPressed: _locatingSort ? null : _refreshGpsAndOptimize,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              if (_trackingActive) ...[
                AppCard(
                  child: Row(
                    children: [
                      const Icon(Icons.my_location_rounded, color: AppColors.brand, size: 22),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _returningToBranch
                                  ? 'Regresando a sucursal · Rastreo activo'
                                  : 'En ruta · Entrega #${_trackingDeliveryId ?? ''}',
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
                            ),
                            Text(
                              _branchDistanceM != null
                                  ? 'Distancia a sucursal: ${GeoService.formatDistance(_branchDistanceM!.round())} (se detiene al llegar)'
                                  : 'Compartiendo ubicación en vivo con sucursal',
                              style: TextStyle(fontSize: 11.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.tonalIcon(
                        onPressed: _arriveAtBranch,
                        icon: const Icon(Icons.storefront_rounded, size: 17),
                        label: const Text('Llegué'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ] else ...[
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final firstRoute = _filter(rows).where((d) => d.status == 'en_ruta').firstOrNull;
                            final started = await _beginLiveTracking(deliveryId: firstRoute?.id, returningToBranch: false);
                            if (context.mounted) {
                              if (started) {
                                toast(context, 'Rastreo GPS en vivo activado');
                              } else {
                                toast(context, 'Activa el permiso de ubicación para compartir GPS', error: true);
                              }
                            }
                          },
                          icon: const Icon(Icons.gps_fixed_rounded, size: 17),
                          label: const Text('Compartir GPS en vivo'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              SectionHeader(
                title: 'Entregas',
                subtitle: '$pending pendientes · ${rows.length} mostradas',
              ),
              const SizedBox(height: 10),
              if (rows.isEmpty)
                EmptyState(
                  icon: Icons.local_shipping_outlined,
                  title: 'Sin entregas',
                  message: 'No hay entregas para este filtro.',
                )
              else
                ...rows.asMap().entries.map((entry) {
                  final idx = entry.key;
                  final d = entry.value;
                  final distM = _distanceMetersTo(d);
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Wrap(
                                  spacing: 6,
                                  runSpacing: 4,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    Text(
                                      'Entrega #${d.id}',
                                      style: const TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w800),
                                    ),
                                    if (d.status != 'entregada' && d.status != 'cancelada')
                                      StatusChip(
                                        label: d.stopOrder > 0
                                            ? 'Parada #${d.stopOrder}${distM != null ? ' · ${GeoService.formatDistance(distM)}' : ''}'
                                            : distM != null
                                                ? '#${idx + 1} · a ${GeoService.formatDistance(distM)}'
                                                : 'Orden #${idx + 1}',
                                        color: idx == 0 ? AppColors.brand : AppColors.info,
                                        compact: true,
                                      ),
                                  ],
                                ),
                              ),
                              StatusChip(
                                label: d.statusLabel,
                                color: d.statusColor,
                                icon: d.statusIcon,
                                compact: true,
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            d.customer.isEmpty ? 'Sin cliente' : d.customer,
                            style: const TextStyle(
                                fontSize: 14, fontWeight: FontWeight.w700),
                          ),
                          if (d.address.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.place_outlined,
                                    size: 15,
                                    color: Theme.of(context)
                                        .colorScheme
                                        .onSurfaceVariant),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    d.address,
                                    style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          if (d.address.isNotEmpty || d.phone.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              children: [
                                 if (d.address.isNotEmpty)
                                   ActionChip(
                                     avatar: const Icon(Icons.map_outlined, size: 16),
                                     label: const Text('Abrir en Maps', style: TextStyle(fontSize: 12)),
                                     onPressed: () => _openDirections(d),
                                   ),
                                if (d.phone.isNotEmpty)
                                  ActionChip(
                                    avatar: const Icon(Icons.phone_outlined, size: 16),
                                    label: Text(d.phone, style: const TextStyle(fontSize: 12)),
                                    onPressed: () => _callPhone(d.phone),
                                  ),
                              ],
                            ),
                          ],
                          if (d.detail.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 8),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .colorScheme
                                    .surfaceContainerHighest
                                    .withValues(alpha: .45),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                d.detail,
                                style: const TextStyle(
                                    fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                          const SizedBox(height: 8),
                          StatusChip(
                            label: (d.saleBalance <= 0 && d.saleStatus == 'liquidada')
                                ? 'Pagado en sucursal · No cobrar'
                                : d.collectOnDelivery && d.amountToCollect > 0
                                    ? 'Cobrar al entregar: ${money(d.amountToCollect)}'
                                    : d.saleBalance > 0
                                        ? 'Sin cobro asignado (saldo ${money(d.saleBalance)})'
                                        : 'Sin cobro pendiente',
                            color: (d.saleBalance <= 0 && d.saleStatus == 'liquidada')
                                ? AppColors.success
                                : d.collectOnDelivery && d.amountToCollect > 0
                                    ? AppColors.warning
                                    : AppColors.info,
                            icon: Icons.payments_outlined,
                            compact: true,
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 12,
                            runSpacing: 4,
                            children: [
                              _Meta(Icons.event_outlined, formatDay(d.scheduledDate)),
                              if (d.route.isNotEmpty)
                                _Meta(Icons.route_outlined, d.route),
                              if (d.driver.isNotEmpty)
                                _Meta(Icons.person_outline, d.driver),
                              if (d.stopOrder > 0)
                                _Meta(Icons.numbers, 'Parada ${d.stopOrder}'),
                            ],
                          ),
                          if (d.notes != null && d.notes!.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Text(
                              'Nota: ${d.notes}',
                              style: TextStyle(
                                  fontSize: 12,
                                  fontStyle: FontStyle.italic,
                                  color: Theme.of(context)
                                      .colorScheme
                                      .onSurfaceVariant),
                            ),
                          ],
                          if (canManage &&
                              (d.status == 'programada' || d.status == 'en_ruta')) ...[
                            const SizedBox(height: 12),
                            const Divider(height: 1),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                if (d.status == 'programada') ...[
                                  OutlinedButton.icon(
                                    onPressed: () => _openChecklistSheet(d),
                                    icon: const Icon(Icons.fact_check_outlined, size: 18),
                                    label: const Text('Checklist'),
                                  ),
                                  OutlinedButton.icon(
                                    onPressed: () => _startRoute(d),
                                    icon: const Icon(Icons.play_arrow_outlined, size: 18),
                                    label: const Text('Iniciar ruta'),
                                  ),
                                ] else if (d.status == 'en_ruta' && !_trackingActive) ...[
                                  OutlinedButton.icon(
                                    onPressed: () => _beginLiveTracking(deliveryId: d.id, returningToBranch: false),
                                    icon: const Icon(Icons.gps_fixed_rounded, size: 18),
                                    label: const Text('Activar GPS en ruta'),
                                  ),
                                ],
                                FilledButton.icon(
                                  onPressed: () => _deliver(d),
                                  icon: const Icon(Icons.check, size: 18),
                                  label: const Text('Entregar'),
                                ),
                                TextButton.icon(
                                  onPressed: () => _fail(d),
                                  icon: const Icon(Icons.close, size: 18),
                                  label: const Text('Fallida'),
                                  style: TextButton.styleFrom(
                                      foregroundColor: AppColors.error),
                                ),
                              ],
                            ),
                          ],
                          if (d.status == 'entregada') ...[
                            const SizedBox(height: 8),
                            Align(
                              alignment: Alignment.centerLeft,
                              child: TextButton.icon(
                                onPressed: () => _viewEvidence(d),
                                icon: const Icon(Icons.fact_check_outlined, size: 18),
                                label: const Text('Ver evidencia de entrega'),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                }),
            ],
          );
        },
      ),
    );
  }
}

class _DeliveryEvidence {
  final String receivedBy;
  final String? receiverPhone;
  final String? relationship;
  final String signature;
  final List<String> photos;
  final String? idPhoto;
  final String? paymentProof;
  final bool conditionOk;
  final String? notes;
  final bool paid;
  final double? paidAmount;
  final String paidMethod;

  const _DeliveryEvidence({
    required this.receivedBy,
    required this.signature,
    required this.photos,
    required this.conditionOk,
    required this.paid,
    required this.paidMethod,
    this.receiverPhone,
    this.relationship,
    this.idPhoto,
    this.paymentProof,
    this.notes,
    this.paidAmount,
  });
}

Uint8List? _decodeDataUrl(String? url) {
  if (url == null || url.isEmpty) return null;
  try {
    final raw = url.contains(',') ? url.split(',').last : url;
    return base64Decode(raw);
  } catch (_) {
    return null;
  }
}

class _EvidenceThumb extends StatelessWidget {
  final String? url;
  final double? width;
  final double height;
  final BoxFit fit;
  final String? tag;

  const _EvidenceThumb({
    required this.url,
    this.width = 76,
    this.height = 76,
    this.fit = BoxFit.cover,
    this.tag,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final bytes = _decodeDataUrl(url);
    return Container(
      width: width,
      height: height,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: scheme.outlineVariant),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (bytes != null)
            Image.memory(bytes, fit: fit)
          else
            const Center(child: Icon(Icons.image_not_supported_outlined, size: 22)),
          if (tag != null)
            Positioned(
              left: 4,
              bottom: 4,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.black54,
                  borderRadius: BorderRadius.circular(5),
                ),
                child: Text(tag!,
                    style: const TextStyle(
                        color: Colors.white, fontSize: 9, fontWeight: FontWeight.w800)),
              ),
            ),
        ],
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  final IconData icon;
  final String text;

  const _Meta(this.icon, this.text);

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: Theme.of(context).colorScheme.onSurfaceVariant),
          const SizedBox(width: 4),
          Text(
            text,
            style: TextStyle(
                fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ],
      );
}

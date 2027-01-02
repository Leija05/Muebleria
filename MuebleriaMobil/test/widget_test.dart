import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:muebleria_mobil/ai.dart';
import 'package:muebleria_mobil/api.dart';
import 'package:muebleria_mobil/geo.dart';
import 'package:muebleria_mobil/license.dart';
import 'package:muebleria_mobil/main.dart';
import 'package:muebleria_mobil/models.dart';
import 'package:muebleria_mobil/offline_queue.dart';
import 'package:muebleria_mobil/screens/deliveries.dart';
import 'package:muebleria_mobil/services/mobile_updater.dart';

void main() {
  test('money formato', () {
    expect(money(1234.5), r'$1234.50');
    expect(money(null), r'$0.00');
  });

  test('Session.can permite admin y roles coincidentes', () {
    Session.role = 'admin';
    expect(Session.can(['vendedor']), isTrue);
    Session.role = 'bodega';
    expect(Session.can(['bodega']), isTrue);
    expect(Session.can(['vendedor']), isFalse);
  });

  test('SaleSummary calcula progreso y estado', () {
    final s = SaleSummary.fromJson({
      'id': 7,
      'customer': 'Juan Pérez',
      'day': '2026-12-23',
      'status': 'activa',
      'total': 1000,
      'paid': 400,
      'balance': 600,
      'overdue': 100,
      'items': [],
    });
    expect(s.progress, closeTo(0.4, 0.001));
    expect(s.statusLabel, 'Activa');
    expect(s.overdue, 100);
  });

  test('GeoService valida coordenadas y construye URL de navegación', () {
    expect(GeoService.parse(27.5, -99.5), isA<RoutePoint>());
    expect(GeoService.parse(95, -99.5), isNull);
    expect(GeoService.parse('abc', '10'), isNull);
    final uri = GeoService.directionsUri(
      const RoutePoint(27.5, -99.5),
      const RoutePoint(27.6, -99.4),
      'Av. Niños Héroes',
    );
    expect(uri.toString(), contains('origin=27.5,-99.5'));
    expect(uri.toString(), contains('destination=27.6,-99.4'));
    expect(GeoService.formatDistance(1450), '1.4 km');
    expect(GeoService.formatDuration(95), '2 min');
  });

  test('Delivery parsea coordenadas de destino y sucursal', () {
    final d = Delivery.fromJson({
      'id': 12,
      'sale_id': 3,
      'status': 'en_ruta',
      'lat': 27.51,
      'lng': -99.52,
      'branch': {'lat': 27.48, 'lng': -99.49, 'address': 'Av. Niños Héroes #2021'},
    });
    expect(d.lat, 27.51);
    expect(d.lng, -99.52);
    expect(d.branchLat, 27.48);
    expect(d.branchAddress, 'Av. Niños Héroes #2021');
  });

  testWidgets('Login se muestra cuando no hay sesión', (tester) async {
    Session.tokenNotifier.value = null;
    await tester.pumpWidget(const MuebleriaApp(bypassLicense: true));
    await tester.pump();
    expect(find.text('Nova Furniture'), findsOneWidget);
    expect(find.text('Iniciar sesión'), findsOneWidget);
  });

  test('LicenseState calcula aviso de vencimiento y contacto', () {
    final state = LicenseState.fromJson({
      'activated': true,
      'expired': false,
      'warning': true,
      'warning_message': 'Tu licencia vence en 5 día(s)',
      'days_remaining': 5,
      'expires_at': '2027-01-05',
      'device_code': 'NF-AAAA-BBBB-CCCC-DDDD',
      'contact': {'email': 'leijahector5@gmail.com', 'phone': '8674718298', 'whatsapp': '528674718298'},
      'plans': [
        {'id': 'anio', 'name': 'Primer año', 'months': 12, 'price': 59164, 'renewal_price': 51664, 'includes': 'Implementación y 12 rentas', 'detail': ''},
      ],
    });
    expect(state.needsActivation, isFalse);
    expect(state.showWarning, isTrue);
    expect(state.deviceCode, 'NF-AAAA-BBBB-CCCC-DDDD');
    expect(state.email, 'leijahector5@gmail.com');
    expect(state.phone, '8674718298');
    expect(state.plans.single.price, 59164);
    expect(state.plans.single.renewalPrice, 51664);
    expect(state.requestMessage('Primer año'), contains('NF-AAAA-BBBB-CCCC-DDDD'));

    final cachedRoundtrip = LicenseState.fromJson(state.toCache());
    expect(cachedRoundtrip.plans.single.renewalPrice, 51664);

    final expired = LicenseState.fromJson({
      'activated': false,
      'expired': true,
      'device_code': 'NF-AAAA-BBBB-CCCC-DDDD',
      'warning': false,
    });
    expect(expired.needsActivation, isTrue);
  });

  test('Session.clear preserva device_code y licencia cacheada', () async {
    SharedPreferences.setMockInitialValues({
      'token': 'jwt-123',
      'role': 'vendedor',
      'keep_session': true,
      'nova:device_code': 'NF-1234-5678-90AB-CDEF',
      'nova:license:mobile': '{"activated":true}',
      'nova:license_token:mobile': 'NF1.abc.def',
    });
    await Session.clear();
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('token'), isNull);
    expect(prefs.getString('nova:device_code'), 'NF-1234-5678-90AB-CDEF');
    expect(prefs.getString('nova:license:mobile'), '{"activated":true}');
    expect(prefs.getString('nova:license_token:mobile'), 'NF1.abc.def');
    expect(await LicenseService.getStableDeviceCode(), 'NF-1234-5678-90AB-CDEF');
  });

  test('Phase 3D: Product low-stock, PendingPayment.reportedMethod y UTC formatDateTime', () {
    final zeroMin = Product.fromJson({
      'id': 1,
      'sku': 'Z-0',
      'name': 'Sin mínimo',
      'price_cash': 1000,
      'price_credit': 1200,
      'stock': 1,
      'reserved': 0,
      'available': 1,
      'min_stock': 0,
    });
    expect(zeroMin.stockLabel, 'Disponible');

    final lowProd = Product.fromJson({
      'id': 2,
      'sku': 'L-1',
      'name': 'Con mínimo',
      'price_cash': 1000,
      'price_credit': 1200,
      'stock': 2,
      'reserved': 1,
      'available': 1,
      'min_stock': 1,
    });
    expect(lowProd.stockLabel, 'Stock bajo');

    final pp = PendingPayment.fromJson({
      'id': 5,
      'sale_id': 9,
      'delivered_at': '2026-12-30T18:00:00',
      'reported_amount': 500,
      'reported_method': 'transferencia',
      'driver': 'Carlos',
      'customer': 'Lucía',
    });
    expect(pp.reportedMethod, 'transferencia');
    expect(formatDateTime('2026-12-30T18:00:00'), isNot('—'));
  });

  test('MobileUpdater ignora releases de escritorio y detecta APK independiente', () {
    final releases = [
      {
        'draft': false,
        'tag_name': 'v2.5.0',
        'name': 'Desktop v2.5.0',
        'html_url': 'https://github.com/Leija05/Muebleria/releases/tag/v2.5.0',
        'body': 'Solo instalador Windows',
        'assets': [
          {
            'name': 'NovaFurniture-Setup-2.5.0.exe',
            'browser_download_url': 'https://example.com/Setup.exe',
            'size': 85000000,
          },
          {
            'name': 'latest.yml',
            'browser_download_url': 'https://example.com/latest.yml',
            'size': 512,
          },
        ],
      },
      {
        'draft': false,
        'tag_name': 'mobile-v1.2.0',
        'name': 'Nova Furniture Móvil v1.2.0',
        'html_url': 'https://github.com/Leija05/Muebleria/releases/tag/mobile-v1.2.0',
        'body': 'Actualización móvil',
        'assets': [
          {
            'name': 'NovaFurniture-Mobile-v1.2.0.apk',
            'browser_download_url': 'https://example.com/NovaFurniture-Mobile-v1.2.0.apk',
            'size': 24500000,
          },
        ],
      },
    ];

    final update = MobileUpdater.extractApkUpdateFromReleases(releases, '1.0.0');
    expect(update, isNotNull);
    expect(update!.hasUpdate, isTrue);
    expect(update.latestVersion, '1.2.0');
    expect(update.apkFileName, 'NovaFurniture-Mobile-v1.2.0.apk');
    expect(update.apkDownloadUrl, 'https://example.com/NovaFurniture-Mobile-v1.2.0.apk');
    expect(update.apkSizeBytes, 24500000);

    final upToDate = MobileUpdater.extractApkUpdateFromReleases(releases, '1.2.0');
    expect(upToDate, isNotNull);
    expect(upToDate!.hasUpdate, isFalse);

    final desktopOnly = MobileUpdater.extractApkUpdateFromReleases([releases.first], '1.0.0');
    expect(desktopOnly, isNull);

    final fallback = MobileUpdater.upToDateFallback('1.0.0');
    expect(fallback.releaseNotes.toLowerCase().contains('github'), isFalse);
  });

  test('MobileUpdater recuerda versión pospuesta con Más tarde hasta que llegue una mayor', () async {
    SharedPreferences.setMockInitialValues({});
    await MobileUpdater.clearDismissedVersion();
    expect(await MobileUpdater.isVersionDismissed('1.2.0'), isFalse);

    await MobileUpdater.dismissUpdateVersion('1.2.0');
    expect(await MobileUpdater.isVersionDismissed('1.2.0'), isTrue);
    expect(await MobileUpdater.isVersionDismissed('1.3.0'), isFalse);
  });

  test('OfflineQueue guarda operaciones pendientes con idempotency_key', () async {
    SharedPreferences.setMockInitialValues({});
    await OfflineQueue.init();
    expect(OfflineQueue.countNotifier.value, 0);

    final key = await OfflineQueue.enqueue(
      path: '/deliveries/15/status',
      body: {'status': 'entregada', 'receiver_name': 'Ana'},
      label: 'Entrega #15',
    );
    expect(key, startsWith('mob_'));
    expect(OfflineQueue.countNotifier.value, 1);

    final pending = await OfflineQueue.list();
    expect(pending.length, 1);
    expect(pending.first.path, '/deliveries/15/status');
    expect(pending.first.body['idempotency_key'], key);
  });

  test('DeliveriesPage.sortDeliveries ordena por ruta optimizada y cercanía al origen', () {
    final origin = const RoutePoint(27.4815, -99.5191);
    final far = Delivery.fromJson({
      'id': 1,
      'sale_id': 10,
      'status': 'programada',
      'lat': 27.55,
      'lng': -99.58,
      'stop_order': 0,
    });
    final near = Delivery.fromJson({
      'id': 2,
      'sale_id': 11,
      'status': 'programada',
      'lat': 27.485,
      'lng': -99.520,
      'stop_order': 0,
    });
    final firstStop = Delivery.fromJson({
      'id': 3,
      'sale_id': 12,
      'status': 'en_ruta',
      'lat': 27.52,
      'lng': -99.54,
      'stop_order': 1,
    });

    final nearestOrder = DeliveriesPage.sortDeliveries([far, near, firstStop], mode: 'nearest', origin: origin);
    expect(nearestOrder.first.id, 2);
    expect(nearestOrder.last.id, 1);

    final optimizedOrder = DeliveriesPage.sortDeliveries([far, near, firstStop], mode: 'optimized', origin: origin);
    expect(optimizedOrder.first.id, 3);
    expect(optimizedOrder[1].id, 2);
  });

  test('FurnitureSpec3D preserva modelo, medidas y múltiples muebles detectados', () {
    final spec = FurnitureSpec3D.fromJson({
      'name': 'Sala Toscana 3P',
      'model': 'Toscana Curvo',
      'shape_3d': 'sofa',
      'category': 'sala',
      'width_cm': 225,
      'height_cm': 84,
      'depth_cm': 95,
      'color_hex': '#c8b8a2',
      'material': 'tela',
      'detected_items': [
        {'name': 'Sofá Curvo 3P', 'model': 'Toscana Curvo', 'shape_3d': 'sofa', 'width_cm': 225, 'height_cm': 84, 'depth_cm': 95},
        {'name': 'Mesa Centro Roble', 'model': 'Toscana Roble', 'shape_3d': 'mesa-centro', 'width_cm': 110, 'height_cm': 42, 'depth_cm': 65},
      ],
    });
    expect(spec.model, 'Toscana Curvo');
    expect(spec.detectedItems.length, 2);
    expect(spec.detectedItems[1].model, 'Toscana Roble');
    expect(spec.detectedItems[1].widthCm, 110);
  });
}

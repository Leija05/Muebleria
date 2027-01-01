import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api.dart';

class RoutePoint {
  final double lat;
  final double lng;
  final double? accuracy;

  const RoutePoint(this.lat, this.lng, {this.accuracy});

  @override
  String toString() => '$lat,$lng';
}

class RouteResult {
  final List<RoutePoint> points;
  final int distanceM;
  final int durationS;
  final String provider;

  const RouteResult({
    required this.points,
    required this.distanceM,
    required this.durationS,
    required this.provider,
  });
}

class GeoService {
  static RoutePoint? parse(dynamic lat, dynamic lng) {
    final a = lat is num ? lat.toDouble() : double.tryParse('$lat');
    final b = lng is num ? lng.toDouble() : double.tryParse('$lng');
    if (a == null || b == null || a < -90 || a > 90 || b < -180 || b > 180) return null;
    return RoutePoint(a, b);
  }

  static Future<bool> ensurePermission() async {
    try {
      if (!kIsWeb && !await Geolocator.isLocationServiceEnabled()) {
        await Geolocator.openLocationSettings();
        return false;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.deniedForever && !kIsWeb) {
        await Geolocator.openAppSettings();
      }
      return perm == LocationPermission.always ||
          perm == LocationPermission.whileInUse;
    } catch (_) {
      return false;
    }
  }

  static Future<RoutePoint?> currentPosition() async {
    if (!await ensurePermission()) return null;
    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 12),
        ),
      );
       return RoutePoint(pos.latitude, pos.longitude, accuracy: pos.accuracy);
    } catch (_) {
      try {
        final pos = await Geolocator.getLastKnownPosition();
        if (pos != null) return RoutePoint(pos.latitude, pos.longitude, accuracy: pos.accuracy);
      } catch (_) {
        return null;
      }
      return null;
    }
  }

  static Stream<RoutePoint> positionStream() async* {
    if (!await ensurePermission()) return;
    final LocationSettings settings = (!kIsWeb && Platform.isAndroid)
        ? AndroidSettings(
            accuracy: LocationAccuracy.high,
            distanceFilter: 10,
            intervalDuration: const Duration(seconds: 6),
            foregroundNotificationConfig: const ForegroundNotificationConfig(
              notificationTitle: 'Nova Furniture · Ruta activa',
              notificationText: 'Compartiendo ubicación GPS de entrega en vivo',
              enableWakeLock: true,
            ),
          )
        : const LocationSettings(
            accuracy: LocationAccuracy.high,
            distanceFilter: 10,
          );
    await for (final position in Geolocator.getPositionStream(
      locationSettings: settings,
    )) {
      yield RoutePoint(position.latitude, position.longitude, accuracy: position.accuracy);
    }
  }

  static Future<RoutePoint?> geocode(String address, {RoutePoint? near}) async {
    if (address.trim().length < 5) return null;
    try {
      final data = await Api.getMap('/geo/geocode', {
        'address': address.trim(),
        if (near != null) 'near': near.toString(),
      });
      return parse(data['lat'], data['lng']);
    } catch (_) {
      return null;
    }
  }

  static Future<void> saveDeliveryLocation(int deliveryId, RoutePoint point) async {
    await Api.put('/deliveries/$deliveryId/location', {
      'lat': point.lat,
      'lng': point.lng,
    });
  }

  static Future<Map<String, dynamic>?> sendDriverLocation(
    RoutePoint point, {
    int? deliveryId,
    bool returningToBranch = false,
  }) async {
    try {
      return await Api.postMap('/driver-location', {
        'lat': point.lat,
        'lng': point.lng,
        if (point.accuracy != null) 'accuracy': point.accuracy,
        if (deliveryId != null) 'delivery_id': deliveryId,
        'returning_to_branch': returningToBranch,
      });
    } catch (_) {
      return null;
    }
  }

  static Future<void> stopDriverLocation({String reason = 'Llegó a sucursal'}) async {
    try {
      await Api.postMap('/driver-location/stop', {'reason': reason});
    } catch (_) {
      // Silenciar error si ya no hay conexión al terminar
    }
  }

  static double distanceMeters(RoutePoint a, RoutePoint b) {
    return Geolocator.distanceBetween(a.lat, a.lng, b.lat, b.lng);
  }

  static Future<RouteResult?> shortestRoute(RoutePoint from, RoutePoint to) async {
    try {
      final data = await Api.getMap('/geo/route', {
        'from': from.toString(),
        'to': to.toString(),
      });
      final raw = data['coordinates'];
      final List<RoutePoint> pts = [];
      if (raw is List) {
        for (final item in raw) {
          if (item is List && item.length >= 2) {
            final lat = item[0] is num ? (item[0] as num).toDouble() : double.tryParse('${item[0]}');
            final lng = item[1] is num ? (item[1] as num).toDouble() : double.tryParse('${item[1]}');
            if (lat != null && lng != null) pts.add(RoutePoint(lat, lng));
          }
        }
      }
      if (pts.isEmpty) return null;
      return RouteResult(
        points: pts,
        distanceM: (data['distance_m'] as num?)?.toInt() ?? 0,
        durationS: (data['duration_s'] as num?)?.toInt() ?? 0,
        provider: '${data['provider'] ?? 'ruta'}',
      );
    } catch (_) {
      return null;
    }
  }

  static Uri directionsUri(RoutePoint? origin, RoutePoint? destination, String fallbackAddress) {
    final dest = destination != null
        ? '${destination.lat},${destination.lng}'
        : Uri.encodeComponent(fallbackAddress);
    final originPart = origin != null ? '&origin=${origin.lat},${origin.lng}' : '';
    return Uri.parse(
      'https://www.google.com/maps/dir/?api=1$originPart&destination=$dest&travelmode=driving',
    );
  }

  static Future<bool> openDirections(RoutePoint? origin, RoutePoint? destination,
      String fallbackAddress) async {
    final uri = directionsUri(origin, destination, fallbackAddress);
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  static List<LatLng> toLatLng(List<RoutePoint> points) =>
      points.map((p) => LatLng(p.lat, p.lng)).toList();

  static String formatDistance(int meters) => meters >= 1000
      ? '${(meters / 1000).toStringAsFixed(1)} km'
      : '$meters m';

  static String formatDuration(int seconds) {
    final mins = (seconds / 60).round();
    if (mins < 60) return '$mins min';
    return '${mins ~/ 60} h ${mins % 60} min';
  }
}

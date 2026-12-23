import 'package:flutter_test/flutter_test.dart';

import 'package:muebleria_mobil/api.dart';
import 'package:muebleria_mobil/main.dart';
import 'package:muebleria_mobil/models.dart';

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

  testWidgets('Login se muestra cuando no hay sesión', (tester) async {
    Session.tokenNotifier.value = null;
    await tester.pumpWidget(const MuebleriaApp());
    await tester.pump();
    expect(find.text('Nova Furniture'), findsOneWidget);
    expect(find.text('Iniciar sesión'), findsOneWidget);
  });
}

import 'dart:convert';
import 'dart:typed_data';
import 'package:url_launcher/url_launcher.dart';

/// Generador PDF 1.4 vectorial puro en Dart (sin dependencias externas)
/// para recibos de abono y estados de cuenta móviles.
class PdfReceiptBuilder {
  static String _hexWinAnsi(String raw) {
    final normalized = raw
        .replaceAll(RegExp(r'[\r\n\t]+'), ' ')
        .replaceAll('“', '"')
        .replaceAll('”', '"')
        .replaceAll('‘', "'")
        .replaceAll('’', "'")
        .replaceAll('—', '-')
        .trim();
    final buf = StringBuffer('<');
    for (final code in normalized.codeUnits) {
      if (code >= 0x20 && code <= 0xff) {
        buf.write(code.toRadixString(16).padLeft(2, '0'));
      } else {
        buf.write('20');
      }
    }
    buf.write('>');
    return buf.toString();
  }

  static Uint8List buildSaleStatementPdf({
    required int saleId,
    required String customerName,
    required String phone,
    required String status,
    required String saleType,
    required double total,
    required double paid,
    required double balance,
    required List<Map<String, dynamic>> payments,
    String businessName = 'Nova Furniture',
  }) {
    const pageW = 612.0;
    const pageH = 792.0;
    const marginX = 36.0;
    String py(double top) => (pageH - top).toStringAsFixed(2);
    final ops = <String>[];

    void rect(double x, double top, double w, double h, String fillHex) {
      final r = int.parse(fillHex.substring(1, 3), radix: 16) / 255;
      final g = int.parse(fillHex.substring(3, 5), radix: 16) / 255;
      final b = int.parse(fillHex.substring(5, 7), radix: 16) / 255;
      final bottom = pageH - (top + h);
      ops.add('${r.toStringAsFixed(3)} ${g.toStringAsFixed(3)} ${b.toStringAsFixed(3)} rg ${x.toStringAsFixed(2)} ${bottom.toStringAsFixed(2)} ${w.toStringAsFixed(2)} ${h.toStringAsFixed(2)} re f');
    }

    void textAt(double x, double top, String txt, {double size = 10, bool bold = false, String color = '#0F172A'}) {
      if (txt.isEmpty) return;
      final r = int.parse(color.substring(1, 3), radix: 16) / 255;
      final g = int.parse(color.substring(3, 5), radix: 16) / 255;
      final b = int.parse(color.substring(5, 7), radix: 16) / 255;
      final font = bold ? 'F2' : 'F1';
      ops.add('BT /$font ${size.toStringAsFixed(1)} Tf ${r.toStringAsFixed(3)} ${g.toStringAsFixed(3)} ${b.toStringAsFixed(3)} rg 1 0 0 1 ${x.toStringAsFixed(2)} ${py(top)} Tm ${_hexWinAnsi(txt)} Tj ET');
    }

    rect(0, 0, pageW, 84, '#1E293B');
    textAt(marginX, 34, businessName, size: 15, bold: true, color: '#FFFFFF');
    textAt(marginX, 52, 'RECIBO Y ESTADO DE CUENTA · FOLIO #$saleId', size: 10, bold: true, color: '#E6AF62');
    textAt(marginX, 68, 'Modalidad: ${saleType.toUpperCase()}  |  Estado: ${status.toUpperCase()}', size: 8.5, color: '#CBD5E1');

    double y = 112;
    rect(marginX, y, pageW - marginX * 2, 54, '#F8FAFC');
    textAt(marginX + 12, y + 18, 'Cliente: $customerName', size: 10.5, bold: true);
    textAt(marginX + 12, y + 34, 'Tel: ${phone.isEmpty ? "—" : phone}', size: 9, color: '#475569');
    textAt(pageW - marginX - 180, y + 18, 'Total: \$${total.toStringAsFixed(2)} MXN', size: 10, bold: true);
    textAt(pageW - marginX - 180, y + 34, 'Pagado: \$${paid.toStringAsFixed(2)}  |  Saldo: \$${balance.toStringAsFixed(2)}', size: 9, bold: true, color: '#B4532A');
    y += 72;

    rect(marginX, y, pageW - marginX * 2, 20, '#1E293B');
    textAt(marginX + 10, y + 14, 'HISTORIAL DE ABONOS', size: 8.5, bold: true, color: '#FFFFFF');
    y += 22;

    for (final p in payments.where((x) => x['voided'] != true).take(22)) {
      textAt(marginX + 10, y + 13, '${p['day'] ?? ''} · ${p['concept'] ?? 'Abono'} (${p['method'] ?? ''})', size: 9);
      final amt = ((p['amount'] as num?) ?? 0).toDouble();
      textAt(pageW - marginX - 100, y + 13, '\$${amt.toStringAsFixed(2)} MXN', size: 9, bold: true, color: '#15803D');
      y += 18;
    }

    textAt(marginX, 760, 'Documento emitido por $businessName · Nova Furniture / Mobiko', size: 8, color: '#64748B');

    final stream = ops.join('\n');
    final objs = <String>[
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
      '6 0 obj\n<< /Length ${stream.length} >>\nstream\n$stream\nendstream\nendobj\n',
    ];

    final buf = StringBuffer('%PDF-1.4\n');
    final offsets = <int>[0];
    var cursor = buf.length;
    for (final obj in objs) {
      offsets.add(cursor);
      buf.write(obj);
      cursor += obj.length;
    }
    final xrefStart = cursor;
    buf.write('xref\n0 ${objs.length + 1}\n0000000000 65535 f \n');
    for (var i = 1; i <= objs.length; i++) {
      buf.write('${offsets[i].toString().padLeft(10, '0')} 00000 n \n');
    }
    buf.write('trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n$xrefStart\n%%EOF\n');
    return Uint8List.fromList(latin1.encode(buf.toString()));
  }

  static Future<bool> shareStatementWhatsApp({
    required int saleId,
    required String customerName,
    required String phone,
    required double total,
    required double paid,
    required double balance,
    String businessName = 'Nova Furniture',
  }) async {
    final cleanPhone = phone.replaceAll(RegExp(r'\D'), '');
    final msg = [
      'Hola *$customerName*, te compartimos tu estado de cuenta de *$businessName*:',
      '• Folio: #$saleId',
      '• Total: \$${total.toStringAsFixed(2)} MXN',
      '• Pagado: \$${paid.toStringAsFixed(2)} MXN',
      '• Saldo restante: \$${balance.toStringAsFixed(2)} MXN',
      'Gracias por tu preferencia.',
    ].join('\n');
    final target = cleanPhone.length == 10 ? '52$cleanPhone' : cleanPhone;
    final uri = target.isNotEmpty
        ? Uri.parse('https://wa.me/$target?text=${Uri.encodeComponent(msg)}')
        : Uri.parse('https://wa.me/?text=${Uri.encodeComponent(msg)}');
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}

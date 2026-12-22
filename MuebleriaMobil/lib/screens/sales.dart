import 'package:flutter/material.dart';
import '../api.dart';

Widget saleTile(BuildContext context, Map<String, dynamic> s, VoidCallback reload) => ListTile(
      title: Text('${s['id']} · ${s['customer']}'),
      subtitle: Text('Saldo ${mxn(s['balance'])} · Atraso ${mxn(s['overdue'])} · ${s['status']}'),
      trailing: const Icon(Icons.chevron_right),
      onTap: () async {
        await Navigator.push(context, MaterialPageRoute(builder: (_) => SaleDetail(id: s['id'])));
        reload();
      },
    );

class Sales extends StatelessWidget {
  const Sales({super.key});
  @override
  Widget build(BuildContext context) => const RemoteList(path: '/sales', search: true, item: saleTile);
}

class Collections extends StatelessWidget {
  const Collections({super.key});
  @override
  Widget build(BuildContext context) => const RemoteList(path: '/collections', item: saleTile);
}

class Inventory extends StatelessWidget {
  const Inventory({super.key});
  @override
  Widget build(BuildContext context) => RemoteList(
        path: '/products',
        search: true,
        item: (context, p, _) => ListTile(
          title: Text('${p['name']}'),
          subtitle: Text('${p['sku']} · contado ${mxn(p['price_cash'])} · crédito ${mxn(p['price_credit'])}'),
          trailing: Text('Disp. ${p['available']}'),
        ),
      );
}

class SaleDetail extends StatefulWidget {
  const SaleDetail({super.key, required this.id});
  final int id;
  @override
  State<SaleDetail> createState() => _SaleDetailState();
}

class _SaleDetailState extends State<SaleDetail> {
  late Future<dynamic> future = api('/sales/${widget.id}');
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text('Folio ${widget.id}')),
        body: FutureBuilder(
          future: future,
          builder: (context, snap) {
            if (snap.hasError) return Center(child: Text('${snap.error}'));
            if (!snap.hasData) return const Center(child: CircularProgressIndicator());
            final s = snap.data as Map<String, dynamic>;
            return ListView(padding: const EdgeInsets.all(16), children: [
              Text('${s['customer']} · ${s['phone']}', style: Theme.of(context).textTheme.titleMedium),
              for (final i in s['items']) Text('${i['qty']} x ${i['name']} (entregado ${i['delivered_qty']})'),
              const Divider(),
              Text('Total ${mxn(s['total'])}\nPagado ${mxn(s['paid'])}\nSaldo ${mxn(s['balance'])}\nAtraso ${mxn(s['overdue'])}'),
              const Divider(),
              const Text('Pagos'),
              for (final p in s['payments'])
                Text('Recibo ${p['id']} · ${p['concept']} · ${mxn(p['amount'])}${p['voided'] ? ' (anulado)' : ''}'),
              const Divider(),
              const Text('Calendario'),
              for (final i in s['installments']) Text('${i['number']}. ${i['due_date']} · ${mxn(i['amount'])} · cubierto ${mxn(i['paid'])}'),
            ]);
          },
        ),
      );
}

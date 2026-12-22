# Sistema de mueblería

- `muebleria-backend/`: API (Node + Express) con base de datos MongoDB
- `MuebleriaPage/`: página web de administración y ventas (React)
- `MuebleriaMobil/`: app para entregas, consulta de saldos e inventario (Flutter)

## Necesitas instalar
Node.js 20 o más, MongoDB (Atlas, o local con réplica) y Flutter (solo para la app). Compass sirve para ver los datos.

## 1. Backend
    cd muebleria-backend
    copy .env.example .env      (en Mac/Linux: cp)
Edita `.env`: MONGO_URL (tu cadena de conexión), JWT_SECRET y ADMIN_PASSWORD.

MongoDB local (opcional, en lugar de Atlas): las transacciones requieren réplica. En `mongod.cfg` agrega
`replication:` y debajo `  replSetName: rs0`, reinicia el servicio MongoDB, ejecuta `rs.initiate()` en la
consola de Compass y usa `MONGO_URL=mongodb://localhost:27017/?replicaSet=rs0`.

    npm install
    npm run initdb
    npm start

## 2. Página web (otra ventana)
    cd MuebleriaPage
    npm install
    npm run dev
Abre http://localhost:5173 y entra con el usuario `admin` y la clave de tu `.env`.
Antes de imprimir documentos, llena `src/business.js`.

## 3. App móvil
    cd MuebleriaMobil
    flutter create . --platforms=android,ios --project-name muebleria_mobil
    flutter pub get
    flutter run
En teléfono real: `flutter run --dart-define=API_URL=http://IP-DE-TU-PC:8000`

Para Android, en `android/app/src/main/AndroidManifest.xml`:
- antes de `<application>`: `<uses-permission android:name="android.permission.INTERNET"/>`
- dentro de `<application ...>` (solo pruebas sin HTTPS): `android:usesCleartextTraffic="true"`
- antes de `</manifest>`, para los botones de mapa y llamada:

      <queries>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="https"/></intent>
        <intent><action android:name="android.intent.action.DIAL"/><data android:scheme="tel"/></intent>
      </queries>

## Primer uso
1. Crea usuarios y sus puestos.
2. Da de alta productos y carga existencias (Inventario > Ajuste).
3. Registra clientes y aprueba crédito a quien corresponda.

## Reglas del sistema
- Un vendedor puede descontar hasta 10%; más requiere administrador.
- El inventario baja al confirmar la entrega; antes queda "apartado".
- El sistema no cobra ni procesa dinero: solo anota pagos ya recibidos.
- El repartidor marca en la app que el cliente pagó; el saldo cambia hasta que la oficina lo captura en Cobranza.
- La app móvil no registra pagos.
- Los abonos se aplican a los pagos más antiguos primero.

## Lo que NO incluye
- Factura electrónica (CFDI): requiere contratar un proveedor autorizado (PAC).
- Interés moratorio automático.
- Contabilidad y nómina.
- Cambios o devoluciones parciales (solo cancelar la venta completa).
- Cobro con terminal bancaria (solo se anota la forma de pago).
- Fotos de productos o entregas.
- Funcionar sin conexión.
- Importar las notas de papel existentes.

## Antes de usarlo de verdad
- Un abogado debe revisar contrato, pagaré, garantía y aviso de privacidad.
- Publica el backend con HTTPS y haz respaldos diarios de la base de datos.

## Pruebas
Pon en `.env` `MONGO_DB=muebleria_test` (las pruebas BORRAN esa base) y corre `npm test`. Después regrésalo a `muebleria`.

# Análisis Integral de Evolución y Mejoras — Nova Furniture / Mobiko

**Rama analizada:** `main` (inspección de solo lectura sobre los 6 frentes: `muebleria-backend/`, `MuebleriaPage/`, `MuebleriaMobil/`, `landing/`, `generador-licencias/` y `release.sh`).  
**Reglas comerciales respetadas:** moneda **MXN**, español de México, zona horaria **`America/Matamoros`**, crédito sin interés ordinario base (`semanal`, `quincenal`, `mensual`), tope de **20% de descuento al contado** y registro interno de cobros/abonos (sin pasarela bancaria).

---

## 1. Radiografía ejecutiva

### Calificación actual por módulo

| Módulo | Calificación | Evidencia real observada en `main` |
|---|---:|---|
| **`MuebleriaPage/`** (Web + Electron) | **7.5 / 10** | Cobertura operativa y documental muy madura: PDFs vectoriales puros (`creditApplicationPdf.ts`, `docPdf.ts`), códigos QR ISO (`qrMatrix.ts`, `QrBadge.tsx`), exportación OOXML `.xlsx` (`spreadsheetExport.ts`), motor 3D completo (`Showroom3DPage`, `RoomPlanner3D`, `Warehouse3DScene`, `FurnitureComparator3D`), catálogo público `/catalogo`, caja de 2 pasos (`CashPage.tsx`) y mapa GPS en vivo (`LiveDriversMap.tsx`). Debilitado por bucle de sidecar/paquetización Electron sin código firmado, `three` ausente de `package.json`, JSX duplicado en `NewSalePage.tsx`, rutas `/catalogo` rotas bajo `file://`, y módulos del backend sin interfaz web (`GET /leads`, edición de comisiones de vendedores). |
| **`MuebleriaMobil/`** (Flutter Android/Web) | **6.5 / 10** | Base sólida por 5 roles (`home.dart`), licenciamiento vinculado a `ANDROID_ID` (`MainActivity.kt`, `license.dart`), ventas `contado`/`credito`/`apartado` + cotizaciones (`sales.dart`), cobranza con notas y captura (`collections.dart`), reparto con checklist + firma + GPS en vivo + auto-actualizador APK (`deliveries.dart`, `mobile_updater.dart`). Limitado por falta de objetivo `ios/`, firma `release` con fallback a `debug.keystore`, cola offline limitada a 1 solo endpoint (`/deliveries/{id}/status`), y ausencia total de Garantías, Caja, Reestructuración, Solicitud/PDF, Recibos WhatsApp/PDF y escáner QR. |
| **`muebleria-backend/`** (FastAPI + MongoDB) | **6.5 / 10** | Lógica financiera sólida con `Decimal` en centavos, RBAC 5 roles, `token_version`, apartados, moratorios configurables, reestructuración, devoluciones parciales, `idempotency_keys`, `audit_logs`, rutas OSRM + 2-opt, IA multi-proveedor + acciones `AIA1`, y borrador XML Pre-CFDI 4.0. Debilitado por arquitectura single-tenant/single-BD, traspasos de sucursal desconectados de ventas e inventario (`stock_movements` vs `movements`), fotos base64 duplicadas hasta 3× en BSON, `httpx.Client` síncrono bloqueando rutas `async`, fallback de licencia sin `x-device-code`, respaldos incompletos y pruebas solo contra `_FakeCollection`. |
| **`landing/`** (Comercial B2B) | **7.0 / 10** | Despliegue listo para Vercel (`vercel.json`), calculadora sincronizada de equipos extra (`+$1,800` en `Investment.tsx` y `Contact.tsx`), simulador de abonos (`Simulator.tsx`) y vistas previas por pestaña (`Screens.tsx`). Debilitado por capturar leads de forma silenciosa cuando falta `VITE_API_URL`, limitar PCs a `50` mientras el generador permite `200`, omitir el selector de cupos móviles (`mobile_uses`) contradiciendo su propio texto de `"2 usos"`, no exponer la prueba de 7 días que ya existe en backend ni portal de renovación. |
| **`generador-licencias/`** (Consola `NF1`) | **7.0 / 10** | Firma HMAC-SHA256 robusta, soporte multi-equipo PC/móvil (`1–200`), plan `trial` (7 días), registro local persistente con token `NF1` visible por cliente, renovación (`servidor.py`) y protección CSRF. Debilitado por ejecutarse solo en HTTP local `127.0.0.1:8100` sin autenticación de operador y duplicar tablas de precios/planes respecto a `muebleria-backend/app/licenses.py`. |
| **`release.sh` + CI** | **6.0 / 10** | Flujo interactivo completo para compilar `.exe` + `latest.yml` y `.apk` independiente (`mobile-v*`) o conjunto con pruebas previas obligatorias y CI base en `.github/workflows/release.yml`. Debilitado porque el CI solo genera checksums del `dist` web en Linux (no compila `.exe` ni `.apk`), los binarios salen sin certificado/keystore de producción y `release.sh` sobrescribe etiquetas con `git push -f`. |

### Top 5 fortalezas reales hoy
1. **Documentos originales sin captura de pantalla (`creditApplicationPdf.ts`, `docPdf.ts`, `spreadsheetExport.ts`, `qrMatrix.ts`):** Solicitud de Crédito 1 hoja Carta, Pagaré, Nota de Venta, Recibo, Contrato, Cotización y Excel `.xlsx` con logotipo vectorial/PNG e ISO QR reales.
2. **Motor 3D y Foto → 3D autocontenido:** Visor software Z-buffer sin dependencias frágiles de GPU, comparador 3D (`FurnitureComparator3D`), planificador de cuartos con detección de colisiones (`RoomPlanner3D`), almacén 3D interactivo (`Warehouse3DScene`) y catálogo público `/catalogo`.
3. **Núcleo financiero y cobranza mueblera avanzada (`sales.py`, `CashPage.tsx`):** Matemáticas en centavos con `Decimal`, apartados con expiración y conversión, moratorios configurables + condonación, reestructuración de cuotas, devoluciones por pieza con evidencia fotográfica y corte de caja de 2 pasos con fondo inicial y arqueo de tarjeta/transferencia.
4. **Logística en calle con rutas y rastreo real (`delivery_routes.py`, `deliveries.dart`, `LiveDriversMap.tsx`):** Matriz vial OSRM + 2-opt por vueltas, checklist por pieza antes de salir, firma táctil + INE + fotos de entrega y GPS en vivo que se detiene automáticamente a 150 m de sucursal.
5. **Onboarding aislado (`tutorial_sessions.py`) + Licenciamiento `NF1` persistente:** Tutorial por usuario con limpieza total al cerrar y tokens `NF1` ligados a `MachineGuid`/`ANDROID_ID` con restauración automática tras actualizar.

### Top 5 cuellos de botella reales hoy
1. **Multisucursal a medias y `stock_movements` desconectado:** `POST /products/{id}/transfer` (`catalog.py:1154`) escribe en `stock_movements`, pero `GET /movements` (`catalog.py:802`) lee de `movements`; además `NewSalePage.tsx` y `POST /sales` ignoran `branch_id` y `stock_by_branch`, y `create_sale` no valida `available` (`stock - reserved`) antes de vender.
2. **Pre-CFDI 4.0 incompleto para timbrado real y sin datos fiscales del cliente:** `sales.py:1188-1273` solo arma un borrador XML sin PAC, sin sellado CSD, sin REP para abonos `PPD`, sin nodo `<cfdi:Impuestos>` por concepto (`ObjetoImp="02"`) y sin campos fiscales editables en `CustomersPage.tsx`.
3. **Incompatibilidad de Electron empacado (`file://` + sidecar Python + sin firma):** `PublicCatalogPage.tsx` falla bajo `file://`, `electron/main.cjs` no incluye el backend Python en `extraResources` ni diagnostica su caída tras 3.5 s, y ni el `.exe` ni el `.apk` tienen firma de producción ni CI automático.
4. **Almacenamiento base64 en MongoDB + respaldos incompletos:** Fotos de entrega, pre-carga (duplicadas en 2 campos), INE, comprobantes y devoluciones (duplicadas 3×) se guardan en documentos BSON (riesgo de tope 16 MB); `backup_db.py` omite 12 colecciones y `render.yaml` no tiene cron ni disco persistente.
5. **Desalineación comercial `landing/` ↔ `MuebleriaPage/` ↔ `MuebleriaMobil/`:** `landing/` ignora leads si falta `VITE_API_URL`, omite el plan `trial` (7 días) y el selector `mobile_uses` que ya existen en backend/generador, `MuebleriaPage` no tiene vista para `/leads` ni edición de `% comisión` en `UsersPage.tsx`, y `MuebleriaMobil` solo encola offline 1 endpoint y omite Garantías, Caja, Reestructuración y Recibos PDF/WhatsApp.

---

## 2. Brechas entre Web (`MuebleriaPage`), Móvil (`MuebleriaMobil`) y Backend (`muebleria-backend`)

| Capacidad / Flujo | Web / Escritorio (`MuebleriaPage`) | App Móvil (`MuebleriaMobil`) | Backend (`muebleria-backend`) | Brecha concreta verificada |
|---|---|---|---|---|
| **Sucursales y Existencias** | Modal crear/traspasar en `ProductsPage.tsx:813`, pero sin desglose visible ni selector en POS | No muestra sucursales ni traspasos | `branches` + `stock_by_branch`, pero traspasos graban en `stock_movements` y ventas descuentan solo `products.stock` | Ventas/compras no descuentan por sucursal; movimientos de traspaso no aparecen en historial (`catalog.py:802` vs `1154`). |
| **Control de Stock Disponible en Venta** | Advierte en UI (`NewSalePage.tsx`), permite vender | Permite vender | `create_sale` descuenta sin validar `stock - reserved` ni exigir `branch_id` | Posible sobreventa de mercancía ya apartada o en inventario insuficiente si concurren vendedores. |
| **Tope de Descuento Vendedor** | Configurable en `SettingsPage.tsx` + 20% contado | 20% contado en `sales.dart` | `_seller_max_discount_pct` existe en `sales.py:64-67`, pero nunca se invoca en `create_sale` | La regla configurable de descuento máximo por vendedor está desconectada; `CASH_DISCOUNT_PCT = 0.20` está fijo. |
| **Apartados y Reestructuración** | Completo (`NewSalePage.tsx` tiene bloque `isApartado` duplicado 3× en DOM; modal reestructura en `SaleDetailPage.tsx`) | Apartados sí (`sales.dart`), **Reestructuración y condonación de mora no** | Completo (`/convert-apartado`, `/restructure`, `/condone-late-fee`) | En Web hay IDs HTML duplicados en apartado; en Móvil falta reestructurar créditos y condonar recargos. |
| **Expediente Crédito y PDFs** | Formulario completo + PDF vectorial (`creditApplicationPdf.ts`, `docPdf.ts`) | Alta mínima (`nombre`, `tel`, `dir`); `id_checked: true` fijo; **sin PDF/WhatsApp de recibo ni pagaré** | Guarda expediente completo en `/customers` | Desde móvil no se puede capturar solicitud de crédito completa ni enviar recibo/estado de cuenta PDF al cliente. |
| **Garantías** | Listar/crear/resolver en `WarrantiesPage.tsx` y `SaleDetailPage.tsx` | **Inexistente** en `MuebleriaMobil/lib/` | Completo (`GET/POST/PUT /warranties`) | Repartidores y técnicos de taller no pueden levantar ni actualizar garantías desde el celular. |
| **Caja, Fondo Inicial y Arqueo** | Completa en `CashPage.tsx` (apertura, gastos, arqueo efectivo/tarjeta/transferencia) | **Inexistente** (solo resumen de vuelta en `deliveries.dart:1207`) | Completo (`/cash`, `/cash/opening`, `/cash/close`, `/expenses`) | Sucursales o cobradores móviles sin PC no pueden abrir/cerrar caja ni registrar gastos de ruta. |
| **Modo Offline y GPS** | N/A | `OfflineQueue` solo en `POST /deliveries/{id}/status`; flushes solo al abrir `DeliveriesPage` | `idempotency_key` en `/payments` y `/deliveries/{id}/status`, pero falta en checklist/notas/ventas y sin índice TTL | Cobros en calle, checklists, ventas y pings GPS siguen fallando sin señal; solo el estatus de entrega se encola. |
| **Etiquetas QR y Escáner** | Genera QR (`qrMatrix.ts` trunca a 84 bytes) en docs y etiquetas; **sin escáner** | **Sin generador ni escáner QR/barras** | Endpoints de consulta por ID/SKU | Existen códigos QR impresos sin ningún flujo de lectura rápida en bodega, caja o carga de camioneta. |
| **CFDI 4.0 y Datos Fiscales** | Config emisor en `SettingsPage.tsx` + botón XML borrador; **sin RFC/Régimen en `CustomersPage.tsx`** | **Inexistente** | Borrador XML con fallos menores (sin `<cfdi:Impuestos>` por concepto, sin `Descuento`, `FormaPago="01"` fijo) y sin PAC/REP | Falta capturar datos fiscales del receptor y conectar PAC/CSD + REP para poder facturar en producción. |
| **Prospectos (Leads) y Comisiones** | `landing/` envía a `POST /public/leads`, pero Web **no tiene pantalla `/leads`**; `UsersPage.tsx` fija `commission_pct: 0` | No aplica | `GET /leads` y cálculo `commission` por vendedor ya existen | Los leads de la landing quedan guardados en MongoDB sin pantalla para atenderlos, y las comisiones no se pueden editar ni liquidar. |
| **Proveedores y Compras (CPP)** | CRUD + recepción parcial + pago en `PurchasesPage.tsx`, pero **sin modal de historial de pagos, notas ni PDF de Orden de Compra** | Crea/recibe/paga básico (`inventory.dart`), sin historial ni recepción parcial | Completo (`/suppliers`, `/purchases/{id}/receive`, `/purchases/{id}/pay`) | Falta emitir Orden de Compra PDF al proveedor, consultar pagos parciales y recibir por partidas en móvil. |
| **Catálogo Público y Electron `file://`** | En Web funciona; en Electron (`file://`) `PublicCatalogPage.tsx` usa `/api` relativo y `Showroom3DPage.tsx` fija `novafurniture.app` | Web/APK sin visor público compartible directo | `/public/catalog` y `/public/products/{id}` | Compartir catálogo/QR desde la app `.exe` de Windows genera URLs inválidas o peticiones rotas a `file:///api/...`. |

---

## 3. Catálogo de mejoras propuestas (`IMP-21` a `IMP-38`)

> Nota: Las mejoras `IMP-01` a `IMP-20` del ciclo anterior ya tienen su base implementada en `main`. Este nuevo catálogo (`IMP-21` – `IMP-38`) parte estrictamente del estado actual para cerrar huecos reales, pulir consistencia y agregar funciones de alto valor comercial.

### Categoría 1 · Operación Mueblera Real (Ventas, Crédito y Cobranza)

- **`IMP-21` · Cierre real de Multi-Sucursal en POS, Compras e Historial de Movimientos**
  - **Qué es y problema que resuelve:** Unificar las colecciones `stock_movements` y `movements`, validar stock real disponible (`stock - reserved`) al crear ventas para evitar sobreventa de apartados, mostrar existencias desglosadas por sucursal en productos, y agregar selector de `branch_id` en ventas, compras y entregas para que cada sucursal descuente y reponga de su propio inventario (`stock_by_branch`).
  - **Módulos y archivos:** `muebleria-backend/app/routes/catalog.py` (`L756-805, L1091-1171`), `muebleria-backend/app/routes/sales.py` (`L390-560`), `MuebleriaPage/src/pages/products/ProductsPage.tsx` (`L310-370, L813-895`), `MuebleriaPage/src/pages/sales/NewSalePage.tsx`, `MuebleriaMobil/lib/screens/sales.dart` y `inventory.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Sube ticket promedio** (imprescindible para mueblerías con matriz + bodega o 2+ pisos de venta).

- **`IMP-22` · Limpieza de Defectos en Ventas Web, Descuento Configurable por Vendedor y Liquidación de Comisiones**
  - **Qué es y problema que resuelve:** Eliminar los 2 bloques JSX duplicados de `apartado` en la barra lateral de `NewSalePage.tsx` (`L892-975`), activar el ajuste `_seller_max_discount_pct` en `create_sale` respetando el margen y el tope de 20% al contado, habilitar edición de usuarios y `% comisión` en `UsersPage.tsx` (`L48-85`), y crear el reporte **Liquidación de Comisiones por Vendedor** (por rango de fechas, contado vs cobranza efectivamente recuperada, con exportación PDF/XLSX).
  - **Módulos y archivos:** `muebleria-backend/app/routes/sales.py` (`L64-67, L415-450`), `muebleria-backend/app/routes/ops.py`, `MuebleriaPage/src/pages/sales/NewSalePage.tsx`, `MuebleriaPage/src/pages/users/UsersPage.tsx`, `MuebleriaPage/src/pages/reports/ReportsPage.tsx`, `MuebleriaPage/src/lib/schemas/sale.ts`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Retiene clientes** (evita errores silenciosos en venta y automatiza el pago quincenal de nómina de vendedores).

- **`IMP-23` · Scoring Crediticio Interno, Alertas de Apartados por Vencer y Paridad en Móvil (Reestructuración + Garantías)**
  - **Qué es y problema que resuelve:** Calcular un **semáforo/score crediticio interno** por cliente (puntualidad histórica, número de atrasos, saldo vs límite) visible al autorizar créditos/ventas; agregar alerta automática de apartados próximos a vencer con liberación asistida de inventario; y llevar a `MuebleriaMobil` el alta/seguimiento de **Garantías**, **Reestructuración de cuotas**, **Condonación de mora** y **Expediente crediticio completo**.
  - **Módulos y archivos:** `muebleria-backend/app/routes/ops.py`, `sales.py`, `MuebleriaPage/src/pages/customers/CustomersPage.tsx`, `SalesListPage.tsx`, `MuebleriaMobil/lib/screens/sales.dart`, nuevo `MuebleriaMobil/lib/screens/warranties.dart`, `home.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Vende más caro y retiene** (reduce cartera incobrable y da autonomía total a vendedores/técnicos en piso y calle).

- **`IMP-24` · Proveedores 360°: Historial de Pagos CPP, Notas y Orden de Compra PDF**
  - **Qué es y problema que resuelve:** Añadir captura de notas al crear órdenes de compra, modal de historial de abonos por factura de proveedor en `PurchasesPage.tsx`, botón de **Orden de Compra PDF vectorial** para enviar al fabricante por WhatsApp/correo, y recepción parcial por partidas en `MuebleriaMobil/lib/screens/inventory.dart`.
  - **Módulos y archivos:** `MuebleriaPage/src/pages/purchases/PurchasesPage.tsx`, `MuebleriaPage/src/lib/utils/docPdf.ts`, `MuebleriaMobil/lib/screens/inventory.dart`, `muebleria-backend/app/routes/catalog.py`.
  - **Impacto / Esfuerzo:** `Medio` / `S`.
  - **Valor comercial:** **Retiene clientes** (cierra el ciclo completo de compras a muebleros/fabricantes).

---

### Categoría 2 · Logística, Reparto y Bodega (Móvil + Web)

- **`IMP-25` · Modo Offline Integral en `MuebleriaMobil` (Pagos, Checklist, Ventas y Caché de Ruta/Catálogo)**
  - **Qué es y problema que resuelve:** Ampliar `OfflineQueue` + caché local en `MuebleriaMobil` para guardar catálogo, rutas asignadas y saldos pendientes del día; extender `idempotency_key` (con índice único/TTL en MongoDB) a `POST /deliveries/{id}/checklist`, `POST /sales/{id}/collection-note`, `POST /sales` y `POST /driver-location`, con sincronización automática al recuperar red (`connectivity`/heartbeat global al abrir app o volver señal, no solo al entrar a Entregas).
  - **Módulos y archivos:** `MuebleriaMobil/lib/offline_queue.dart`, `api.dart`, `screens/deliveries.dart`, `collections.dart`, `sales.dart`, `geo.dart`, `muebleria-backend/app/db.py`, `routes/ops.py`, `delivery_routes.py`, `sales.py`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** **Diferenciador clave** (cobradores y choferes trabajan en colonias periféricas sin perder abonos ni evidencias).

- **`IMP-26` · Escáner QR / Códigos de Barras en Bodega, Ventas y Carga de Camioneta**
  - **Qué es y problema que resuelve:** Ampliar `qrMatrix.ts` por encima de Versión 5 (84 bytes) para soportar URLs largas sin truncamiento, agregar presets de **etiqueta térmica/anaquel (50×30 mm / 4×2")** en `PrintPriceList.tsx`, e integrar lector QR por cámara en `MuebleriaMobil` (`mobile_scanner` o similar) y lector rápido SKU/pistola USB en `NewSalePage.tsx` y `DeliveriesPage` para agregar muebles, consultar ficha 3D o marcar checklist de carga en 1 segundo.
  - **Módulos y archivos:** `MuebleriaPage/src/lib/utils/qrMatrix.ts`, `MuebleriaPage/src/components/print/PrintPriceList.tsx`, `NewSalePage.tsx`, `MuebleriaMobil/pubspec.yaml`, `lib/screens/inventory.dart`, `deliveries.dart`, `sales.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Vende el software más caro** (gran efecto "wow" en demostración en piso/bodega y cero errores de surtido).

- **`IMP-27` · Caja Móvil / Turnos y Asignación Ágil de Rutas y Cancelación de Entregas**
  - **Qué es y problema que resuelve:** Permitir reasignar repartidor o cancelar entregas programadas desde `DeliveriesPage.tsx` (eliminando conflictos de contenedores `.nova-print-root`), añadir consulta de mapa de entregas en `MuebleriaMobil` (`flutter_map` aprovechando `latlong2` ya instalado) y módulo simplificado de **Corte de Caja / Gastos de Ruta** en móvil para sucursales pequeñas o cobradores autorizados.
  - **Módulos y archivos:** `MuebleriaPage/src/pages/deliveries/DeliveriesPage.tsx`, `DeliveryRoutesPanel.tsx`, `MuebleriaMobil/lib/screens/deliveries.dart`, nuevo `cash.dart`, `muebleria-backend/app/routes/ops.py`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** **Retiene clientes** (agiliza el despacho diario cuando cambia un chofer o se reprograma un flete).

---

### Categoría 3 · Facturación México (CFDI 4.0) y Documentos Fiscales/Legales

- **`IMP-28` · CFDI 4.0 Productivo con PAC, Certificados CSD, Complemento REP 2.0 y Datos Fiscales del Cliente**
  - **Qué es y problema que resuelve:** Corregir el XML actual (`<cfdi:Impuestos>` por concepto, atributo `Descuento`, mapeo de `FormaPago` real `01/03/04/28`, clave SAT/unidad editable por producto en `ProductsPage.tsx`), añadir campos fiscales editables en `CustomersPage.tsx` (`rfc`, `razon_social`, `regimen_fiscal`, `codigo_postal`, `uso_cfdi`), habilitar carga segura de CSD (`.cer`/`.key` cifrados) y conector PAC (ej. Facturama / SW / Finkok) en `SettingsPage.tsx` para **timbrar CFDI de Ingreso (`I`), emitir Complemento de Pago (`P` / REP 2.0) en cada abono de ventas `PPD`, cancelar con motivo SAT (`01–04`) y descargar XML + PDF timbrado con QR del SAT**.
  - **Módulos y archivos:** `muebleria-backend/app/routes/sales.py` (`L1188-1273`), `settings.py`, `catalog.py`, `ops.py`, nuevo `app/routes/cfdi.py`, `MuebleriaPage/src/pages/customers/CustomersPage.tsx`, `SettingsPage.tsx`, `SaleDetailPage.tsx`, `ProductsPage.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** **Vende el software mucho más caro** (desbloquea mueblerías medianas/formales y permite cobrar add-on o renta fiscal mensual).

- **`IMP-29` · Recibos, Pagaré y Estado de Cuenta PDF Vectorial Compartibles desde App Móvil + Limpieza de Hardcodes Documentales**
  - **Qué es y problema que resuelve:** Llevar la generación PDF directa al móvil (`pdf` + `printing`/`share_plus` en Flutter) para que el cobrador o vendedor comparta por WhatsApp el **Recibo de Abono, Cotización, Pagaré o Estado de Cuenta en `.pdf` real** al instante; y eliminar en Web los valores fijos (`Lunes a sábado 10:00am a 7:00pm` en `PrintDocs.tsx:314`, coordenadas fijas de sucursal y `novafurniture.app`) tomándolos de `settings`.
  - **Módulos y archivos:** `MuebleriaMobil/pubspec.yaml`, `lib/screens/sales.dart`, `collections.dart`, `MuebleriaPage/src/components/print/PrintDocs.tsx`, `src/pages/deliveries/DeliveriesPage.tsx`, `LiveDriversMap.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Diferenciador clave** (cierra el ciclo profesional en calle con entrega inmediata de comprobantes al cliente).

---

### Categoría 4 · Showroom 3D, IA Comercial y Atención al Cliente

- **`IMP-30` · Corrección de Catálogo Público en Electron (`file://`) + Persistencia de Diseños en `RoomPlanner3D`**
  - **Qué es y problema que resuelve:** Corregir `PublicCatalogPage.tsx:31-35, 89-93` y `Showroom3DPage.tsx:911-914` usando `getApiBaseUrl()` y una URL pública configurable en `SettingsPage` para que compartir fichas y QR funcione también desde el `.exe` de Windows; persistir proyectos de `RoomPlanner3D` en MongoDB (por cliente o cotización) con botón de cargar diseño guardado y generar cotización multipieza con un clic; además declarar explícitamente `three` en `MuebleriaPage/package.json` y unificar el flujo de `Showroom3DPage` y `AIStudioPage`.
  - **Módulos y archivos:** `MuebleriaPage/package.json`, `src/pages/public/PublicCatalogPage.tsx`, `src/pages/products/Showroom3DPage.tsx`, `src/pages/products/AIStudioPage.tsx`, `src/components/three/RoomPlanner3D.tsx`, `muebleria-backend/app/routes/catalog.py`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Vende más caro y evita fallos en demo** (el diseñador de cuartos guarda el proyecto de la sala del cliente junto a su cotización).

- **`IMP-31` · Portal de Autoservicio del Cliente (`/mi-cuenta/:token`) y Cotizador WhatsApp Asistido**
  - **Qué es y problema que resuelve:** Crear un enlace público seguro por cliente/venta (token firmado no adivinado) donde el cliente final consulte su calendario de abonos, saldo restante, fecha de entrega y descargue su Pagaré o Recibos sin llamar a la tienda — reduciendo carga al área de cobranza.
  - **Módulos y archivos:** `muebleria-backend/app/routes/sales.py`, `MuebleriaPage/src/routes/routes.tsx`, nueva página `PublicCustomerPortalPage.tsx`, `SaleDetailPage.tsx`, `whatsapp.ts`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Diferenciador único en el mercado mueblero** (transparencia moderna para clientes con crédito sin pasarela bancaria).

---

### Categoría 5 · Seguridad, Respaldos, Escritorio y Escalabilidad SaaS

- **`IMP-32` · Offload de Fotos Base64 a Object Storage (R2/S3) + Respaldos Automáticos Reales de Todas las Colecciones**
  - **Qué es y problema que resuelve:** Extraer las fotos base64 de documentos MongoDB (eliminando además la duplicación 3× en devoluciones y 2× en `pre_load_photos`) hacia bucket S3/Cloudflare R2 con URLs firmadas o endpoints cacheados; corregir `scripts/backup_db.py` y `GET /api/settings/backup` para incluir las 12 colecciones faltantes (`users`, `counters`, `branches`, `licenses`, `license_activations`, etc.) sin límite de 5,000 docs; añadir cron de respaldo cifrado automático en `render.yaml` / GitHub Actions y cifrado de API keys IA en reposo.
  - **Módulos y archivos:** `muebleria-backend/scripts/backup_db.py`, `app/routes/settings.py`, `ops.py`, `sales.py`, `delivery_routes.py`, `catalog.py`, `render.yaml`, nuevo `app/storage.py`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** **Seguridad y retención crítica** (evita saturar los 16 MB BSON o agotar espacio en MongoDB Atlas y respalda la promesa de nube).

- **`IMP-33` · Endurecimiento Backend: `async` Real sin Bloqueos, Paginación/Agregaciones, `x-device-code` Estricto y Pruebas con MongoDB Real**
  - **Qué es y problema que resuelve:** Eliminar el fallback que autoriza peticiones cuando `x-device-code` no se envía (`licenses.py:299-304`), separar `LICENSE_SECRET` obligatorio sin heredar `JWT_SECRET`, restringir `CORS_ORIGINS`, convertir llamadas `httpx.Client` en `httpx.AsyncClient` dentro de rutas `async` (`ai.py`, `geo.py`, `delivery_routes.py`), reemplazar cargas completas en memoria de `sales`/`payments`/`expenses` en dashboard/bitácora por pipelines de agregación + paginación cursor/offset, e incorporar job de pruebas contra contenedor `mongo:7` real en CI.
  - **Módulos y archivos:** `muebleria-backend/app/licenses.py`, `app/main.py`, `app/db.py`, `app/routes/ai.py`, `geo.py`, `delivery_routes.py`, `ops.py`, `sales.py`, `.github/workflows/release.yml`, `muebleria-backend/tests/`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** **Estabilidad bajo carga real** (evita que 1 petición de IA o ruta congele a todos los vendedores conectados al mismo backend).

- **`IMP-34` · Empaquetado Electron Robusto, Firma de Producción (.exe + .apk) y CI/CD Real sin `push -f`**
  - **Qué es y problema que resuelve:** Configurar en `MuebleriaPage/electron/main.cjs` detección clara del backend remoto vs local (sin fallo silencioso a los 3.5 s si el cliente usa backend en la nube) o empaquetar correctamente el sidecar si se distribuye local; completar `.github/workflows/release.yml` para compilar `.exe` + `latest.yml` en `windows-latest` y `.apk` firmado con secrets de GitHub Actions (`key.properties` / keystore de producción + `CSC_LINK` Authenticode), unificando `namespace` Android (`com.novafurniture.app`) y quitando `git push -f` en `release.sh`.
  - **Módulos y archivos:** `MuebleriaPage/electron/main.cjs`, `MuebleriaPage/package.json`, `MuebleriaMobil/android/app/build.gradle.kts`, `MainActivity.kt`, `.github/workflows/release.yml`, `release.sh`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** **Indispensable para venta masiva** (instalación limpia sin alertas de SmartScreen/Play Protect ni actualizaciones rotas).

- **`IMP-35` · Evolución Multi-Tenant (`tenant_id`) para Administrar Múltiples Mueblerías desde un Solo Clúster**
  - **Qué es y problema que resuelve:** Agregar `tenant_id` (y configuración de empresa independiente en `settings`) a todas las colecciones e índices compuestos de MongoDB y claims del JWT para operar N mueblerías clientes sobre un mismo despliegue en Render + Atlas, evitando duplicar servidores, variables de entorno y despliegues por cada venta nueva.
  - **Módulos y archivos:** `muebleria-backend/app/db.py`, `util.py`, `licenses.py`, todas las rutas `app/routes/*.py`, `generador-licencias/generate_token.py`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** **Escala SaaS y margen neto** (multiplica tus clientes sin multiplicar tus costos fijos de infraestructura).

---

### Categoría 6 · Monetización, Licenciamiento (`NF1`) y Landing Comercial

- **`IMP-36` · Sincronizar Landing ↔ Generador `NF1` ↔ Backend (Trial 7 Días, Cupos Móviles, 200 PCs y Leads Activos)**
  - **Qué es y problema que resuelve:** Agregar selector independiente de **dispositivos móviles (`mobile_uses`)**, subir el tope de computadoras de `50` a `200` y corregir el texto contradictorio de `"2 usos"` en `landing/`; añadir CTA funcional de **Prueba gratuita 7 días (`trial`)**, configurar `VITE_API_URL` + manejo visible de error/éxito en `Contact.tsx`, y crear en `MuebleriaPage` una pestaña/bandeja de **Prospectos (`/leads`)** para dar seguimiento comercial a cada cotización enviada desde la landing.
  - **Módulos y archivos:** `landing/src/config.ts`, `Investment.tsx`, `Contact.tsx`, `MuebleriaPage/src/hooks/useApi.ts`, `src/routes/routes.tsx`, nueva `LeadsPage.tsx` (o sección en `SettingsPage.tsx` / `DashboardPage.tsx`).
  - **Impacto / Esfuerzo:** `Alto` / `S`.
  - **Valor comercial:** **Aumenta conversión de la landing** (no se pierden leads cuando falta env y monetiza cupos móviles extra).

- **`IMP-37` · Demo Interactiva Guiada en `landing/` y Portal de Renovación de Licencias**
  - **Qué es y problema que resuelve:** Conectar los botones "Agendar demo" / vista interactiva en `landing/src/components/Screens.tsx` con un **sandbox de demostración de solo lectura o catálogo 3D real en vivo** + pestaña de **Renovar Licencia** (con cálculo sin implementación `$4,597 / $11,791 / $51,664 MXN` y envío directo de `NF-...` + comprobante).
  - **Módulos y archivos:** `landing/src/components/Navbar.tsx`, `Screens.tsx`, `Investment.tsx`, `Contact.tsx`, `MuebleriaPage/src/lib/licenses.ts`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** **Cierra ventas B2B más rápido y facilita renovaciones sin fricción**.

- **`IMP-38` · Centralizar Planes/Precios `NF1` y Proteger la Consola `generador-licencias/`**
  - **Qué es y problema que resuelve:** Evitar discrepancias de precios compartiendo un único manifiesto JSON/módulo entre `muebleria-backend/app/licenses.py` y `generador-licencias/generate_token.py`, corregir la preservación del plan en `renew_license`, agregar login básico por clave maestra a `generador-licencias/servidor.py` y limpiar precios obsoletos en pruebas (`MuebleriaMobil/test/widget_test.dart:88`).
  - **Módulos y archivos:** `generador-licencias/generate_token.py`, `servidor.py`, `muebleria-backend/app/licenses.py`, `MuebleriaMobil/test/widget_test.dart`.
  - **Impacto / Esfuerzo:** `Medio` / `S`.
  - **Valor comercial:** **Seguridad interna y cero errores de facturación de licencias**.

---

## 4. Roadmap recomendado en 3 oleadas

| Oleada | Horizonte | Bloques recomendados | Por qué ejecutarla en este orden |
|---|---|---|---|
| **Ola 1 · Quick Wins de Pulido y Conversión** | **1 – 2 días** | `IMP-22` (quitar JSX duplicado en `NewSalePage`, comisiones en `UsersPage`, descuento vendedor), `IMP-30` (fix `/catalogo` bajo `file://`, `three` en `package.json`), `IMP-36` (sincronizar cupos móviles/PCs/Trial en `landing/` + bandeja `/leads` en Web), `IMP-38` (unificar tabla `NF1` y proteger `servidor.py`) | Corrige fallos visibles en el `.exe`, captura prospectos reales de la landing y deja la venta y el licenciamiento 100% coherentes sin riesgo. |
| **Ola 2 · Diferenciadores de Piso, Bodega y Calle** | **3 – 6 días** | `IMP-21` (cerrar multisucursal en POS/compras y unificar `movements`), `IMP-23` (score crediticio + paridad Garantías/Reestructuración en móvil), `IMP-24` (PO PDF y pagos CPP), `IMP-26` (etiquetas térmicas + escáner QR en Web/Móvil), `IMP-29` (recibos/pagarés PDF en móvil), `IMP-34` (firma producción Keystore/Authenticode + CI `.exe`/`.apk`) | Diferencia el sistema frente a cualquier POS genérico, habilita mueblerías de varias sucursales y entrega instaladores firmados para clientes reales. |
| **Ola 3 · Escala SaaS, Offline Total y CFDI 4.0** | **1 – 3 semanas** | `IMP-25` (offline integral en `MuebleriaMobil`), `IMP-28` (CFDI 4.0 + CSD + PAC + REP 2.0), `IMP-31` (portal `/mi-cuenta/:token`), `IMP-32` (fotos en R2/S3 + backups automáticos completos), `IMP-33` (`async` sin bloqueos + agregaciones + `x-device-code` estricto + tests MongoDB real), `IMP-35` (`tenant_id` multi-mueblería) | Convierte el proyecto en un producto SaaS fiscal y de nube escalable para operar decenas de mueblerías con bajo costo y cero bloqueos. |

---

## 5. Preguntas rápidas para definir prioridades (máximo 5)

1. **Multisucursal vs. Multi-mueblería (`IMP-21` vs `IMP-35`):** Tus clientes iniciales tienen varias sucursales dentro de una misma empresa, o prefieres priorizar primero **multi-tenant (`tenant_id`)** para hospedar a distintas mueblerías clientes en tu mismo backend?
2. **Prioridad fiscal real (`IMP-28`):** ¿Qué PAC mexicano prefieres integrar cuando demos el salto a timbrado CFDI 4.0 y REP en vivo (por ejemplo **Facturama**, **SW Sapien** o **Finkok**), o prefieres dejar primero al 100% los flujos operativos sin PAC (Olas 1 y 2)?
3. **Almacenamiento de fotos en producción (`IMP-32`):** ¿Cuentas con (o planeas crear) cuenta en **Cloudflare R2 / AWS S3** para sacar las fotos base64 de MongoDB, o prefieres primero **MongoDB GridFS / volumen persistente** para no agregar otro proveedor externo?
4. **Distribución y firma móvil/escritorio (`IMP-34`):** En Android, ¿tienes ya un certificado `.jks`/`.keystore` de producción (o quieres que generemos la configuración para crear uno nuevo estable para todas las futuras actualizaciones APK), y planeas soportar **iPhone (iOS)** pronto o seguir solo con **Android + Web móvil**?
5. **Alcance de la Landing (`IMP-36` / `IMP-37`):** ¿Deseas cobrar **cupos móviles adicionales** desde la calculadora de `landing/` (igual que las computadoras extra a `+$1,800`) y activar la solicitud automática de **Prueba gratuita de 7 días**, o mantener la cotización actual de solo equipos PC?

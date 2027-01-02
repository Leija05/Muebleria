# Propuesta Integral de Evolución y Mejoras — Nova Furniture / Mobiko

**Rama analizada:** `main` (inspección de solo lectura sobre los 6 frentes del ecosistema).  
**Reglas comerciales respetadas:** moneda **MXN**, español de México, zona horaria **`America/Matamoros`**, crédito sin interés ordinario base (`semanal`, `quincenal`, `mensual`), tope de **20% de descuento al contado** y registro interno de cobros/abonos (sin pasarela de pagos bancaria).

---

## 1. Radiografía ejecutiva

### Calificación actual por módulo

| Módulo | Calificación | Diagnóstico breve |
|---|---:|---|
| **`MuebleriaPage/`** (Web + Electron) | **7.8 / 10** | Cobertura operativa muy completa (19 rutas, ventas hasta 104 abonos, caja de 2 pasos, Excel `.xlsx` con logotipo, PDF vectorial en Solicitud de Crédito, sidecar Python + auto-actualizador Electron). Arrastra incoherencias de permisos en `/caja`, un componente 3D huérfano (`Warehouse3DScene`), impresiones HTML heredadas en Pagaré/Recibos y falta de respaldos/firma Authenticode. |
| **`MuebleriaMobil/`** (Flutter Android/Web) | **6.5 / 10** | Excelente ejecución de campo para repartidor y estudio 3D/IA (GPS en primer plano, firma táctil, fotos de entrega, checklist, auto-actualizador APK al abrir). No está lista para distribución masiva porque firma `release` con `debug.keystore` (`com.example.muebleria_mobil`), tiene bug en `_checkCloud()` (`login.dart:32`), carece de modo offline y omite módulos clave (cotizaciones, clientes/crédito, notas de cobranza, devoluciones parciales, garantías, caja y pagos CPP). |
| **`landing/`** (Comercial B2B) | **6.5 / 10** | Estructura clara de conversión, calculadora de equipo extra (`+$1,800 MXN`) y simulador inicial. Promete funciones aún inexistentes en backend ("respaldos automáticos", "sincronizar sucursales", "WebGL"), usa mockups estáticos en `Screens.tsx` y no captura prospectos ni ofrece demo interactiva/trial. |
| **`generador-licencias/`** (Consola `NF1`) | **6.5 / 10** | Seguridad local sólida (`127.0.0.1`, CSRF, HMAC-SHA256 `NF1`) y control de cupos PC/móvil. Desconectado de la landing, sin flujo nativo de pruebas gratuitas (7/14 días), sin registro de IDs para tokens offline y con ligera desincronía en reglas de `device_code` respecto a `app/licenses.py`. |
| **`muebleria-backend/`** (FastAPI + MongoDB) | **6.0 / 10** | Base sólida en aritmética `Decimal` en centavos, RBAC, revocación por `token_version`, rutas OSRM/2-opt, sandbox tutorial aislado y tokens `AIA1` anti-replay. Limitado a una sola sucursal/BD, sin apartados, sin moratorios configurables, sin reestructuraciones, sin CFDI 4.0, sin bitácora transversal (`audit_logs`), con fotos base64 dentro de documentos MongoDB y bloques muertos en `ops.py`. |
| **`release.sh`** (Empaquetado & OTA) | **5.5 / 10** | Excelente soporte dual/independiente para `.exe` (`latest.yml`) y `.apk` (`mobile-vX.Y.Z`) con pruebas previas obligatorias. Depende de ejecución manual local (sin GitHub Actions CI/CD), genera binarios sin firma de producción y sobreescribe etiquetas con `git push -f`. |

### Top 5 fortalezas reales del ecosistema
1. **Motor financiero y operativo ya probado (`sales.py`, `ops.py`, `db.py`):** cálculo exacto en centavos con `Decimal`, transacciones MongoDB con fallback, devoluciones por pieza con recálculo de abonos y comisión, corte de caja con doble confirmación y conciliación de pagos reportados por repartidores.
2. **Ecosistema 3D + Foto a 3D sin dependencias pesadas (`software3DRenderer.ts`, `_AI3DPainter`, `ai.py`):** multi-foto hasta 4 imágenes con extracción de múltiples piezas, planificador de espacios (`RoomPlanner3D`) y comparador 3D con cálculo quincenal (`FurnitureComparator3D`).
3. **Logística en calle diferenciada (`delivery_routes.py`, `deliveries.dart`, `LiveDriversMap.tsx`):** optimización de rutas por carretera (OSRM + 2-opt), vueltas por lote, checklist previo, GPS en vivo con apagado automático a 150 m de sucursal (`Av. Niños Héroes #2021`) y evidencia con firma + fotos.
4. **Onboarding aislado (`tutorial_sessions.py`) y documentos originales (`creditApplicationPdf.ts`, `spreadsheetExport.ts`):** modo capacitación por usuario con reversión automática de datos y exportación vectorial/OOXML pura sin capturas de pantalla ni arte ASCII.
5. **Licenciamiento criptográfico `NF1` + auto-actualización dual:** cupos independientes PC/móvil (`web_max_uses`, `mobile_max_uses`), identificador persistente en Windows (`MachineGuid`) y OTA independiente para escritorio (`.exe`) y Android (`.apk`).

### Top 5 cuellos de botella comerciales y técnicos hoy
1. **Brecha entre lo prometido en `landing/` y la realidad técnica:** la landing vende *"base de datos respaldada"* y *"sincronizar tus sucursales al instante"*, pero el backend no tiene scripts/cron de respaldo ni modelo multi-sucursal (`branch_id` / inventario por almacén).
2. **Cero tolerancia sin internet en `MuebleriaMobil`:** en colonias sin señal o patios de bodega, cualquier entrega, firma, abono o ping GPS falla al instante en lugar de encolarse y sincronizarse al recuperar red.
3. **Ausencia de identidad y firma de producción en Android y Windows:** `MuebleriaMobil` compila `release` con `debug.keystore` bajo `com.example.muebleria_mobil`, y Electron publica `.exe` sin certificado Authenticode (disparando alertas de Windows SmartScreen y Play Protect en clientes reales).
4. **Fricción comercial por falta de automatización B2C/B2B:** WhatsApp requiere envíos manuales uno por uno (sin recordatorios automáticos de abono/vencimiento ni estados de cuenta PDF), no existe CFDI 4.0 ni Pagaré/Recibos en PDF vectorial descargable desde web, y la marca alterna entre **Nova Furniture** y **Mobiko**.
5. **Deuda puntual de consistencia:** `Login._checkCloud()` pega a `/api/api/health`, `/caja` bloquea al `cobrador` en `routes.tsx`/`permissions.ts` aunque `CashPage.tsx` lo contempla, `Warehouse3DScene.tsx` quedó desconectado, y `ops.py` (líneas 257–260 y 302–306) conserva variables indefinidas.

---

## 2. Matriz de brechas: Web (`MuebleriaPage`) ↔ Móvil (`MuebleriaMobil`) ↔ Backend (`muebleria-backend`)

| Capacidad / Flujo | Web / Escritorio (`MuebleriaPage`) | App Móvil (`MuebleriaMobil`) | Backend (`muebleria-backend`) | Brecha concreta |
|---|---|---|---|---|
| **Estado de nube en Login** | Correcto (`/api/health`) | Roto (`login.dart:32` pide `/api/health` sobre base `/api` → `/api/api/health`) | Expone `/health` y `/api/health` | El indicador del login móvil siempre muestra sin respuesta aunque Render esté activo. |
| **Caja y Cortes diarios** | Completa en `CashPage.tsx`, pero `routes.tsx` bloquea a `cobrador` | **Inexistente** | Soporta corte diario único por `closings.day` | Falta desbloquear `cobrador` (si aplica), fondo inicial, conciliación tarjeta/transferencia y corte móvil/por turno. |
| **Cotizaciones** | Crear (`NewSalePage`), listar/filtrar/imprimir/convertir (`QuotesPage`) | **Inexistente** | Completo (`/quotes`, `/sales` desde `quote_id`) | Un vendedor de piso usando móvil/tablet no puede emitir ni convertir cotizaciones. |
| **Clientes y Solicitud de Crédito** | Alta/edición extendida + PDF vectorial 1 hoja (`creditApplicationPdf.ts`) | Solo selector mínimo en `NewSaleSheet` | Soporta expediente completo en `/customers` | En móvil no se puede dar de alta un cliente completo ni capturar referencias/INE en campo. |
| **Apartados con vigencia** | No existe | No existe | No existe (`type` solo `contado` \| `credito`) | Las mueblerías mexicanas operan mucho con apartados a 30–60 días y liberación automática si vence. |
| **Moratorios y Reestructuraciones** | Solo muestra texto informativo `lateInterest` | No existe | No calcula intereses ni refinancia cuotas | Cobranza carece de recargos configurables, convenios de pago o diferimiento de abonos. |
| **Notas de cobranza y promesas** | Completo (`SaleDetailPage.tsx`) | **Inexistente** (`collections.dart` solo cobra/concilia) | Completo (`/sales/{id}/collection-note`) | El cobrador en calle no puede registrar *"pasa el viernes $500"* ni ver promesas del día. |
| **Devoluciones parciales** | Completo (`SaleDetailPage.tsx` con foto/condición/reembolso) | Solo anular venta o pago completo (`admin`) | Completo (`/sales/{id}/return`) | Móvil no permite devolver 1 pieza dañada o ajustar el saldo en sitio. |
| **Garantías** | Solo listado en `WarrantiesPage.tsx`; alta solo dentro de `SaleDetailPage.tsx` | **Inexistente** | Completo (`/warranties`) | Imposible levantar garantía desde `/garantias` en web o desde la app del repartidor/taller. |
| **Compras CPP y Proveedores** | Lista/paga CPP (`PurchasesPage.tsx`), falta editar proveedor o recibir parcial | Crea compra básica y recibe completa (`inventory.dart`), **sin pagos CPP** | Completo (`/suppliers`, `/purchases/{id}/pay`) | Falta gestión de proveedores, recepción parcial y pago CPP desde móvil. |
| **Documentos PDF vectoriales** | Solo `Solicitud de Crédito` tiene `creditApplicationPdf.ts`; Pagaré, Notas, Recibos y Lista de Precios usan HTML `window.print()` en Web | **Inexistente** | No genera PDFs servidor | En Web (fuera de Electron `printToPDF`) el cliente no descarga Pagaré ni Estado de Cuenta en `.pdf` vectorial directo. |
| **Imágenes y evidencia** | Subida base64 / vista de evidencia | Cámara entrega (`1–3` fotos + INE + firma) | Guarda base64 directo en BSON | No existe foto "antes de cargar" vs "armado en domicilio"; riesgo de límite 16 MB en MongoDB. |
| **Showroom 3D y Catálogo** | `Furniture3DViewer`, `RoomPlanner3D`, `Comparator3D`, `Warehouse3DScene` (huérfano) | `_AI3DPainter` (visor en Estudio IA y detalle producto) | Guarda `shape_3d`, medidas y `parts` | Falta montar `Warehouse3DScene`, exportar imagen/cotización desde `RoomPlanner3D` y compartir enlace/QR público. |
| **Multi-sucursal / Multi-empresa** | 1 sucursal fija | 1 sucursal fija | Single-tenant (`settings` `_id: 1`, `stock` escalar) | Falta soporte por sucursal/bodega (`branch_id`), traspasos y aislamiento SaaS (`tenant_id`). |
| **Modo Offline y Escáner QR** | No | No (`_checkStock`, pagos y entregas fallan sin red) | Sin endpoints de sincronización idempotente | Inoperante en zonas rurales o bodegas sin Wi-Fi/datos; etiquetas sin escaneo rápido. |

---

## 3. Catálogo de mejoras propuestas (`IMP-01` a `IMP-20`)

### Bloque 1 · Operación Mueblera Real (Ventas, Crédito y Cobranza)

- **`IMP-01` · Corregir inconsistencias operativas críticas y bugs latentes**
  - **Qué es:** Corregir el path `/api/health` en `MuebleriaMobil/lib/screens/login.dart:32`, unificar el acceso del `cobrador` a `/caja` (`permissions.ts` + `routes.tsx` vs `CashPage.tsx`), eliminar los bloques muertos con variables indefinidas en `muebleria-backend/app/routes/ops.py` (L257–260 y L302–306) y exponer `Warehouse3DScene.tsx` en una pestaña dedicada de `Showroom3DPage.tsx` o `ProductsPage.tsx`.
  - **Módulos / archivos:** `MuebleriaMobil/lib/screens/login.dart`, `MuebleriaPage/src/lib/auth/permissions.ts`, `MuebleriaPage/src/routes/routes.tsx`, `MuebleriaPage/src/components/three/index.ts`, `MuebleriaPage/src/pages/products/Showroom3DPage.tsx`, `muebleria-backend/app/routes/ops.py`.
  - **Impacto / Esfuerzo:** `Alto` / `S`.
  - **Valor comercial:** Elimina fallos visibles en demostraciones ("Sin respuesta del servidor" falso) y desbloquea una función visual ya construida (Almacén 3D).

- **`IMP-02` · Centro de Cobranza proactiva por WhatsApp y Promesas de Pago en Móvil**
  - **Qué es:** Añadir en `CollectionsPage.tsx` y `MuebleriaMobil/lib/screens/collections.dart` la agenda diaria de **promesas de pago**, captura de notas de gestión desde el móvil, cola semiautomática de recordatorios por WhatsApp ("Tu abono quincenal vence mañana / tiene X días de atraso") con estado de cuenta resumido y cálculo automático de **interés moratorio configurable** (activar realmente el campo `lateInterest` de `settings.py` como porcentaje opcional + botón de condonación para `admin`).
  - **Módulos / archivos:** `muebleria-backend/app/routes/sales.py`, `muebleria-backend/app/routes/ops.py`, `muebleria-backend/app/routes/settings.py`, `MuebleriaPage/src/pages/collections/CollectionsPage.tsx`, `MuebleriaPage/src/lib/utils/whatsapp.ts`, `MuebleriaMobil/lib/screens/collections.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Es el argumento #1 de venta ante dueños de mueblerías: recupera cartera vencida más rápido y justifica la renta mensual por sí solo.

- **`IMP-03` · Sistema de Apartados con vigencia y Reestructuración de Créditos**
  - **Qué es:** Incorporar el tipo de venta `apartado` en `NewSalePage.tsx` / `NewSaleSheet` (anticipo inicial, fecha límite configurable, reserva real de existencia sin entrega inmediata, conversión a contado/crédito con un clic y alerta de vencimiento para liberar stock) + flujo de **convenio/reestructuración** en `SaleDetailPage.tsx` para recalcular parcialidades vencidas cuando un cliente atraviesa atraso sin anular la venta.
  - **Módulos / archivos:** `muebleria-backend/app/routes/sales.py`, `muebleria-backend/app/routes/catalog.py`, `MuebleriaPage/src/pages/sales/NewSalePage.tsx`, `MuebleriaPage/src/pages/sales/SaleDetailPage.tsx`, `MuebleriaMobil/lib/screens/sales.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Cierra dos prácticas cotidianas indispensables en mueblerías de México que hoy obligan a usar libretas aparte.

- **`IMP-04` · Paridad comercial en Móvil (Cotizaciones, Alta completa de Clientes y Garantías rápidas)**
  - **Qué es:** Llevar a `MuebleriaMobil` el módulo de **Cotizaciones** (crear, compartir WhatsApp y convertir en venta), pantalla de **Clientes y verificación crediticia**, e iniciar **Garantías** directamente desde `WarrantiesPage.tsx` (sin obligar a entrar a `/ventas/:id`).
  - **Módulos / archivos:** `MuebleriaMobil/lib/screens/sales.dart`, `MuebleriaMobil/lib/screens/home.dart`, nuevos `customers.dart` / `quotes.dart`, `MuebleriaPage/src/pages/warranties/WarrantiesPage.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Permite que vendedores en piso atiendan 100% desde tablet/teléfono sin hacer fila en la PC de caja.

---

### Bloque 2 · Logística, Reparto y Bodega

- **`IMP-05` · Modo Offline con Cola de Sincronización para Reparto y Cobranza Móvil**
  - **Qué es:** Persistir en `MuebleriaMobil` (vía SQLite / almacenamiento local + UUID de `idempotency_key` en backend) el catálogo resumido, ruta del día y saldos de cobranza; cuando se pierda señal en colonias alejadas, encolar firmas, fotos de entrega, cobros reportados y pings GPS y sincronizar automáticamente al reconectar sin duplicados.
  - **Módulos / archivos:** `MuebleriaMobil/pubspec.yaml`, `MuebleriaMobil/lib/api.dart`, `lib/screens/deliveries.dart`, `lib/screens/collections.dart`, `muebleria-backend/app/routes/ops.py`, `delivery_routes.py`, `sales.py`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** Evita bloqueos del repartidor en la calle y diferencia el producto frente a web-apps simples que se congelan sin internet.

- **`IMP-06` · Etiquetas con QR operativo + Escáner en Bodega, Ventas y Checklist**
  - **Qué es:** Sustituir el grid decorativo `VerificationMark` de `PrintDocs.tsx` y enriquecer `PrintPriceTags` (`PrintPriceList.tsx`) con **códigos QR reales** (folio de venta/garantía o SKU de mueble), integrando lector de cámara en `MuebleriaMobil` (`inventory.dart` y `deliveries.dart` checklist) para dar entradas/salidas, consultar precio 3D o palomear carga de camioneta escaneando la etiqueta.
  - **Módulos / archivos:** `MuebleriaPage/src/components/print/PrintPriceList.tsx`, `PrintDocs.tsx`, `MuebleriaMobil/pubspec.yaml`, `MuebleriaMobil/lib/screens/inventory.dart`, `deliveries.dart`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Gran impacto visual en demos ("escanea la etiqueta del mueble y ábrelo en 3D o cárgalo a la ruta") y cero errores de SKU en bodega.

- **`IMP-07` · Evidencia "Antes de Cargar vs. Entregado/Armado" + Mapa integrado en App Móvil**
  - **Qué es:** Permitir adjuntar fotos de inspección previa durante el checklist de carga en bodega (`before_photos`) para compararlas contra las fotos tras el armado en domicilio (blindaje total contra reclamos de rayones o golpes en flete), e incrustar mapa real (`flutter_map` usando `latlong2` ya presente) dentro de `deliveries.dart` junto con conciliación de efectivo/evidencias al cierre de vuelta (`repartidor` → `caja`).
  - **Módulos / archivos:** `muebleria-backend/app/routes/delivery_routes.py`, `ops.py`, `MuebleriaMobil/lib/screens/deliveries.dart`, `pubspec.yaml`, `MuebleriaPage/src/pages/deliveries/DeliveriesPage.tsx`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** Reduce pérdidas por daños en flete y reclamos injustificados de garantía.

---

### Bloque 3 · Facturación México (CFDI 4.0) y Documentos Vectoriales

- **`IMP-08` · Kit completo de Documentos PDF Vectoriales 100% nativos en Web y Móvil**
  - **Qué es:** Extender el enfoque vectorial puro ya logrado en `creditApplicationPdf.ts` para generar `.pdf` reales descargables sin depender de `window.print()` ni Electron en **Pagaré, Nota de Venta, Recibo de Abono, Cotización, Hoja de Ruta y Corte de Caja Z**, incluyendo tabla de amortización y QR de verificación de folio, y unificar la marca dinámica (quitar `@novafurniture25` fijo en `PrintDocs.tsx` y `Av. Niños Héroes #2021` fijo en `BitacoraPage.tsx`).
  - **Módulos / archivos:** `MuebleriaPage/src/lib/utils/` (nuevos generadores o motor compartido), `MuebleriaPage/src/components/print/PrintDocs.tsx`, `PrintPriceList.tsx`, `QuotesPage.tsx`, `CashPage.tsx`, `BitacoraPage.tsx`, `MuebleriaMobil` (compartir PDF por WhatsApp).
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Profesionaliza todos los comprobantes entregados al cliente final, incluso cuando el vendedor usa navegador web o celular.

- **`IMP-09` · Módulo CFDI 4.0 con PAC y Complemento de Pago (REP)**
  - **Qué es:** Restaurar y estructurar los campos fiscales filtrados hoy en `settings.py` y `catalog.py` (`rfc`, `regimen_fiscal`, `cp_expedicion`, `uso_cfdi`, claves producto SAT `56101500` muebles, `objeto_imp`), agregar certificados CSD encriptados por negocio, conector modular a PAC mexicano (Facturama / SW Sapien / Finkok) para emitir **CFDI 4.0** en contado/crédito + **Complemento para Recepción de Pagos (REP 2.0)** por cada abono captado, y activar la colección `invoices` con descarga XML + PDF.
  - **Módulos / archivos:** `muebleria-backend/app/routes/settings.py`, `catalog.py`, `sales.py`, nuevo `app/routes/invoicing.py`, `MuebleriaPage/src/pages/settings/SettingsPage.tsx`, `CustomersPage.tsx`, `SaleDetailPage.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** Te permite vender el sistema a mueblerías medianas/formales y cobrar un plan/add-on superior por timbrado fiscal.

---

### Bloque 4 · Showroom 3D, IA Comercial y Ventas en Línea

- **`IMP-10` · Catálogo Web / Showroom Compartible con QR y Simulador de Cuarto para el Cliente Final**
  - **Qué es:** Exponer una vista pública de solo lectura (`/catalogo/:slug` o `/mueble/:id`) generable con botón **"Compartir ficha + 3D"** desde `Showroom3DPage.tsx` / `ProductsPage.tsx` donde el cliente pueda rotar el mueble en 3D, ver medidas con referencia humana, calcular su abono semanal/quincenal y enviar su pedido directo al WhatsApp del vendedor; además, añadir exportación PNG + cotización PDF en `RoomPlanner3D.tsx` con guardado en BD (para no perder el diseño al cambiar de pestaña).
  - **Módulos / archivos:** `muebleria-backend/app/routes/catalog.py`, `MuebleriaPage/src/routes/routes.tsx`, `Showroom3DPage.tsx`, `RoomPlanner3D.tsx`, `whatsapp.ts`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Convierte tu visor 3D en una herramienta directa de cierre de ventas por WhatsApp, no solo en una vista interna.

- **`IMP-11` · Unificar Motor Foto → 3D + Soporte de Modelos `.glb` opcionales y Mejora de Realismo**
  - **Qué es:** Consolidar los dos flujos duplicados (`Showroom3DPage` vs `AIStudioPage`) en un servicio compartido, permitir subir modelos `.glb` cuando el proveedor entregue archivo 3D real (además del motor procedural Foto→3D) y guardar la textura/acabado elegido junto con lista de piezas cotizable; corregir la etiqueta `"WebGL"` en `landing/src/components/Screens.tsx` o habilitar renderer WebGL real opcional con fallback Canvas 2D.
  - **Módulos / archivos:** `MuebleriaPage/src/pages/products/Showroom3DPage.tsx`, `AIStudioPage.tsx`, `src/components/three/`, `landing/src/components/Screens.tsx`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** Evita retrabajo visual, mejora la fidelidad del showroom y alinea la promesa comercial con la arquitectura real.

- **`IMP-12` · Resúmenes Ejecutivos y Redacción Comercial Automatizada (sin fricción)**
  - **Qué es:** Aprovechar `ai.py` para generar con 1 clic el **cierre ejecutivo diario para el dueño** (ventas, mora nueva, entregas pendientes, alertas de stock bajo y flujo de caja), seguimiento automático de cotizaciones por vencer y fichas técnicas listas para marketplace/Instagram/WhatsApp desde `ProductsPage.tsx`.
  - **Módulos / archivos:** `muebleria-backend/app/routes/ai.py`, `ops.py`, `MuebleriaPage/src/pages/dashboard/DashboardPage.tsx`, `QuotesPage.tsx`.
  - **Impacto / Esfuerzo:** `Medio` / `S`.
  - **Valor comercial:** Aporta inteligencia accionable diaria al dueño de la mueblería sin exigirle saber usar prompts.

---

### Bloque 5 · Seguridad, Respaldos, Firma de Binarios y Escalabilidad SaaS

- **`IMP-13` · Firma de Producción real (Android Keystore + Authenticode) y CI/CD en GitHub Actions**
  - **Qué es:** Cambiar `applicationId` de plantilla (`com.example.muebleria_mobil` → ej. `com.novafurniture.app`) en `android/app/build.gradle.kts`, configurar `key.properties` + Release Keystore seguro (con guía clara para migración única sin romper actualizaciones futuras), añadir certificado de firma Windows (`CSC_LINK`) en `MuebleriaPage/package.json` y automatizar `release.sh` mediante `.github/workflows/release.yml` con generación de `SHA256SUMS` y tags seguros (sin `push -f`).
  - **Módulos / archivos:** `MuebleriaMobil/android/app/build.gradle.kts`, `MainActivity.kt`, `MuebleriaPage/package.json`, `release.sh`, nuevo `.github/workflows/release.yml`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Indispensable para instalar en PCs y celulares de clientes reales sin bloqueos antivirus/SmartScreen ni incompatibilidades de firma en OTA.

- **`IMP-14` · Respaldos Automáticos Reales + Almacenamiento Externo de Imágenes (R2 / S3 / GridFS)**
  - **Qué es:** Implementar exportación/respaldo programado de MongoDB (`mongodump` / JSON cifrado descargable desde `SettingsPage.tsx` y cron en Render/Cloud Storage) para respaldar realmente lo que promete `landing/src/config.ts`, migrar las fotos base64 (`delivery_photos`, `receiver_id_photo`, `payment_proof_photo`, `return_records`, `products.image_url`) fuera de documentos BSON hacia Object Storage (Cloudflare R2 / S3 con URLs firmadas) y cifrar con Fernet/AES-GCM las API keys de IA en `settings`.
  - **Módulos / archivos:** `muebleria-backend/app/routes/settings.py`, `ops.py`, `sales.py`, nuevo `app/storage.py` / `scripts/backup_db.py`, `MuebleriaPage/src/pages/settings/SettingsPage.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Protege la operación de tus clientes contra pérdida de datos y evita que la base gratuita/escalada en MongoDB colapse por peso de imágenes.

- **`IMP-15` · Bitácora de Auditoría Transversal (`audit_logs`) y Conciliación Bancaria / Fondo de Caja**
  - **Qué es:** Registrar en colección `audit_logs` (inmutable, visible en `BitacoraPage.tsx`) cada cambio crítico (`usuario`, `rol`, `fecha`, `acción`, `antes`, `después`): modificación de precios, límites de crédito, anulaciones de venta/pago, devoluciones, edición de llaves IA y logins; sumar en `CashPage.tsx` el **fondo inicial de caja**, corte por turno/cajero y conciliación de referencias de **tarjeta y transferencia**.
  - **Módulos / archivos:** `muebleria-backend/app/routes/ops.py`, `catalog.py`, `sales.py`, `settings.py`, `MuebleriaPage/src/pages/cash/CashPage.tsx`, `BitacoraPage.tsx`.
  - **Impacto / Esfuerzo:** `Alto` / `M`.
  - **Valor comercial:** Da control antifraude total al dueño (principal razón por la que una mueblería paga software sobre Excel).

- **`IMP-16` · Arquitectura Multi-Sucursal (Traspasos) y Multi-Tenant (`tenant_id` / `branch_id`)**
  - **Qué es:** Primera etapa **Multi-Sucursal** (colección `branches`, stock por sucursal `stock_by_branch`, traspasos entre piso/bodega/sucursal, caja y rutas por sucursal) y segunda etapa **Multi-Tenant** (`company_id` en JWT, índices compuestos por empresa y configuración/marca independiente por cliente dentro de un mismo clúster Backend + MongoDB).
  - **Módulos / archivos:** `muebleria-backend/app/db.py`, `util.py`, `catalog.py`, `sales.py`, `ops.py`, `settings.py`, `delivery_routes.py`, `MuebleriaPage/` y `MuebleriaMobil/`.
  - **Impacto / Esfuerzo:** `Alto` / `L`.
  - **Valor comercial:** Te permite vender a cadenas muebleras de 2–10 sucursales (subiendo tu ticket promedio) y administrar decenas de clientes desde un solo backend en la nube.

---

### Bloque 6 · Monetización, Licenciamiento (`NF1`) y Conversión en `landing/`

- **`IMP-17` · Unificar Identidad de Marca (`Nova Furniture` vs `Mobiko`) y Alinear Landing con el Producto Real**
  - **Qué es:** Definir un nombre único (ej. **Mobiko** comercial / **Nova Furniture** como demo o viceversa), reemplazar los mockups genéricos en `landing/src/components/Screens.tsx` por capturas reales o un tour interactivo de las pantallas actuales (PDF Solicitud de Crédito, Visor 3D, Mapa en Vivo, App Móvil) y corregir el texto técnico (`WebGL` → motor 3D multi-dispositivo).
  - **Módulos / archivos:** `landing/src/config.ts`, `Screens.tsx`, `MuebleriaPage/src/business.ts`, `LicenseGate.tsx`, `generador-licencias/index.html`.
  - **Impacto / Esfuerzo:** `Alto` / `S`.
  - **Valor comercial:** Aumenta drásticamente la credibilidad frente a compradores B2B y evita confusión cuando entran a probar la app.

- **`IMP-18` · Plan Trial / Demo Guiada de 7–14 días y Sincronización Única de Precios `NF1`**
  - **Qué es:** Añadir un tipo de token `trial` en `generador-licencias/generate_token.py` y `app/licenses.py` (ej. 7 o 14 días a `$0`, limitado a **1 única activación de prueba por `device_code`**), unificar la configuración de precios (`PLANS`, `extra_computer_price`) para que `landing/`, `MuebleriaPage` y `generador-licencias` lean la misma verdad, e incorporar calculadora de equipos extra + desglose claro en `MuebleriaPage/src/lib/licenses.ts` y `landing/`.
  - **Módulos / archivos:** `generador-licencias/generate_token.py`, `index.html`, `muebleria-backend/app/licenses.py`, `routes/license.py`, `landing/src/config.ts`, `Investment.tsx`, `MuebleriaPage/src/lib/licenses.ts`.
  - **Impacto / Esfuerzo:** `Alto` / `S`.
  - **Valor comercial:** Baja la barrera de entrada (`$12,097 MXN` de golpe) permitiendo demos guiadas seguras sin riesgo de abuso infinito.

- **`IMP-18B` · Resiliencia de Tokens ante Actualizaciones, Visibilidad en Activador y Vinculación por Cuenta**
  - **Diagnóstico real observado (ya corregido en base sobre `main`):**
    1. *Activador sin token visible:* `generador-licencias/generate_token.py` no guardaba ni devolvía `token` en `licenses`/`list_licenses()`, impidiendo ver o reenviar el `NF1` generado por cada cliente en `generador-licencias/index.html`.
    2. *Pérdida de activación tras actualizar:* en `MuebleriaPage` (`LicenseGate.tsx` / `electron/main.cjs`) no se respaldaba el token `NF1` en `userData/nova-license.json` ni se auto-reactivaba en silencio; y en `MuebleriaMobil` (`license.dart`) `getStableDeviceCode()` usaba un hexadecimal aleatorio (`Random.secure()`), cambiando la identidad del teléfono si se limpiaba caché o reinstalaba y borrando la caché local cuando el servidor devolvía `activated: false`.
    3. *Mitigación aplicada ahora:* se guarda y muestra el `NF1` por cliente en `generador-licencias` (con copia rápida y WhatsApp), se persiste `nova-license.json` en Electron `userData` + `localStorage`/cookie en Web, se deriva el `device_code` de Android vía `Settings.Secure.ANDROID_ID` (`MainActivity.kt`) y se ejecuta auto-reactivación silenciosa con el token persistido al actualizar o cambiar de build.
  - **Evolución propuesta para escala total (siguiente nivel SaaS):**
    - Añadir **Keystore fijo de producción** en Android (`IMP-13`) para que todas las actualizaciones OTA sobrescriban en sitio sin jamás exigir desinstalar.
    - En **Android Scoped/Encrypted Backup + Vinculación por Cuenta/Empresa**: asociar la licencia activa también al `customer_id`/`company_id` tras iniciar sesión para que, incluso si un repartidor cambia de celular o formatea su equipo, un administrador pueda reasignar o restaurar su cupo móvil en 1 clic sin perder el token ni ocupar slots fantasma.
  - **Módulos / archivos:** `generador-licencias/generate_token.py`, `index.html`, `MuebleriaPage/electron/main.cjs`, `LicenseGate.tsx`, `MuebleriaMobil/android/app/src/main/kotlin/.../MainActivity.kt`, `lib/license.dart`, `muebleria-backend/app/routes/license.py`.
  - **Impacto / Esfuerzo:** `Alto` / `M` (base ya implementada; vinculación por cuenta/empresa en `M`).
  - **Valor comercial:** Cero llamadas de soporte tras cada actualización publicada en `./release.sh` y recuperación inmediata por cambio de teléfono.

- **`IMP-19` · Captura real de Prospectos (Leads), Pago en Línea / Portal del Cliente SaaS y Telemetría**
  - **Qué es:** Conectar `landing/src/components/Contact.tsx` a un endpoint ligero de leads (en backend o webhook con aviso a tu WhatsApp/correo y seguimiento de conversión), resolver el tracking de tokens offline en `generador-licencias/generate_token.py` (`token_id` determinístico o sincronización), añadir autenticación mínima en `generador-licencias/servidor.py` y sumar reporte de errores (Sentry / log rotado en `electron/main.cjs`) para detectar caídas en clientes sin esperar a que te llamen.
  - **Módulos / archivos:** `landing/src/components/Contact.tsx`, `generador-licencias/servidor.py`, `generate_token.py`, `MuebleriaPage/electron/main.cjs`, `muebleria-backend/app/main.py`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** Convierte tu software en un negocio SaaS ordenado con soporte proactivo y control de cobranza de tus propias rentas.

- **`IMP-20` · Directorio Completo de Proveedores, Compras Parciales y Pruebas UI Automatizadas**
  - **Qué es:** Añadir en `PurchasesPage.tsx` ficha editable de proveedores (saldo, historial de compras, datos bancarios), recepción parcial por partidas en compras, pago a proveedores (`CPP`) desde `MuebleriaMobil`, limpieza de logs en `main.cjs` y tests de integración para pantallas críticas móviles (`SalesPage`, `DeliveriesPage`, `CollectionsPage`) + `backend` E2E real.
  - **Módulos / archivos:** `muebleria-backend/app/routes/catalog.py`, `MuebleriaPage/src/pages/purchases/PurchasesPage.tsx`, `MuebleriaMobil/lib/screens/inventory.dart`, `MuebleriaMobil/test/`.
  - **Impacto / Esfuerzo:** `Medio` / `M`.
  - **Valor comercial:** Evita errores operativos en almacén y mantiene estable cada entrega con `./release.sh`.

---

## 4. Roadmap recomendado en 3 oleadas

| Oleada | Horizonte | Alcance incluido | Objetivo de negocio |
|---|---|---|---|
| **Ola 1 · Quick Wins** | **1 – 2 días** | `IMP-01` (bug `/api/health`, permiso `/caja`, limpiar `ops.py`, montar `Warehouse3DScene`), `IMP-17` (unificar marca y capturas reales en `landing/`), `IMP-18` (token `trial` 7/14 días 1 uso por equipo y unificación de precios) | Dejar el producto 100% presentable sin fallos en demo y destrabar cierres rápidos con prueba controlada. |
| **Ola 2 · Diferenciadores Clave** | **3 – 6 días** | `IMP-02` (Cobranza WhatsApp + moratorios + promesas en móvil), `IMP-03` (Apartados + reestructuraciones), `IMP-04` (Cotizaciones/clientes en móvil + alta desde `/garantias`), `IMP-06` (Etiquetas QR + escáner móvil), `IMP-08` (Pagaré/Notas/Recibos PDF vectoriales), `IMP-10` (Catálogo 3D compartible por QR/link), `IMP-13` (Keystore Release Android + firma Windows + CI/CD) | Separar el sistema de cualquier POS genérico, justificar ticket alto y distribuir `.exe`/`.apk` sin bloqueos de firma. |
| **Ola 3 · Escala SaaS / Fiscal** | **1 – 3 semanas** | `IMP-05` (Modo offline móvil con cola de sincronización), `IMP-07` (Fotos antes/después + mapa integrado móvil), `IMP-09` (CFDI 4.0 + REP con PAC), `IMP-14` (Backups automáticos + R2/S3 para fotos), `IMP-15` (Audit log completo + conciliación bancos), `IMP-16` (Multi-sucursal y multi-tenant) | Escalar a decenas de mueblerías, cadenas multi-sucursal y operación fiscal/cloud robusta. |

---

## 5. Preguntas rápidas para decidir por dónde empezar

1. **Identidad de marca definitiva:** ¿El producto final que venderás a tus clientes se llamará **Mobiko** (como en la landing) o **Nova Furniture**, o deseas que cada mueblería vea su propio nombre y logotipo desde `Configuración` dejando **Mobiko** solo en la marca comercial?
2. **Modelo de despliegue por cada mueblería vendida:** ¿Piensas dar de alta una base de datos y backend independiente por cliente en Render/MongoDB Atlas, o prefieres evolucionar hacia **multi-tenant** (`IMP-16`) para administrar a todas las mueblerías desde un solo panel y una sola instancia?
3. **Prioridad fiscal (`CFDI 4.0`) vs. Comercial/Campo:** Para tus primeros clientes objetivo en Nuevo Laredo/México, ¿es indispensable timbrar **CFDI 4.0** desde el día 1 (`IMP-09`), o prefieres lanzar primero con notas internas, **Apartados, Cobranza WhatsApp y Modo Offline** (`IMP-02`, `IMP-03`, `IMP-05`)?
4. **Prueba gratuita (`Trial`):** ¿Te gustaría habilitar licencias `NF1` de **7 o 14 días sin costo** (1 por dispositivo) para cerrar prospectos desde la landing/WhatsApp, o prefieres seguir vendiendo únicamente con demostración guiada y pago inicial?
5. **Distribución móvil:** ¿Vas a distribuir la app Android únicamente por descarga directa del **APK + auto-actualización** (usando nuestro `release.sh` y firmándola con un Keystore de producción propio), o planeas subirla también a **Google Play Store / App Store**?

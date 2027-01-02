# Auditoría visual, UX y plan de evolución — Nova Furniture Web (`MuebleriaPage/`)

> **Estado:** FASE 0 (Solo lectura y diagnóstico). Sin cambios en código fuente hasta aprobación.

---

## 1. Diagnóstico actual de `MuebleriaPage/`

### Fortalezas actuales
- Identidad cálida coherente (`#F8F5F0` / `#231D18` / `#B4532A` / `#D4A662`) y tipografía `Fraunces` + `Plus Jakarta Sans`.
- Conexión en vivo a `VITE_API_URL` (`/api/public/catalog` y `/api/public/products/:id`) con soporte SPA para Vercel (`vercel.json`).
- `SplashScreen` con dibujo SVG progresivo del logotipo y simulador básico de crédito sin intereses.

### Hallazgos y oportunidades detectadas (por archivo)

| ID | Área | Archivo | Hallazgo actual | Impacto / Solución propuesta |
|---|---|---|---|---|
| **W-01** | Arquitectura | `src/App.tsx` (~550 líneas) | Toda la landing, catálogo, ficha, calculadora, créditos y sucursal viven en un solo componente monolítico. | Modularizar en `src/components/`: `Header.tsx`, `Hero.tsx`, `AboutBento.tsx`, `ProductInspector.tsx`, `CatalogSection.tsx`, `CompareDrawer.tsx`, `CreditGuide.tsx`, `BranchSection.tsx`, `Footer.tsx`. |
| **W-02** | Carga (`Splash`) | `src/components/SplashScreen.tsx` | Tiene `wait` fijo de `1150ms` sin botón para omitir si Render tarda en despertar o si el usuario quiere entrar ya. | Agregar botón discreto `"Entrar ahora"` tras `1.5s` si la API sigue cargando, respetar `prefers-reduced-motion` y mostrar barra de progreso real/suave. |
| **W-03** | Estados de carga | `src/App.tsx` | Mientras carga el catálogo, solo muestra texto plano `"Cargando catálogo..."` dentro de un recuadro; al cambiar de filtro no hay transición. | Reemplazar por *skeletons* animados (tarjetas fantasma en cuadrícula + ficha) para evitar saltos de layout (*CLS*). |
| **W-04** | Ficha de producto / QR | `src/App.tsx` (`/catalogo/:productId`) | Al entrar por QR se ve la ficha, pero falta: guía visual *"¿Cabe en tu espacio?"* (comparativa visual de ancho/alto/fondo), selector/indicador de color/acabado, botón de **Copiar enlace** y vista de productos relacionados abajo. | Crear `ProductInspector.tsx` con guía visual de dimensiones, chip de color real (`color_hex`), botón `"Copiar enlace"` con confirmación y sugerencias de categoría cuando viene de `/catalogo/:productId`. |
| **W-05** | Comparador | `src/App.tsx` | No permite comparar 2 muebles lado a lado (muy útil cuando un cliente duda entre 2 salas o recámaras). | Agregar `CompareDrawer.tsx` flotante para seleccionar hasta 2 muebles del catálogo y comparar medidas, precio contado, ahorro y abono quincenal. |
| **W-06** | Conversión / Confianza | `src/App.tsx` (`#nosotros`, `#credito`, `#sucursal`) | Faltan preguntas frecuentes rápidas (FAQ de crédito/garantía/entregas) y enlace directo a **Google Maps** en la tarjeta de sucursal. | Integrar acordeón FAQ compacto en `#credito` y botón `"Cómo llegar (Google Maps)"` en `#sucursal`. |
| **W-07** | SEO y Rendimiento | `index.html`, `src/App.tsx` | Faltan etiquetas OpenGraph/Twitter para vista previa bonita al compartir por WhatsApp y `loading="lazy"` en imágenes de la cuadrícula. | Agregar meta tags OG en `index.html`, `loading="lazy"` en tarjetas y actualizar `document.title` dinámicamente cuando se abre `/catalogo/:productId`. |
| **W-08** | Accesibilidad | `src/index.css`, `src/App.tsx` | Las animaciones (`novaDrawStroke`, `novaFadeUp`, `novaPulseGlow`) no se desactivan con `prefers-reduced-motion: reduce`. | Agregar regla `@media (prefers-reduced-motion: reduce)` en `src/index.css` y asegurar foco visible (`focus-visible:ring-2`). |

---

## 2. Plan de ejecución (FASE 1 — tras tu aprobación)

1. **CSS, Accesibilidad y SEO (`index.html`, `src/index.css`):**
   - Meta tags OpenGraph para compartir en WhatsApp/Facebook y soporte `prefers-reduced-motion`.
2. **Pantalla de carga mejorada (`src/components/SplashScreen.tsx`):**
   - Animación de trazo refinada + botón discreto `"Omitir"` cuando la carga exceda 1.5s.
3. **Componentes modulares de tienda (`src/components/`):**
   - `Header.tsx`, `Hero.tsx`, `AboutBento.tsx`, `ProductInspector.tsx` (guía *"¿Cabe en tu espacio?"*, color swatch, copiar enlace, simulador de abonos y WhatsApp), `CatalogSection.tsx` (skeletons, filtros, botón comparar y compartir), `CompareBar.tsx` (comparador de 2 muebles), `CreditGuide.tsx` (3 pasos + FAQ acordeón), `BranchSection.tsx` (con enlace a Google Maps) y `Footer.tsx`.
4. **Rutas y detalle QR (`/`, `/catalogo`, `/catalogo/:productId` en `src/App.tsx`):**
   - Título dinámico por producto, productos relacionados debajo de la ficha QR y navegación fluida.
5. **Verificación final:**
   - `npm run build` (`tsc --noEmit && vite build`) y pruebas visuales en escritorio (`1280×800`) y móvil (`390×844`) en modo claro y oscuro.

---

**¿Apruebas este plan en `DISENO_WEB.md` para comenzar con la Fase 1?**

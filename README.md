# Nova Furniture / Mobiko

Plataforma integral de gestión mueblera (ventas de contado y crédito sin intereses, inventario 3D, cobranza, entregas con rastreo GPS y generación de documentos).

## Estructura del proyecto

- `muebleria-backend/`: API REST en **Python + FastAPI + MongoDB** (`pytest` para pruebas).
- `MuebleriaEscritorio/`: Aplicación **React + Vite + TypeScript + Tailwind + Electron** (Web y escritorio Windows).
- `MuebleriaPage/`: Sitio web público de **Nova Furniture** (presentación, misión/visión, catálogo en vivo y simulador de crédito) listo para Vercel.
- `MuebleriaMobil/`: Aplicación **Flutter** (Android / Web móvil para vendedores, cobradores, repartidores y bodega).
- `generador-licencias/`: Consola y CLI local para emisión y renovación de tokens `NF1`.
- `landing/`: Sitio comercial público **React + Vite + TypeScript** desplegado en Vercel.

## Desarrollo rápido

```bash
# Backend
cd muebleria-backend && pip install -r requirements.txt && python run.py

# Escritorio
cd MuebleriaEscritorio && npm install && npm run dev:web

# Sitio Web Público / Catálogo
cd MuebleriaPage && npm install && npm run dev

# Móvil
cd MuebleriaMobil && flutter pub get && flutter run

# Landing
cd landing && npm install && npm run dev
```

## Pruebas

- Backend: `cd muebleria-backend && pytest -v`
- Escritorio: `cd MuebleriaEscritorio && npm run typecheck && npm run lint && npm test`
- Sitio Público: `cd MuebleriaPage && npm run build`
- Móvil: `cd MuebleriaMobil && flutter analyze && flutter test`
- Landing: `cd landing && npx tsc --noEmit && npm run build`

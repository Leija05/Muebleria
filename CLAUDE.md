# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A furniture store management system with three components:
- **muebleria-backend/**: Node.js/Express API with MongoDB
- **MuebleriaPage/**: React + Vite + TypeScript web app (admin, sales, inventory, 3D showroom)
- **MuebleriaMobil/**: Flutter mobile app for deliveries and inventory queries

## Common Development Commands

### Backend (muebleria-backend/)
```bash
cd muebleria-backend
npm install                    # Install dependencies
npm run initdb                 # Initialize database with schema
npm start                      # Start server (port 8000)
npm test                       # Run tests (uses MONGO_DB=muebleria_test)
```

### Frontend (MuebleriaPage/)
```bash
cd MuebleriaPage
npm install                    # Install dependencies
npm run dev                    # Start Vite dev server (port 5173)
npm run build                  # Production build (includes typecheck)
npm run lint                   # ESLint
npm run format                 # Prettier
npm run typecheck              # TypeScript check
npm run test                   # Vitest unit tests
npm run test:ui                # Vitest UI
npm run test:coverage          # Coverage report
npm run storybook              # Storybook dev server
```

### Mobile (MuebleriaMobil/)
```bash
cd MuebleriaMobil
flutter create . --platforms=android,ios --project-name muebleria_mobil
flutter pub get
flutter run                    # Run on connected device/emulator
# For real device: flutter run --dart-define=API_URL=http://YOUR_PC_IP:8000
```

## Architecture Highlights

### Backend (Express + MongoDB)
- `src/server.js` - Express app with CORS, JWT auth, routes
- `src/db.js` - MongoDB connection with transaction support (requires replica set)
- `src/routes/sales.js` - Sales, payments, deliveries, quotes, warranties
- `scripts/initdb.js` - Database initialization with indexes
- Tests in `test/api.test.js` using Node built-in test runner

### Frontend (React 18 + TypeScript + Vite)
- **Pages**: Admin (Dashboard, Cash, Collections, Warranties, Users), Catalog (Customers, Products, Purchases), Sales (Sales, NewSale, SaleDetail, Quotes), Deliveries, Print
- **3D Engine** (`src/components/three/`):
  - `Furniture3DViewer.tsx` - Dual-engine viewer (WebGL PBR + Software HD fallback)
  - `Warehouse3DScene.tsx` - Interactive warehouse with zone filtering
  - `RoomPlanner3D.tsx` - Drag-and-drop room planner with collision detection
  - `furnitureBuilder.ts` - Procedural furniture geometry (8 types: sofa, mesa, cama, escritorio, estante, silla, ropero, caja)
  - `proceduralTextures.ts` - Procedural wood/fabric texture generation
  - `software3DRenderer.ts` - CPU renderer with lighting, shadows, photo texturing
- **State**: React Query for server state, local React state for UI
- **Styling**: Tailwind CSS + custom CSS variables

### Mobile (Flutter)
- `lib/main.dart` - App entry with routes
- `lib/api.dart` - HTTP client for backend
- `lib/screens/` - Sales, Deliveries screens

## 3D Engine Details

The 3D engine (`MuebleriaPage/src/components/three/`) is a **dual-engine system** with **enhanced capabilities**:

### Core Engine Files (Original)
1. **WebGL PBR Engine** (Three.js):
   - ACES filmic tone mapping, PCF soft shadows
   - RoomEnvironment for IBL, studio light rig (key/fill/rim)
   - Procedural PBR materials (wood, fabric, metal, glass, ceramic, emissive)
   - OrbitControls with damping, auto-rotate, presets (front/side/top/iso)

2. **Software HD Engine** (Canvas 2D):
   - Runs when WebGL unavailable or toggled manually
   - Physically-based lighting model (key/fill/rim + specular highlights per material)
   - Face subdivision for smooth curved lighting on large surfaces
   - Photo texture projection on main surfaces
   - Soft contact shadows, cyclorama backdrop, spotlight pool

**Furniture Types** (in `furnitureBuilder.ts`): sofa, mesa, cama, escritorio, estante, silla, ropero, caja — each with detailed sub-parts (cushions, legs, drawers, pillows, decor).

### Enhanced Engine Files (New)
1. **`furnitureBuilderEnhanced.ts`** - Advanced procedural geometry with **15+ furniture types**:
   - Sala: sofa, sectional, loveseat, chaise, butaca, reclinable, ottomano, mesa-centro, mesa-lateral, tv-mueble
   - Comedor: mesa-comedor, mesa, silla-comedor, banco, aparador, consola
   - Recámara: cama, cama-matrimonial, cama-individual, cama-litera, cama-nido, comoda, tocador, ropero, ropero-corredizo, vestidor, zapatero, mesa-lateral
   - Oficina: escritorio, escritorio-esquina, escritorio-altura, silla-oficina, estante, librero, cubiera
   - Features: tufting (diamond/channel/plain), parametric leg styles (tapered/turned/block/metal/acrylic/sled), arm styles (rolled/track/slope/english), back styles (tight/pillow/channel/camelback), stitching, throw pillows, blankets, decorative objects

2. **`proceduralTexturesEnhanced.ts`** - Advanced PBR material system:
   - Material presets: Wood (oak, walnut, cherry, maple, teak, wenge, elm), Fabric (linen, velvet, chenille, bouclé, canvas, microfiber), Leather (natural, black, white, caramel), Metal (brushed steel, brass, chrome, copper, matte black, rose gold), Ceramic (white, terracotta, porcelain, stoneware), Glass (clear, smoked, frosted, mirror)
   - Full PBR texture generation: albedo, normal, roughness, metalness, AO, displacement maps
   - Anisotropic materials for brushed metal, subsurface scattering for fabric/leather
   - Clearcoat support for ceramics/wood finishes
   - Sheen for fabric materials
   - Texture caching for performance

3. **`software3DRendererEnhanced.ts`** - Production-grade CPU renderer:
   - Cascade shadow maps (2-4 cascades based on quality)
   - Temporal anti-aliasing (TAA) with jitter sequence
   - FXAA fallback
   - Normal mapping from height maps
   - Displacement mapping
   - Subsurface scattering for fabric/leather
   - Volumetric contact shadows
   - Bloom post-processing
   - ACES/Reinhard/Filmic tone mapping
   - Gamma correction
   - Depth buffer, velocity buffer for TAA
   - Area light support
   - Spotlight with penumbra

4. **`Furniture3DViewerEnhanced.tsx`** - Feature-rich viewer component:
   - Animation system: drawer open/close, door open/close, cushion press, recliner recline
   - Exploded view toggle
   - Wireframe mode
   - Lighting presets (studio, sunset, overcast, night)
   - Material presets selector
   - Detail level control (low/medium/high/ultra)
   - Engine switcher (WebGL PBR / HD Software)
   - Camera presets (iso, front, side, top)
   - Snapshot export (PNG)
   - Auto-rotate
   - Human scale reference
   - Dimension overlay
   - Photo backdrop comparison mode

5. **`Showroom3DPageEnhanced.tsx`** - Enhanced showroom with 4 tabs:
   - Visor 3D Pro (enhanced viewer)
   - Almacén 3D (warehouse)
   - Simulador de Espacio (room planner)
   - Galería (grid/list view with live 3D previews)
   - Advanced controls panel (engine, detail, lighting, view mode)

6. **`ProductsPageEnhanced.tsx`** - Enhanced product management:
   - Full shape_3d selector with 35+ furniture types
   - Live 3D preview in product modal
   - Auto-detect shape from category/name
   - Enhanced 3D preview modal with full controls

**Key Integration Points**:
- `Showroom3DPage.tsx` - Three tabs: Visor 3D, Almacén 3D, Simulador de Espacio
- `Showroom3DPageEnhanced.tsx` - Four tabs with advanced controls
- `ProductsPage.tsx` - Inline 3D preview modal, 3D fields in product form
- `ProductsPageEnhanced.tsx` - Full shape selector with live preview

## Environment Setup

Backend requires `.env` with:
- `MONGO_URL` - MongoDB connection string (replica set for transactions)
- `JWT_SECRET` - Token signing secret
- `ADMIN_PASSWORD` - Initial admin password

## Database Notes

- Transactions require MongoDB replica set (`rs0`)
- Local setup: add `replication.replSetName: rs0` to mongod.cfg, run `rs.initiate()`
- Tests use `MONGO_DB=muebleria_test` (database is wiped)

## Testing

- Backend: `npm test` (Node test runner, single-threaded)
- Frontend: `npm run test` (Vitest with jsdom)
- Frontend test file: `src/test/app.test.tsx`

## Key Files for 3D Work

### Original Engine
| File | Purpose |
|------|---------|
| `src/components/three/Furniture3DViewer.tsx` | Main dual-engine viewer component |
| `src/components/three/furnitureBuilder.ts` | Furniture geometry generation (8 types) |
| `src/components/three/proceduralTextures.ts` | Procedural PBR textures (basic) |
| `src/components/three/software3DRenderer.ts` | CPU renderer with lighting |
| `src/components/three/Warehouse3DScene.tsx` | Warehouse visualization |
| `src/components/three/RoomPlanner3D.tsx` | Room planner with drag-drop |
| `src/pages/showroom3d/Showroom3DPage.tsx` | Showroom page with 3 tabs |
| `src/pages/products/ProductsPage.tsx` | Product management with 3D preview |

### Enhanced Engine (New)
| File | Purpose |
|------|---------|
| `src/components/three/furnitureBuilderEnhanced.ts` | Advanced geometry (35+ types, tufting, parametric parts, decor) |
| `src/components/three/proceduralTexturesEnhanced.ts` | Full PBR material system with presets, caching |
| `src/components/three/software3DRendererEnhanced.ts` | Production CPU renderer (TAA, shadows, SSS, bloom, area lights) |
| `src/components/three/Furniture3DViewerEnhanced.tsx` | Feature-rich viewer (animations, exploded view, presets) |
| `src/components/three/index.ts` | Unified exports for all 3D components |
| `src/pages/showroom3d/Showroom3DPageEnhanced.tsx` | 4-tab showroom with advanced controls |
| `src/pages/products/ProductsPageEnhanced.tsx` | Product management with full shape selector & live preview |
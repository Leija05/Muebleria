import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ProductRecord } from '@lib/types';
import { getWoodTextures, getFabricTextures } from './proceduralTextures';

export interface FurnitureDimensions {
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export type FurnitureShape3DEnhanced =
  | 'sofa' | 'sectional' | 'loveseat' | 'chaise'
  | 'mesa' | 'mesa-centro' | 'mesa-lateral' | 'mesa-comedor' | 'mesa-escritorio'
  | 'cama' | 'cama-matrimonial' | 'cama-individual' | 'cama-litera' | 'cama-nido'
  | 'escritorio' | 'escritorio-esquina' | 'escritorio-altura'
  | 'estante' | 'librero' | 'repisa' | 'cubiera'
  | 'silla' | 'silla-comedor' | 'silla-oficina' | 'butaca' | 'reclinable' | 'ottomano' | 'banco'
  | 'ropero' | 'ropero-corredizo' | 'vestidor' | 'comoda' | 'tocador'
  | 'tv-mueble' | 'aparador' | 'consola' | 'zapatero'
  | 'caja';

export const FURNITURE_CATEGORIES: Record<string, FurnitureShape3DEnhanced[]> = {
  sala: ['sofa', 'sectional', 'loveseat', 'chaise', 'butaca', 'reclinable', 'ottomano', 'mesa-centro', 'mesa-lateral', 'tv-mueble'],
  comedor: ['mesa-comedor', 'mesa', 'silla-comedor', 'banco', 'aparador', 'consola'],
  recamara: ['cama', 'cama-matrimonial', 'cama-individual', 'cama-litera', 'cama-nido', 'comoda', 'tocador', 'ropero', 'ropero-corredizo', 'vestidor', 'zapatero', 'mesa-lateral'],
  oficina: ['escritorio', 'escritorio-esquina', 'escritorio-altura', 'silla-oficina', 'estante', 'librero', 'cubiera'],
  almacenamiento: ['estante', 'librero', 'repisa', 'cubiera', 'ropero', 'comoda', 'zapatero'],
};

export function inferShape3D(product: Pick<ProductRecord, 'shape_3d' | 'category' | 'name'>): FurnitureShape3DEnhanced {
  const explicit = product.shape_3d?.toLowerCase();
  const validShapes: FurnitureShape3DEnhanced[] = [
    'sofa', 'sectional', 'loveseat', 'chaise',
    'mesa', 'mesa-centro', 'mesa-lateral', 'mesa-comedor', 'mesa-escritorio',
    'cama', 'cama-matrimonial', 'cama-individual', 'cama-litera', 'cama-nido',
    'escritorio', 'escritorio-esquina', 'escritorio-altura',
    'estante', 'librero', 'repisa', 'cubiera',
    'silla', 'silla-comedor', 'silla-oficina', 'butaca', 'reclinable', 'ottomano', 'banco',
    'ropero', 'ropero-corredizo', 'vestidor', 'comoda', 'tocador',
    'tv-mueble', 'aparador', 'consola', 'zapatero',
    'caja'
  ];
  if (explicit && validShapes.includes(explicit as FurnitureShape3DEnhanced)) {
    return explicit as FurnitureShape3DEnhanced;
  }

  const text = `${product.category ?? ''} ${product.name}`.toLowerCase();
  if (text.includes('seccional') || text.includes('sectional')) return 'sectional';
  if (text.includes('loveseat') || text.includes('dos plazas') || text.includes('2 plazas')) return 'loveseat';
  if (text.includes('chaise') || text.includes('chaiselong')) return 'chaise';
  if (text.includes('sofá') || text.includes('sofa') || text.includes('sala')) return 'sofa';
  if (text.includes('reclinable') || text.includes('recliner')) return 'reclinable';
  if (text.includes('butaca') || text.includes('sillón') || text.includes('sillon') || (text.includes('silla') && text.includes('sala'))) return 'butaca';
  if (text.includes('ottomano') || text.includes('puff') || text.includes('pouf')) return 'ottomano';
  if (text.includes('cama matrimonial') || text.includes('king') || text.includes('queen')) return 'cama-matrimonial';
  if (text.includes('cama individual') || text.includes('cama 1 plaza') || text.includes('single')) return 'cama-individual';
  if (text.includes('litera') || text.includes('bunk')) return 'cama-litera';
  if (text.includes('nido') || text.includes('trundle')) return 'cama-nido';
  if (text.includes('cama') || text.includes('recamara') || text.includes('recámara') || text.includes('colch')) return 'cama';
  if (text.includes('escritorio esquina') || text.includes('esquina') || text.includes('l-shape') || text.includes('l shape')) return 'escritorio-esquina';
  if (text.includes('escritorio altura') || text.includes('standing') || text.includes('ajustable')) return 'escritorio-altura';
  if (text.includes('escritorio') || text.includes('oficina')) return 'escritorio';
  if (text.includes('comedor') || text.includes('mesa comedor')) return 'mesa-comedor';
  if (text.includes('centro') || text.includes('coffee')) return 'mesa-centro';
  if (text.includes('lateral') || text.includes('side') || text.includes('noche') || text.includes('night')) return 'mesa-lateral';
  if (text.includes('escritorio') && text.includes('mesa')) return 'mesa-escritorio';
  if (text.includes('mesa')) return 'mesa';
  if (text.includes('librero') || text.includes('estante') || text.includes('repisa')) return 'estante';
  if (text.includes('cubiera') || text.includes('cubby')) return 'cubiera';
  if (text.includes('silla comedor') || text.includes('dining chair')) return 'silla-comedor';
  if (text.includes('silla oficina') || text.includes('office chair') || text.includes('ergonómica') || text.includes('ergonomica')) return 'silla-oficina';
  if (text.includes('banco') || text.includes('bench')) return 'banco';
  if (text.includes('silla')) return 'silla';
  if (text.includes('ropero corredizo') || text.includes('corredizo') || text.includes('sliding')) return 'ropero-corredizo';
  if (text.includes('vestidor') || text.includes('walkin') || text.includes('walk-in')) return 'vestidor';
  if (text.includes('ropero') || text.includes('closet') || text.includes('armario') || text.includes('clóset')) return 'ropero';
  if (text.includes('cómoda') || text.includes('comoda') || text.includes('dresser') || text.includes('cajonera')) return 'comoda';
  if (text.includes('tocador') || text.includes('vanity')) return 'tocador';
  if (text.includes('tv') || text.includes('televisor') || text.includes('media') || text.includes('entretención')) return 'tv-mueble';
  if (text.includes('aparador') || text.includes('buffet') || text.includes('sideboard')) return 'aparador';
  if (text.includes('consola') || text.includes('console') || text.includes('recibidor')) return 'consola';
  if (text.includes('zapatero') || text.includes('shoe')) return 'zapatero';
  return 'caja';
}

export function resolveDimensionsCm(product: Partial<ProductRecord>, shape: FurnitureShape3DEnhanced): FurnitureDimensions {
  const defaults: Record<FurnitureShape3DEnhanced, FurnitureDimensions> = {
    sofa: { widthCm: 220, heightCm: 85, depthCm: 95 },
    sectional: { widthCm: 280, heightCm: 85, depthCm: 160 },
    loveseat: { widthCm: 160, heightCm: 85, depthCm: 92 },
    chaise: { widthCm: 100, heightCm: 85, depthCm: 160 },
    mesa: { widthCm: 160, heightCm: 76, depthCm: 90 },
    'mesa-centro': { widthCm: 120, heightCm: 42, depthCm: 70 },
    'mesa-lateral': { widthCm: 50, heightCm: 55, depthCm: 45 },
    'mesa-comedor': { widthCm: 180, heightCm: 76, depthCm: 100 },
    'mesa-escritorio': { widthCm: 140, heightCm: 74, depthCm: 70 },
    cama: { widthCm: 150, heightCm: 110, depthCm: 200 },
    'cama-matrimonial': { widthCm: 180, heightCm: 120, depthCm: 210 },
    'cama-individual': { widthCm: 100, heightCm: 110, depthCm: 200 },
    'cama-litera': { widthCm: 105, heightCm: 160, depthCm: 205 },
    'cama-nido': { widthCm: 100, heightCm: 110, depthCm: 200 },
    escritorio: { widthCm: 150, heightCm: 76, depthCm: 72 },
    'escritorio-esquina': { widthCm: 160, heightCm: 76, depthCm: 160 },
    'escritorio-altura': { widthCm: 140, heightCm: 120, depthCm: 70 },
    estante: { widthCm: 90, heightCm: 180, depthCm: 35 },
    librero: { widthCm: 100, heightCm: 200, depthCm: 30 },
    repisa: { widthCm: 120, heightCm: 30, depthCm: 20 },
    cubiera: { widthCm: 80, heightCm: 80, depthCm: 35 },
    silla: { widthCm: 55, heightCm: 90, depthCm: 60 },
    'silla-comedor': { widthCm: 48, heightCm: 92, depthCm: 55 },
    'silla-oficina': { widthCm: 65, heightCm: 115, depthCm: 65 },
    butaca: { widthCm: 85, heightCm: 95, depthCm: 90 },
    reclinable: { widthCm: 90, heightCm: 105, depthCm: 95 },
    ottomano: { widthCm: 70, heightCm: 42, depthCm: 70 },
    banco: { widthCm: 140, heightCm: 48, depthCm: 45 },
    ropero: { widthCm: 120, heightCm: 210, depthCm: 60 },
    'ropero-corredizo': { widthCm: 240, heightCm: 230, depthCm: 65 },
    vestidor: { widthCm: 300, heightCm: 240, depthCm: 60 },
    comoda: { widthCm: 100, heightCm: 85, depthCm: 50 },
    tocador: { widthCm: 120, heightCm: 78, depthCm: 45 },
    'tv-mueble': { widthCm: 180, heightCm: 55, depthCm: 45 },
    aparador: { widthCm: 160, heightCm: 85, depthCm: 45 },
    consola: { widthCm: 120, heightCm: 80, depthCm: 35 },
    zapatero: { widthCm: 80, heightCm: 100, depthCm: 35 },
    caja: { widthCm: 100, heightCm: 90, depthCm: 80 },
  };
  const fallback = defaults[shape] ?? defaults.caja;
  return {
    widthCm: product.width_cm && product.width_cm > 0 ? product.width_cm : fallback.widthCm,
    heightCm: product.height_cm && product.height_cm > 0 ? product.height_cm : fallback.heightCm,
    depthCm: product.depth_cm && product.depth_cm > 0 ? product.depth_cm : fallback.depthCm,
  };
}

export interface FurnitureBuildOptions {
  colorHex?: string | null;
  texture?: THREE.Texture | null;
  detailLevel?: 'low' | 'medium' | 'high' | 'ultra';
  showDecor?: boolean;
  upholsteryStyle?: 'plain' | 'tufted' | 'channel' | 'diamond';
  legStyle?: 'tapered' | 'turned' | 'block' | 'metal' | 'acrylic' | 'sled';
  armStyle?: 'rolled' | 'track' | 'slope' | 'english' | 'none';
  backStyle?: 'tight' | 'pillow' | 'channel' | 'camelback';
}

const DETAIL_LEVELS = {
  low: { subdivisions: 1, decor: false, tufting: false, hardware: false, stitching: false },
  medium: { subdivisions: 2, decor: true, tufting: false, hardware: true, stitching: false },
  high: { subdivisions: 3, decor: true, tufting: true, hardware: true, stitching: true },
  ultra: { subdivisions: 4, decor: true, tufting: true, hardware: true, stitching: true, bevels: true },
} as const;

function getDetailConfig(level: FurnitureBuildOptions['detailLevel'] = 'high') {
  return DETAIL_LEVELS[level ?? 'high'];
}

export function buildFurnitureGroup(
  shape: FurnitureShape3DEnhanced,
  dims: FurnitureDimensions,
  options: FurnitureBuildOptions = {}
): THREE.Group {
  const group = new THREE.Group();
  const w = dims.widthCm / 100;
  const h = dims.heightCm / 100;
  const d = dims.depthCm / 100;

  const baseColor = options.colorHex ?? '#b4532a';
  const isWoodDominant = ['mesa', 'mesa-centro', 'mesa-lateral', 'mesa-comedor', 'mesa-escritorio', 'escritorio', 'escritorio-esquina', 'escritorio-altura', 'estante', 'librero', 'repisa', 'cubiera', 'ropero', 'ropero-corredizo', 'vestidor', 'comoda', 'tocador', 'tv-mueble', 'aparador', 'consola', 'zapatero'].includes(shape);
  const woodSet = getWoodTextures(baseColor);
  const fabricSet = getFabricTextures(baseColor);

  const mainTex = options.texture ?? (isWoodDominant ? woodSet.map : fabricSet.map);
  const mainBump = options.texture ? null : isWoodDominant ? woodSet.bumpMap : fabricSet.bumpMap;

  const detail = getDetailConfig(options.detailLevel);
  const upholstery = options.upholsteryStyle ?? 'plain';
  const legStyle = options.legStyle ?? 'tapered';
  const armStyle = options.armStyle ?? 'rolled';
  const backStyle = options.backStyle ?? 'tight';

  // Materials
  const mainMat = new THREE.MeshStandardMaterial({
    color: options.texture ? '#ffffff' : '#ffffff',
    map: mainTex,
    bumpMap: mainBump,
    bumpScale: isWoodDominant ? 0.008 : 0.012,
    roughness: isWoodDominant ? 0.42 : 0.84,
    metalness: 0.04,
  });

  const accentColor = new THREE.Color(baseColor).offsetHSL(0, -0.04, -0.13);
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    bumpMap: mainBump,
    bumpScale: 0.007,
    roughness: isWoodDominant ? 0.48 : 0.86,
    metalness: 0.05,
  });

  const lightTintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor).offsetHSL(0, -0.04, 0.12),
    bumpMap: fabricSet.bumpMap,
    bumpScale: 0.008,
    roughness: isWoodDominant ? 0.45 : 0.82,
    metalness: 0.04,
  });

  const legWoodMat = new THREE.MeshStandardMaterial({ color: '#2e221b', roughness: 0.38, metalness: 0.12 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#34363a', roughness: 0.35, metalness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a36a', roughness: 0.28, metalness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.15, metalness: 0.95 });
  const fabricLightMat = new THREE.MeshStandardMaterial({ color: '#f7f3eb', map: options.texture ?? null, bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.9 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f1ece4', roughness: 0.22, metalness: 0.05 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#4e6e4d', roughness: 0.75 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.02, metalness: 0.98 });

  const addRoundedBox = (
    bw: number, bh: number, bd: number,
    x: number, y: number, z: number,
    mat: THREE.Material,
    radius = 0.018,
    rotY = 0
  ) => {
    const r = Math.min(radius, bw * 0.45, bh * 0.45, bd * 0.45);
    const geom = r > 0.002 ? new RoundedBoxGeometry(bw, bh, bd, detail.subdivisions, r) : new THREE.BoxGeometry(bw, bh, bd);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const addCylinder = (
    rTop: number, rBottom: number, ch: number,
    x: number, y: number, z: number,
    mat: THREE.Material,
    segments = 18
  ) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, ch, segments), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const addTaperedLeg = (x: number, z: number, legH: number, topR = 0.028, botR = 0.016, style = 'tapered') => {
    const ferruleH = Math.min(0.035, legH * 0.22);
    if (style === 'metal' || style === 'acrylic') {
      const legMat = style === 'metal' ? steelMat : new THREE.MeshPhysicalMaterial({ color: '#e8e8e8', roughness: 0.1, metalness: 0.3, transmission: 0.8, thickness: 0.02, transparent: true });
      addCylinder(topR, botR, legH - ferruleH, x, ferruleH + (legH - ferruleH) / 2, z, legMat);
      addCylinder(botR * 1.03, botR * 0.92, ferruleH, x, ferruleH / 2, z, brassMat);
    } else if (style === 'turned') {
      // Turned leg with decorative rings
      const segments = 4;
      const segmentH = (legH - ferruleH) / segments;
      for (let i = 0; i < segments; i++) {
        const yPos = ferruleH + i * segmentH + segmentH / 2;
        const taper = 1 - (i / segments) * 0.3;
        const rT = topR * taper;
        const rB = topR * (taper - 0.3 / segments);
        addCylinder(rT, rB, segmentH, x, yPos, z, legWoodMat, 16);
        // Decorative ring
        if (i < segments - 1) {
          addCylinder(rT * 1.15, rT * 1.15, 0.008, x, ferruleH + (i + 1) * segmentH, z, brassMat, 16);
        }
      }
      addCylinder(botR * 1.03, botR * 0.92, ferruleH, x, ferruleH / 2, z, brassMat);
    } else if (style === 'block') {
      addRoundedBox(topR * 2.2, legH - ferruleH, topR * 2.2, x, ferruleH + (legH - ferruleH) / 2, z, legWoodMat, 0.008);
      addCylinder(botR * 1.03, botR * 0.92, ferruleH, x, ferruleH / 2, z, brassMat);
    } else if (style === 'sled') {
      // Sled base - no individual legs, handled at shape level
    } else {
      // tapered (default)
      addCylinder(topR, botR, legH - ferruleH, x, ferruleH + (legH - ferruleH) / 2, z, legWoodMat);
      addCylinder(botR * 1.03, botR * 0.92, ferruleH, x, ferruleH / 2, z, brassMat);
    }
  };

  const addTufting = (baseMesh: THREE.Mesh, rows: number, cols: number, depth: number, mat: THREE.Material) => {
    if (!detail.tufting) return;
    const box = new THREE.Box3().setFromObject(baseMesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ux = (c + 0.5) / cols - 0.5;
        const uy = (r + 0.5) / rows - 0.5;
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), mat);
        btn.position.set(center.x + ux * size.x * 0.7, center.y + uy * size.y * 0.7, center.z + size.z / 2 + depth);
        btn.castShadow = true;
        group.add(btn);
      }
    }
  };

  const addStitching = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, axis: 'x' | 'y' | 'z' = 'z') => {
    if (!detail.stitching) return;
    const spacing = 0.04;
    const count = Math.floor((axis === 'x' ? w : axis === 'y' ? h : d) / spacing);
    for (let i = 1; i < count; i++) {
      const offset = (i / count - 0.5) * (axis === 'x' ? w : axis === 'y' ? h : d);
      const stitch = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.008, 6), mat);
      if (axis === 'x') stitch.position.set(x + offset, y, z + d / 2 + 0.004);
      else if (axis === 'y') stitch.position.set(x, y + offset, z + d / 2 + 0.004);
      else stitch.position.set(x, y, z + offset + d / 2 + 0.004);
      stitch.rotation.x = Math.PI / 2;
      stitch.castShadow = true;
      group.add(stitch);
    }
  };

  // ===== SOFA FAMILY =====
  if (['sofa', 'sectional', 'loveseat', 'chaise'].includes(shape)) {
    const isSectional = shape === 'sectional';
    const isLoveseat = shape === 'loveseat';

    const legH = Math.min(0.14, h * 0.16);
    const armW = isSectional ? Math.min(0.25, w * 0.09) : Math.min(0.22, w * 0.11);
    const seatH = Math.min(0.24, h * 0.28);
    const backH = Math.max(0.36, h - legH - seatH * 0.45);
    const backD = Math.min(0.22, d * 0.24);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;

    // Legs
    if (legStyle !== 'sled') {
      const legPositions = isSectional ? [
        [-lx, -lz], [lx * 0.3, -lz], [lx, -lz],
        [-lx, lz], [lx * 0.3, lz], [lx, lz]
      ] : [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]];
      legPositions.forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.028, 0.016, legStyle));
    } else {
      // Sled base
      addRoundedBox(w - 0.04, 0.06, d - 0.04, 0, 0.03, 0, legWoodMat, 0.012);
    }

    // Base frame
    addRoundedBox(w - 0.02, 0.085, d - 0.02, 0, legH + 0.042, 0, legWoodMat, 0.012);

    // Seat cushions
    const innerW = w - armW * 2;
    const cushionCount = isSectional ? 3 : isLoveseat ? 2 : 3;
    const cushionW = innerW / cushionCount - 0.014;
    const seatY = legH + 0.085 + seatH / 2;

    for (let i = 0; i < cushionCount; i++) {
      const cx = -innerW / 2 + cushionW / 2 + i * (cushionW + 0.014);
      const cushion = addRoundedBox(cushionW, seatH, d - backD - 0.03, cx, seatY, backD / 2 + 0.015, mainMat, 0.042);
      if (upholstery !== 'plain') addTufting(cushion, 2, 3, 0.01, accentMat);
      addStitching(cx, seatY, backD / 2 + 0.015, cushionW, seatH, d - backD - 0.03, accentMat);
    }

    // Back cushions
    const backCushionH = backH * 0.72;
    const backCushionD = backD * 0.72;
    for (let i = 0; i < cushionCount; i++) {
      const cx = -innerW / 2 + cushionW / 2 + i * (cushionW + 0.014);
      const backMesh = addRoundedBox(cushionW, backCushionH, backCushionD, cx, legH + 0.12 + seatH + backCushionH / 2, -d / 2 + backD + 0.03, lightTintMat, 0.045);
      backMesh.rotation.x = -0.11;
      if (backStyle === 'channel' || upholstery === 'channel') addTufting(backMesh, 1, 4, 0.008, accentMat);
      if (upholstery === 'diamond') addTufting(backMesh, 3, 3, 0.008, accentMat);
    }

    // Back frame
    addRoundedBox(w - armW * 2 + 0.02, backH, backD, 0, legH + 0.085 + backH / 2, -d / 2 + backD / 2, accentMat, 0.028);

    // Arms
    const armH = Math.min(h * 0.72, legH + seatH + 0.24);
    const leftArm = addRoundedBox(armW, armH - legH, d, -w / 2 + armW / 2, legH + (armH - legH) / 2, 0, accentMat, 0.042);
    const rightArm = addRoundedBox(armW, armH - legH, d, w / 2 - armW / 2, legH + (armH - legH) / 2, 0, accentMat, 0.042);

    if (armStyle === 'track') {
      // Straight track arms - already rectangular
    } else if (armStyle === 'slope') {
      leftArm.rotation.z = 0.08;
      rightArm.rotation.z = -0.08;
    } else if (armStyle === 'english') {
      // Lower, rolled arms
      leftArm.scale.y = 0.85;
      rightArm.scale.y = 0.85;
    }

    // Throw pillows
    if (detail.decor) {
      const pMat1 = new THREE.MeshStandardMaterial({ color: '#ede3d4', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.88 });
      const pMat2 = new THREE.MeshStandardMaterial({ color: '#d97b54', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.85 });
      const pillowY = seatY + seatH / 2 + 0.12;
      const pillowZ = -d / 2 + backD + 0.18;
      const p1 = addRoundedBox(0.3, 0.28, 0.1, -innerW / 2 + 0.18, pillowY, pillowZ, pMat1, 0.035, 0.28);
      p1.rotation.x = -0.18;
      const p2 = addRoundedBox(0.3, 0.28, 0.1, innerW / 2 - 0.18, pillowY, pillowZ, pMat2, 0.035, -0.28);
      p2.rotation.x = -0.18;

      // Throw blanket
      addRoundedBox(0.36, 0.035, d - backD + 0.04, innerW / 3, seatY + seatH / 2 + 0.015, backD / 2 + 0.02, pMat2, 0.015);
    }

    // Sectional chaise extension
    if (isSectional) {
      const chaiseW = w * 0.45;
      const chaiseD = d * 1.2;
      const chaiseX = w / 2 - chaiseW / 2;
      // Chaise seat
      addRoundedBox(chaiseW, seatH, chaiseD - backD, chaiseX, seatY, -chaiseD / 2 + backD / 2, mainMat, 0.042);
      // Chaise back
      addRoundedBox(chaiseW, backCushionH, backCushionD, chaiseX, legH + 0.12 + seatH + backCushionH / 2, -chaiseD / 2 + backD + 0.03, lightTintMat, 0.045).rotation.x = -0.11;
      // Extra leg for chaise
      addTaperedLeg(chaiseX + chaiseW / 2 - 0.09, -chaiseD / 2 + 0.09, legH, 0.028, 0.016, legStyle);
    }
  }
  // ===== MESA FAMILY =====
  else if (['mesa', 'mesa-centro', 'mesa-lateral', 'mesa-comedor', 'mesa-escritorio'].includes(shape)) {
    const isCentro = shape === 'mesa-centro';
    const isLateral = shape === 'mesa-lateral';
    const isComedor = shape === 'mesa-comedor';

    const topT = isCentro ? 0.045 : isLateral ? 0.035 : 0.055;
    const legH = isCentro ? h - topT : isLateral ? h - topT : h - topT;

    // Top
    const topMat = isWoodDominant ? mainMat : accentMat;
    addRoundedBox(w, topT, d, 0, h - topT / 2, 0, topMat, isCentro ? 0.03 : 0.018);

    // Apron
    if (!isCentro && !isLateral) {
      addRoundedBox(w - 0.14, 0.055, d - 0.14, 0, h - topT - 0.026, 0, accentMat, 0.01);
    }

    // Legs
    const lx = w / 2 - (isCentro ? 0.08 : 0.1);
    const lz = d / 2 - (isCentro ? 0.08 : 0.1);
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      const legTopR = isCentro ? 0.035 : 0.038;
      const legBotR = isCentro ? 0.02 : 0.022;
      addTaperedLeg(x!, z!, legH, legTopR, legBotR, legStyle);
    });

    // Center support for large tables
    if (isComedor && w > 1.8) {
      addTaperedLeg(0, 0, legH - 0.02, 0.03, 0.018, 'block');
    }

    // Decor for coffee/side tables
    if (detail.decor && (isCentro || isLateral)) {
      // Ceramic tray
      addCylinder(0.15, 0.135, 0.02, 0, h + 0.01, 0, ceramicMat, 24);
      // Vase
      addCylinder(0.042, 0.064, 0.16, -0.035, h + 0.1, -0.01, ceramicMat, 12);
      // Foliage
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), foliageMat);
      leaves.position.set(-0.035, h + 0.24, -0.01);
      leaves.scale.set(1, 0.8, 1);
      leaves.castShadow = true;
      group.add(leaves);
      // Brass bowl
      addCylinder(0.06, 0.042, 0.045, 0.055, h + 0.042, 0.02, brassMat, 18);

      // Books on coffee table
      if (isCentro) {
        const bookMat = new THREE.MeshStandardMaterial({ color: '#8b5a3c', roughness: 0.8 });
        addRoundedBox(0.18, 0.015, 0.24, -0.15, h + 0.03, 0.05, bookMat, 0.002);
        addRoundedBox(0.22, 0.018, 0.16, 0.1, h + 0.05, -0.08, new THREE.MeshStandardMaterial({ color: '#2d3a4a', roughness: 0.8 }), 0.002);
      }
    }

    // Dining chairs for mesa-comedor
    if (isComedor && detail.decor && w >= 1.35) {
      const chairCount = w >= 1.7 ? 3 : 2;
      const step = (w - 0.36) / (chairCount - 1);
      for (let i = 0; i < chairCount; i++) {
        const cx = -((w - 0.36) / 2) + i * step;
        [[-1, -0.14, -0.32], [1, 0.14, 0.32]].forEach(([dir, seatOffZ, backOffZ]) => {
          const zSeat = d / 2 + seatOffZ! * dir!;
          const zBack = d / 2 + backOffZ! * dir!;
          addRoundedBox(0.42, 0.055, 0.42, cx, 0.45, zSeat, accentMat, 0.02);
          addRoundedBox(0.4, 0.42, 0.048, cx, 0.69, zBack, mainMat, 0.018);
          addCylinder(0.02, 0.014, 0.43, cx - 0.17, 0.215, zSeat - 0.16 * dir!, legWoodMat, 12);
          addCylinder(0.02, 0.014, 0.43, cx + 0.17, 0.215, zSeat - 0.16 * dir!, legWoodMat, 12);
          addCylinder(0.02, 0.014, 0.43, cx - 0.17, 0.215, zBack, legWoodMat, 12);
          addCylinder(0.02, 0.014, 0.43, cx + 0.17, 0.215, zBack, legWoodMat, 12);
        });
      }
    }
  }
  // ===== ESCRITORIO FAMILY =====
  else if (['escritorio', 'escritorio-esquina', 'escritorio-altura'].includes(shape)) {
    const isEsquina = shape === 'escritorio-esquina';
    const isAltura = shape === 'escritorio-altura';

    const topT = 0.05;
    const legH = isAltura ? h - topT - 0.05 : h - topT;

    // Main top
    addRoundedBox(w, topT, d, 0, h - topT / 2, 0, mainMat, 0.016);

    // Cable management tray
    addRoundedBox(w - 0.1, 0.04, 0.035, 0, h - topT - 0.02, -d / 2 + 0.06, steelMat, 0.008);

    if (isEsquina) {
      // L-shaped return
      const returnW = w * 0.6;
      const returnD = d;
      addRoundedBox(returnW, topT, returnD, w / 2 - returnW / 2, h - topT / 2, d / 2 + returnD / 2, mainMat, 0.016);
      // Corner leg
      addTaperedLeg(w / 2 - 0.06, d / 2 + 0.06, legH, 0.038, 0.022, legStyle);
      // Return legs
      addTaperedLeg(w - 0.08, d + 0.08, legH, 0.038, 0.022, legStyle);
      addTaperedLeg(w * 0.7, d + 0.08, legH, 0.038, 0.022, legStyle);
    } else {
      // Standard legs
      const lx = w / 2 - 0.1;
      const lz = d / 2 - 0.1;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.038, 0.022, legStyle));
    }

    // Pedestal (drawers)
    const pedW = Math.min(0.42, w * 0.28);
    if (!isAltura) {
      addRoundedBox(0.045, h - topT, d - 0.08, -w / 2 + 0.06, (h - topT) / 2, 0, steelMat, 0.01);
      addRoundedBox(pedW, h - topT - 0.06, d - 0.08, w / 2 - pedW / 2 - 0.04, (h - topT - 0.06) / 2 + 0.06, 0, accentMat, 0.012);
      addRoundedBox(0.04, 0.06, d - 0.12, w / 2 - pedW / 2 - 0.04, 0.03, 0, steelMat, 0.006);

      // Drawers
      const drawerH = (h - topT - 0.12) / 3;
      for (let i = 0; i < 3; i++) {
        const dy = 0.09 + drawerH / 2 + i * drawerH;
        addRoundedBox(pedW - 0.04, drawerH - 0.016, 0.02, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.009, lightTintMat, 0.006);
        addCylinder(0.008, 0.008, 0.12, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;
        addStitching(w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.009, pedW - 0.04, drawerH - 0.016, 0.02, accentMat, 'x');
      }
    } else {
      // Height-adjustable frame
      addRoundedBox(w - 0.2, 0.08, d - 0.2, 0, topT + 0.2, 0, steelMat, 0.01);
      addCylinder(0.05, 0.03, 0.4, -w / 2 + 0.15, topT + 0.25, -d / 2 + 0.15, steelMat, 12);
      addCylinder(0.05, 0.03, 0.4, w / 2 - 0.15, topT + 0.25, -d / 2 + 0.15, steelMat, 12);
      addCylinder(0.05, 0.03, 0.4, -w / 2 + 0.15, topT + 0.25, d / 2 - 0.15, steelMat, 12);
      addCylinder(0.05, 0.03, 0.4, w / 2 - 0.15, topT + 0.25, d / 2 - 0.15, steelMat, 12);
    }

    // Desktop accessories
    if (detail.decor) {
      // Desk mat
      const matDark = new THREE.MeshStandardMaterial({ color: '#282522', roughness: 0.78 });
      addRoundedBox(0.68, 0.008, 0.34, -0.14, h + 0.004, 0.08, matDark, 0.004);
      // Keyboard
      addRoundedBox(0.32, 0.012, 0.11, -0.16, h + 0.014, 0.1, steelMat, 0.004);
      // Mouse
      addRoundedBox(0.055, 0.018, 0.09, 0.08, h + 0.014, 0.1, steelMat, 0.008);
      // Monitor
      const screenMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.18, metalness: 0.3 });
      addRoundedBox(0.56, 0.31, 0.02, -0.14, h + 0.24, -d / 2 + 0.17, screenMat, 0.008);
      addCylinder(0.018, 0.024, 0.12, -0.14, h + 0.06, -d / 2 + 0.17, steelMat, 14);
      addCylinder(0.09, 0.095, 0.012, -0.14, h + 0.006, -d / 2 + 0.17, steelMat, 18);
      // Desk lamp
      addCylinder(0.065, 0.075, 0.016, -w / 2 + 0.18, h + 0.008, -d / 2 + 0.16, steelMat, 16);
      addCylinder(0.01, 0.01, 0.32, -w / 2 + 0.18, h + 0.17, -d / 2 + 0.16, steelMat, 10);
      const shadeMat = new THREE.MeshStandardMaterial({ color: '#d4a36a', emissive: '#f5b963', emissiveIntensity: 0.28, roughness: 0.35 });
      addCylinder(0.045, 0.085, 0.1, -w / 2 + 0.23, h + 0.34, -d / 2 + 0.2, shadeMat, 18);
      // Ceramic pen cup
      addCylinder(0.036, 0.032, 0.095, 0.28, h + 0.048, -d / 2 + 0.18, ceramicMat, 16);
      // Plant
      const plant = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), foliageMat);
      plant.position.set(0.28, h + 0.18, -d / 2 + 0.18);
      plant.scale.set(1, 1.2, 1);
      plant.castShadow = true;
      group.add(plant);
    }
  }
  // ===== CAMA FAMILY =====
  else if (['cama', 'cama-matrimonial', 'cama-individual', 'cama-litera', 'cama-nido'].includes(shape)) {
    const isMatrimonial = shape === 'cama-matrimonial';
    const isLitera = shape === 'cama-litera';
    const isNido = shape === 'cama-nido';

    const legH = 0.12;
    const baseH = 0.22;
    const matH = 0.24;
    const headT = isMatrimonial ? 0.12 : 0.1;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;

    if (isLitera) {
      // Bunk bed - two beds stacked
      const bedH = (h - 0.3) / 2;
      // Lower bed
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.032, 0.02, legStyle));
      addRoundedBox(w, baseH, d - headT, 0, legH + baseH / 2, headT / 2, accentMat, 0.022);
      addRoundedBox(w, bedH, headT, 0, legH + baseH + bedH / 2, -d / 2 + headT / 2, mainMat, 0.025);
      const matY = legH + baseH + matH / 2;
      addRoundedBox(w - 0.06, matH, d - headT - 0.06, 0, matY, headT / 2, fabricLightMat, 0.045);
      // Guard rail
      addRoundedBox(w - 0.1, 0.35, 0.03, 0, legH + baseH + bedH - 0.1, -d / 2 + headT + 0.02, steelMat, 0.008);
      // Ladder
      addCylinder(0.025, 0.025, bedH + baseH, -w / 2 + 0.2, legH + baseH + bedH / 2, -d / 2 + headT + 0.1, steelMat, 8);

      // Upper bed
      const upperBase = legH + baseH + bedH;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z! + 0.02, legH, 0.028, 0.018, legStyle));
      addRoundedBox(w, baseH, d - headT, 0, upperBase + baseH / 2, headT / 2, accentMat, 0.022);
      addRoundedBox(w, bedH, headT, 0, upperBase + baseH + bedH / 2, -d / 2 + headT / 2, mainMat, 0.025);
      const upperMatY = upperBase + baseH + matH / 2;
      addRoundedBox(w - 0.06, matH, d - headT - 0.06, 0, upperMatY, headT / 2, fabricLightMat, 0.045);
      // Full guard rail
      addRoundedBox(w - 0.1, 0.35, 0.03, 0, upperBase + baseH + bedH - 0.1, -d / 2 + headT + 0.02, steelMat, 0.008);
      addRoundedBox(w - 0.1, 0.35, 0.03, 0, upperBase + baseH + bedH - 0.1, d / 2 - 0.02, steelMat, 0.008);
    } else {
      // Standard bed
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.032, 0.02, legStyle));

      // Base frame
      addRoundedBox(w, baseH, d - headT, 0, legH + baseH / 2, headT / 2, accentMat, 0.022);

      // Headboard
      addRoundedBox(w, h, headT, 0, h / 2, -d / 2 + headT / 2, mainMat, 0.025);

      // Headboard details
      if (backStyle === 'channel' || upholstery === 'channel') {
        const channels = 5;
        const panelW = (w - 0.18) / channels;
        for (let i = 0; i < channels; i++) {
          const px = -w / 2 + 0.09 + panelW * (i + 0.5);
          addRoundedBox(panelW - 0.014, h * 0.7, 0.028, px, h * 0.65, -d / 2 + headT + 0.012, lightTintMat, 0.012);
        }
      } else if (upholstery === 'diamond') {
        const rows = 4, cols = 5;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = -w / 2 + 0.1 + (c + 0.5) * (w - 0.2) / cols;
            const py = h * 0.3 + (r + 0.5) * (h * 0.5) / rows;
            const btn = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), accentMat);
            btn.position.set(px, py, -d / 2 + headT + 0.02);
            btn.castShadow = true;
            group.add(btn);
          }
        }
      } else {
        // Plain vertical fluting
        const channels = isMatrimonial ? 6 : 4;
        const panelW = (w - 0.18) / channels;
        for (let i = 0; i < channels; i++) {
          const px = -w / 2 + 0.09 + panelW * (i + 0.5);
          addRoundedBox(panelW - 0.014, h * 0.56, 0.028, px, h * 0.68, -d / 2 + headT + 0.012, lightTintMat, 0.012);
        }
      }

      // Mattress
      const matY = legH + baseH + matH / 2;
      addRoundedBox(w - 0.06, matH, d - headT - 0.06, 0, matY, headT / 2, fabricLightMat, 0.045);

      // Duvet
      const duvetMat = new THREE.MeshStandardMaterial({ color: '#e9e1d5', bumpMap: fabricSet.bumpMap, bumpScale: 0.012, roughness: 0.9 });
      addRoundedBox(w - 0.02, matH * 0.52, (d - headT) * 0.62, 0, matY + matH * 0.28, d * 0.12, duvetMat, 0.035);
      // Foot throw
      const runnerMat = new THREE.MeshStandardMaterial({ color: '#c87e52', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.85 });
      addRoundedBox(w + 0.01, 0.045, (d - headT) * 0.24, 0, matY + matH * 0.56, d * 0.28, runnerMat, 0.02);

      // Pillows
      const pillowW = isMatrimonial ? (w - 0.28) / 2 : (w - 0.18) / 1;
      const pShamMat = new THREE.MeshStandardMaterial({ color: accentColor, bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.86 });
      const pillowY = legH + baseH + matH + 0.065;
      if (isMatrimonial) {
        addRoundedBox(pillowW, 0.13, 0.36, -w / 4, pillowY, -d / 2 + headT + 0.24, fabricLightMat, 0.045);
        addRoundedBox(pillowW, 0.13, 0.36, w / 4, pillowY, -d / 2 + headT + 0.24, fabricLightMat, 0.045);
        addRoundedBox(pillowW * 0.82, 0.11, 0.24, -w / 4, pillowY + 0.03, -d / 2 + headT + 0.44, pShamMat, 0.04);
        addRoundedBox(pillowW * 0.82, 0.11, 0.24, w / 4, pillowY + 0.03, -d / 2 + headT + 0.44, pShamMat, 0.04);
      } else {
        addRoundedBox(pillowW, 0.13, 0.36, 0, pillowY, -d / 2 + headT + 0.24, fabricLightMat, 0.045);
        addRoundedBox(pillowW * 0.82, 0.11, 0.24, 0, pillowY + 0.03, -d / 2 + headT + 0.44, pShamMat, 0.04);
      }

      // Nido (trundle)
      if (isNido) {
        const trundleH = 0.25;
        addRoundedBox(w - 0.1, trundleH, d - 0.2, 0, legH + trundleH / 2, 0, accentMat, 0.02);
        addRoundedBox(w - 0.12, 0.15, d - 0.22, 0, legH + trundleH + 0.075, 0, fabricLightMat, 0.03);
        // Wheels
        [[-lx + 0.05, -lz + 0.05], [lx - 0.05, -lz + 0.05], [-lx + 0.05, lz - 0.05], [lx - 0.05, lz - 0.05]].forEach(([x, z]) => {
          addCylinder(0.035, 0.035, 0.04, x!, 0.02, z!, chromeMat, 12);
        });
      }
    }
  }
  // ===== ESTANTE / LIBRERO / REPISA / CUBIERA =====
  else if (['estante', 'librero', 'repisa', 'cubiera'].includes(shape)) {
    const isLibrero = shape === 'librero';
    const isRepisa = shape === 'repisa';
    const isCubiera = shape === 'cubiera';

    if (isRepisa) {
      // Floating shelf
      addRoundedBox(w, 0.04, d, 0, h / 2, 0, mainMat, 0.01);
      // Hidden bracket
      addRoundedBox(0.04, h * 0.8, 0.04, 0, 0, -d / 2 + 0.02, steelMat, 0.006);
      addRoundedBox(0.04, h * 0.8, 0.04, 0, 0, d / 2 - 0.02, steelMat, 0.006);
      // Decor
      if (detail.decor) {
        addCylinder(0.05, 0.068, 0.18, -w / 3, h / 2 + 0.11, 0, ceramicMat, 18);
        const plant = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), foliageMat);
        plant.position.set(-w / 3, h / 2 + 0.24, 0);
        plant.castShadow = true;
        group.add(plant);
        addRoundedBox(0.15, 0.2, 0.1, w / 3, h / 2 + 0.12, 0, new THREE.MeshStandardMaterial({ color: '#3b2e26', roughness: 0.8 }), 0.005);
      }
    } else if (isCubiera) {
      // Cubby unit
      const cols = Math.max(2, Math.floor(w / 0.35));
      const rows = Math.max(2, Math.floor(h / 0.35));
      const cellW = w / cols;
      const cellH = h / rows;
      // Frame
      addRoundedBox(w, 0.03, d, 0, h / 2, 0, mainMat, 0.008);
      addRoundedBox(0.03, h, d, -w / 2 + 0.015, 0, 0, mainMat, 0.008);
      addRoundedBox(0.03, h, d, w / 2 - 0.015, 0, 0, mainMat, 0.008);
      // Dividers
      for (let c = 1; c < cols; c++) {
        const x = -w / 2 + c * cellW;
        addRoundedBox(0.02, h - 0.06, d - 0.02, x, 0, 0, mainMat, 0.005);
      }
      for (let r = 1; r < rows; r++) {
        const y = -h / 2 + r * cellH;
        addRoundedBox(w - 0.06, 0.02, d - 0.02, 0, y, 0, mainMat, 0.005);
      }
      // Baskets in some cells
      if (detail.decor) {
        const basketMat = new THREE.MeshStandardMaterial({ color: '#9c7c5b', bumpMap: fabricSet.bumpMap, bumpScale: 0.015, roughness: 0.9 });
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if ((r + c) % 3 === 0) {
              const x = -w / 2 + c * cellW + cellW / 2;
              const y = -h / 2 + r * cellH + cellH / 2;
              addRoundedBox(cellW * 0.8, cellH * 0.8, d * 0.9, x, y, 0, basketMat, 0.012);
            }
          }
        }
      }
    } else {
      // Standard shelving / bookcase
      const lx = w / 2 - 0.025;
      const lz = d / 2 - 0.025;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
        addRoundedBox(0.038, h, 0.038, x!, h / 2, z!, isLibrero ? steelMat : mainMat, 0.006);
      });

      // Back cross-braces
      const diagLen = Math.hypot(w - 0.06, h * 0.55);
      const angle = Math.atan2(h * 0.55, w - 0.06);
      addRoundedBox(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steelMat, 0.004).rotation.z = angle;
      addRoundedBox(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steelMat, 0.004).rotation.z = -angle;

      const shelfCount = isLibrero ? 6 : 5;
      for (let i = 0; i < shelfCount; i++) {
        const y = 0.08 + (i * (h - 0.14)) / (shelfCount - 1);
        addRoundedBox(w - 0.02, 0.036, d - 0.02, 0, y, 0, mainMat, 0.008);
        if (detail.decor) {
          if (i % 2 === 0) {
            // Books
            const bookColors = ['#b4532a', '#3b6e8c', '#d99038', '#5a4a78', '#2d5a3d'];
            bookColors.forEach((col, bi) => {
              const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
              addRoundedBox(0.052, 0.21 + (bi % 2) * 0.03, d * 0.58, -w / 4 + bi * 0.058, y + 0.13, 0, bMat, 0.005);
            });
          } else if (i === 1) {
            // Vase + plant
            addCylinder(0.05, 0.068, 0.18, w / 4, y + 0.11, 0, ceramicMat, 18);
            const plant = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), foliageMat);
            plant.position.set(w / 4, y + 0.24, 0);
            plant.castShadow = true;
            group.add(plant);
          } else if (i === 3) {
            // Basket
            const basketMat = new THREE.MeshStandardMaterial({ color: '#9c7c5b', bumpMap: fabricSet.bumpMap, bumpScale: 0.015, roughness: 0.9 });
            addRoundedBox(w * 0.34, 0.19, d * 0.76, -w / 5, y + 0.11, 0, basketMat, 0.012);
          }
        }
      }

      // Crown molding for librero
      if (isLibrero) {
        addRoundedBox(w + 0.04, 0.04, d + 0.02, 0, h - 0.02, 0, accentMat, 0.01);
      }
    }
  }
  // ===== ROPERO FAMILY =====
  else if (['ropero', 'ropero-corredizo', 'vestidor', 'comoda', 'tocador', 'zapatero'].includes(shape)) {
    const isCorredizo = shape === 'ropero-corredizo';
    const isVestidor = shape === 'vestidor';
    const isComoda = shape === 'comoda';
    const isTocador = shape === 'tocador';
    const isZapatero = shape === 'zapatero';

    if (isComoda) {
      // Dresser / chest of drawers
      addRoundedBox(w, 0.06, d, 0, 0.03, 0, legWoodMat, 0.01);
      addRoundedBox(w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0, mainMat, 0.015);
      addRoundedBox(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);

      const drawerRows = 3;
      const drawerCols = w > 1.0 ? 2 : 1;
      const drawerW = (w - 0.1) / drawerCols;
      const drawerH = (h - 0.18) / drawerRows;

      for (let r = 0; r < drawerRows; r++) {
        for (let c = 0; c < drawerCols; c++) {
          const dx = -w / 2 + 0.05 + c * drawerW + drawerW / 2;
          const dy = 0.12 + r * drawerH + drawerH / 2;
          addRoundedBox(drawerW - 0.02, drawerH - 0.02, 0.02, dx, dy, (d - 0.08) / 2 + 0.009, lightTintMat, 0.006);
          addCylinder(0.008, 0.008, 0.12, dx, dy, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;
          addStitching(dx, dy, (d - 0.08) / 2 + 0.009, drawerW - 0.02, drawerH - 0.02, 0.02, accentMat, 'x');
        }
      }

      // Mirror on top
      if (detail.decor) {
        addRoundedBox(w * 0.8, 0.6, 0.03, 0, h + 0.3, -d / 2 + 0.05, mirrorMat, 0.008);
        addCylinder(0.06, 0.075, 0.016, -w / 3, h + 0.008, -d / 2 + 0.16, steelMat, 16);
        addCylinder(0.01, 0.01, 0.32, -w / 3, h + 0.17, -d / 2 + 0.16, steelMat, 10);
        const shadeMat = new THREE.MeshStandardMaterial({ color: '#d4a36a', emissive: '#f5b963', emissiveIntensity: 0.28, roughness: 0.35 });
        addCylinder(0.045, 0.085, 0.1, -w / 3 + 0.05, h + 0.34, -d / 2 + 0.2, shadeMat, 18);
      }
    } else if (isTocador) {
      // Vanity
      addRoundedBox(w, 0.06, d, 0, 0.03, 0, legWoodMat, 0.01);
      addRoundedBox(w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0, mainMat, 0.015);
      addRoundedBox(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);

      // Center drawer
      addRoundedBox(0.5, 0.12, d - 0.1, 0, 0.15, 0, lightTintMat, 0.01);
      addCylinder(0.008, 0.008, 0.12, 0, 0.15, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;

      // Mirror
      addRoundedBox(w * 0.7, 0.65, 0.04, 0, h + 0.35, -d / 2 + 0.05, mirrorMat, 0.008);
      // Mirror frame
      addRoundedBox(w * 0.72, 0.67, 0.05, 0, h + 0.35, -d / 2 + 0.055, accentMat, 0.01);

      // Side drawers
      for (const side of [-1, 1]) {
        addRoundedBox(0.3, h - 0.2, d - 0.1, side * (w / 2 - 0.15), (h - 0.1) / 2, 0, accentMat, 0.012);
        for (let i = 0; i < 3; i++) {
          const dy = 0.15 + i * (h - 0.3) / 3;
          addRoundedBox(0.28, 0.18, 0.02, side * (w / 2 - 0.15), dy, (d - 0.08) / 2 + 0.009, lightTintMat, 0.006);
          addCylinder(0.008, 0.008, 0.12, side * (w / 2 - 0.15), dy, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;
        }
      }

      // Stool
      if (detail.decor) {
        addRoundedBox(0.45, 0.04, 0.35, 0, 0.48, d / 2 + 0.25, fabricLightMat, 0.02);
        [[-0.18, 0.12], [0.18, 0.12], [-0.18, -0.12], [0.18, -0.12]].forEach(([x, z]) => addTaperedLeg(x!, z!, 0.45, 0.025, 0.015, 'turned'));
      }
    } else if (isZapatero) {
      // Shoe cabinet
      addRoundedBox(w, h, d, 0, h / 2, 0, mainMat, 0.015);
      addRoundedBox(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);
      addRoundedBox(w * 0.95, 0.06, d * 0.92, 0, 0.03, 0, legWoodMat, 0.01);

      const doorH = (h - 0.1) / 2;
      // Flip-down doors
      for (let i = 0; i < 2; i++) {
        const dy = 0.05 + i * (doorH + 0.02) + doorH / 2;
        addRoundedBox(w * 0.9, doorH, 0.025, 0, dy, d / 2 + 0.01, lightTintMat, 0.01);
        // Handle
        addRoundedBox(0.2, 0.015, 0.02, 0, dy + doorH / 2 - 0.03, d / 2 + 0.035, brassMat, 0.005);
      }
      // Ventilation slots
      for (let i = 0; i < 3; i++) {
        addRoundedBox(w * 0.6, 0.008, 0.008, 0, 0.1 + i * 0.15, d / 2 - 0.01, new THREE.MeshStandardMaterial({ color: '#1a1a1a' }), 0.004);
      }
    } else if (isCorredizo || isVestidor) {
      // Sliding door wardrobe / walk-in
      const totalW = isVestidor ? w : w;
      addRoundedBox(totalW, h - 0.08, d, 0, (h - 0.08) / 2 + 0.06, 0, mainMat, 0.015);
      addRoundedBox(totalW + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);
      addRoundedBox(totalW * 0.95, 0.06, d * 0.92, 0, 0.03, 0, legWoodMat, 0.01);

      const doorCount = isVestidor ? 4 : 2;
      const doorW = totalW / doorCount - 0.055;
      for (let i = 0; i < doorCount; i++) {
        const dx = -totalW / 2 + doorW / 2 + i * (doorW + 0.055);
        addRoundedBox(doorW, h - 0.24, 0.024, dx, h / 2, d / 2 + 0.008, lightTintMat, 0.01);
        // Handle
        addCylinder(0.011, 0.011, 0.28, dx - 0.055, h / 2, d / 2 + 0.032, brassMat, 12);
        addCylinder(0.011, 0.011, 0.28, dx + 0.055, h / 2, d / 2 + 0.032, brassMat, 12);
      }

      // Internal rods
      for (let i = 0; i < doorCount; i++) {
        const dx = -totalW / 2 + doorW / 2 + i * (doorW + 0.055);
        addCylinder(0.015, 0.015, d * 0.7, dx, h * 0.75, 0, chromeMat, 12);
      }

      // Top shelf
      addRoundedBox(totalW - 0.1, 0.03, d - 0.1, 0, h - 0.15, 0, mainMat, 0.008);
    } else {
      // Standard wardrobe
      addRoundedBox(w, h - 0.08, d, 0, (h - 0.08) / 2 + 0.06, 0, mainMat, 0.015);
      addRoundedBox(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);
      addRoundedBox(w * 0.95, 0.06, d * 0.92, 0, 0.03, 0, legWoodMat, 0.01);

      const doorW = w / 2 - 0.055;
      addRoundedBox(doorW, h - 0.24, 0.024, -w / 4, h / 2, d / 2 + 0.008, lightTintMat, 0.01);
      addRoundedBox(doorW, h - 0.24, 0.024, w / 4, h / 2, d / 2 + 0.008, lightTintMat, 0.01);
      addRoundedBox(0.014, h - 0.16, 0.024, 0, h / 2, d / 2 + 0.012, legWoodMat, 0.004);
      addCylinder(0.011, 0.011, 0.28, -0.055, h / 2, d / 2 + 0.032, brassMat, 12);
      addCylinder(0.011, 0.011, 0.28, 0.055, h / 2, d / 2 + 0.032, brassMat, 12);

      // Internal rod
      addCylinder(0.015, 0.015, d * 0.7, -w / 4, h * 0.75, 0, chromeMat, 12);
      addCylinder(0.015, 0.015, d * 0.7, w / 4, h * 0.75, 0, chromeMat, 12);
      // Top shelf
      addRoundedBox(w - 0.1, 0.03, d - 0.1, 0, h - 0.15, 0, mainMat, 0.008);
    }
  }
  // ===== SILLA FAMILY =====
  else if (['silla', 'silla-comedor', 'silla-oficina', 'butaca', 'reclinable', 'ottomano', 'banco'].includes(shape)) {
    const isComedor = shape === 'silla-comedor';
    const isOficina = shape === 'silla-oficina';
    const isButaca = shape === 'butaca';
    const isReclinable = shape === 'reclinable';
    const isOttomano = shape === 'ottomano';
    const isBanco = shape === 'banco';

    if (isOttomano) {
      // Ottoman / pouf
      const legH = 0.08;
      const lx = w / 2 - 0.06;
      const lz = d / 2 - 0.06;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.025, 0.015, legStyle));
      addRoundedBox(w - 0.04, 0.06, d - 0.04, 0, legH + 0.03, 0, legWoodMat, 0.01);
      const top = addRoundedBox(w * 0.9, h - legH - 0.06, d * 0.9, 0, legH + 0.03 + (h - legH - 0.06) / 2, 0, mainMat, 0.05);
      if (upholstery === 'tufted') addTufting(top, 3, 3, 0.015, accentMat);
      if (upholstery === 'diamond') addTufting(top, 4, 4, 0.015, accentMat);
      addStitching(0, legH + 0.03 + (h - legH - 0.06) / 2, 0, w * 0.9, h - legH - 0.06, d * 0.9, accentMat, 'x');
      addStitching(0, legH + 0.03 + (h - legH - 0.06) / 2, 0, w * 0.9, h - legH - 0.06, d * 0.9, accentMat, 'z');
      return group;
    }

    if (isBanco) {
      // Bench
      const legH = 0.12;
      const lx = w / 2 - 0.08;
      const lz = d / 2 - 0.08;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.03, 0.018, legStyle));
      const seat = addRoundedBox(w - 0.04, 0.08, d - 0.04, 0, legH + 0.04, 0, mainMat, 0.02);
      if (upholstery !== 'plain') addTufting(seat, 1, Math.floor(w / 0.3), 0.01, accentMat);
      return group;
    }

    if (isOficina) {
      // Office chair
      const baseR = 0.35;
      // 5-star base
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const x = Math.cos(angle) * baseR;
        const z = Math.sin(angle) * baseR;
        addCylinder(0.025, 0.02, 0.08, x, 0.04, z, steelMat, 10);
        // Wheel
        addCylinder(0.035, 0.035, 0.04, x, 0.005, z, new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.8 }), 12);
      }
      // Gas lift
      addCylinder(0.05, 0.04, 0.45, 0, 0.28, 0, chromeMat, 12);
      // Seat mechanism
      addRoundedBox(0.3, 0.06, 0.3, 0, 0.52, 0, steelMat, 0.01);
      // Seat
      addRoundedBox(w * 0.8, 0.08, d * 0.8, 0, 0.58, 0.02, mainMat, 0.03);
      // Backrest
      const back = addRoundedBox(w * 0.7, h - 0.65, d * 0.3, 0, 0.58 + (h - 0.65) / 2, -d * 0.35, lightTintMat, 0.03);
      back.rotation.x = -0.15;
      // Lumbar support
      const lumbar = addCylinder(0.06, 0.06, w * 0.5, 0, 0.65, -d * 0.25, new THREE.MeshStandardMaterial({ color: '#2a2a2a', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.8 }), 12);
      lumbar.rotation.z = Math.PI / 2;
      // Armrests
      addRoundedBox(0.08, 0.25, 0.35, -w * 0.4, 0.65, 0, new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.7 }), 0.02);
      addRoundedBox(0.08, 0.25, 0.35, w * 0.4, 0.65, 0, new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.7 }), 0.02);
      // Headrest
      if (h > 1.0) {
        addRoundedBox(w * 0.5, 0.15, 0.15, 0, h - 0.08, -d * 0.35, lightTintMat, 0.02);
      }
      return group;
    }

    if (isReclinable) {
      // Recliner
      const legH = 0.1;
      const lx = w / 2 - 0.08;
      const lz = d / 2 - 0.08;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.028, 0.016, legStyle));
      addRoundedBox(w - 0.04, 0.08, d - 0.04, 0, legH + 0.04, 0, legWoodMat, 0.01);

      const seatH = 0.22;
      const seat = addRoundedBox(w * 0.8, seatH, d * 0.85, 0, legH + 0.04 + seatH / 2, 0.02, mainMat, 0.04);
      if (upholstery !== 'plain') addTufting(seat, 2, 2, 0.012, accentMat);

      const backH = h - legH - seatH - 0.05;
      const back = addRoundedBox(w * 0.8, backH, d * 0.35, 0, legH + 0.04 + seatH + backH / 2, -d * 0.3, lightTintMat, 0.04);
      back.rotation.x = -0.12;
      if (backStyle === 'pillow') {
        addRoundedBox(w * 0.6, 0.18, 0.12, 0, legH + 0.04 + seatH + backH * 0.3, -d * 0.38, lightTintMat, 0.05).rotation.x = -0.1;
      }

      // Footrest (extended)
      addRoundedBox(w * 0.7, 0.12, 0.45, 0, legH + 0.06, d * 0.55, mainMat, 0.04);
      // Lever
      addCylinder(0.01, 0.01, 0.15, w / 2 - 0.08, legH + 0.04 + seatH / 2, 0, steelMat, 8).rotation.z = -0.5;
      return group;
    }

    if (isButaca) {
      // Armchair
      const legH = 0.15;
      const lx = w / 2 - 0.08;
      const lz = d / 2 - 0.08;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.03, 0.018, legStyle));
      addRoundedBox(w - 0.04, 0.075, d - 0.04, 0, legH + 0.038, 0, legWoodMat, 0.012);

      const seatH = 0.26;
      const seat = addRoundedBox(w * 0.72, seatH, d * 0.78, 0, legH + 0.075 + seatH / 2, 0.04, mainMat, 0.042);
      if (upholstery !== 'plain') addTufting(seat, 2, 2, 0.012, accentMat);

      const back = addRoundedBox(w * 0.72, h - legH - seatH * 0.45, d * 0.25, 0, legH + 0.1 + (h - legH - 0.1) / 2, -d / 2 + d * 0.16, lightTintMat, 0.042);
      back.rotation.x = -0.1;
      if (backStyle === 'pillow') {
        addRoundedBox(w * 0.6, 0.2, 0.14, 0, legH + 0.08 + seatH + 0.1, -d * 0.35, lightTintMat, 0.05).rotation.x = -0.1;
      }

      // Arms
      addRoundedBox(w * 0.16, seatH + 0.2, d * 0.88, -w / 2 + w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, accentMat, 0.035);
      addRoundedBox(w * 0.16, seatH + 0.2, d * 0.88, w / 2 - w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, accentMat, 0.035);

      // Lumbar cushion
      const lumbarMat = new THREE.MeshStandardMaterial({ color: '#ede3d4', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.88 });
      const bolster = addCylinder(0.068, 0.068, w * 0.56, 0, legH + 0.08 + seatH + 0.07, -d / 2 + d * 0.34, lumbarMat, 16);
      bolster.rotation.z = Math.PI / 2;
      return group;
    }

    // Standard dining/side chair
    const legH = isComedor ? 0.15 : 0.14;
    const seatH = 0.06;
    const lx = w / 2 - 0.06;
    const lz = d / 2 - 0.06;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.025, 0.014, legStyle));

    // Seat frame
    addRoundedBox(w - 0.04, 0.03, d - 0.04, 0, legH + 0.015, 0, legWoodMat, 0.008);

    // Upholstered seat
    const seat = addRoundedBox(w * 0.85, seatH, d * 0.8, 0, legH + 0.045, 0.02, mainMat, 0.02);
    if (upholstery !== 'plain') addTufting(seat, 1, 2, 0.008, accentMat);

    // Backrest
    const backH = h - legH - seatH - 0.05;
    const back = addRoundedBox(w * 0.7, backH, d * 0.18, 0, legH + 0.06 + backH / 2, -d / 2 + d * 0.12, lightTintMat, 0.02);
    back.rotation.x = -0.08;
    if (isComedor) {
      // Slats or solid
      if (detail.decor) {
        const slatCount = 3;
        for (let i = 0; i < slatCount; i++) {
          const sy = legH + 0.06 + (i + 0.5) * backH / slatCount;
          addRoundedBox(w * 0.6, 0.012, 0.02, 0, sy, -d / 2 + d * 0.1, accentMat, 0.004);
        }
      }
    }

    // Stretchers
    addCylinder(0.018, 0.018, w - 0.16, 0, legH * 0.5, -d / 2 + 0.08, legWoodMat, 8).rotation.z = Math.PI / 2;
    addCylinder(0.018, 0.018, w - 0.16, 0, legH * 0.5, d / 2 - 0.08, legWoodMat, 8).rotation.z = Math.PI / 2;
    addCylinder(0.018, 0.018, d - 0.16, -w / 2 + 0.08, legH * 0.5, 0, legWoodMat, 8);
    addCylinder(0.018, 0.018, d - 0.16, w / 2 - 0.08, legH * 0.5, 0, legWoodMat, 8);
  }
  // ===== TV MUEBLE / APARADOR / CONSOLA =====
  else if (['tv-mueble', 'aparador', 'consola'].includes(shape)) {
    const isAparador = shape === 'aparador';
    const isConsola = shape === 'consola';

    const legH = isConsola ? 0.18 : 0.12;
    const topT = 0.04;
    const bodyH = h - legH - topT;

    // Top
    addRoundedBox(w, topT, d, 0, h - topT / 2, 0, mainMat, 0.015);

    // Body
    addRoundedBox(w - 0.04, bodyH, d - 0.04, 0, legH + bodyH / 2, 0, accentMat, 0.012);

    // Legs
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.03, 0.018, legStyle));

    // Doors / Drawers
    if (isAparador || isConsola) {
      const doorW = (w - 0.1) / (isAparador ? 4 : 2);
      const doorH = bodyH - 0.06;
      for (let i = 0; i < (isAparador ? 4 : 2); i++) {
        const dx = -w / 2 + 0.05 + i * doorW + doorW / 2;
        addRoundedBox(doorW - 0.01, doorH, 0.022, dx, legH + doorH / 2 + 0.03, (d - 0.04) / 2 + 0.008, lightTintMat, 0.008);
        addCylinder(0.008, 0.008, 0.1, dx, legH + doorH / 2 + 0.03, (d - 0.04) / 2 + 0.025, brassMat, 10).rotation.z = Math.PI / 2;
      }
    } else {
      // TV unit - open center, drawers sides
      const centerW = w * 0.5;
      const sideW = (w - centerW) / 2;
      // Open center
      addRoundedBox(centerW - 0.02, bodyH - 0.06, d - 0.1, 0, legH + (bodyH - 0.06) / 2 + 0.03, -0.02, new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 }), 0.008);
      // Cable hole
      addCylinder(0.03, 0.03, topT + 0.02, 0, h - topT / 2, -d / 2 + 0.08, new THREE.MeshStandardMaterial({ color: '#1a1a1a' }), 16);

      // Side drawers
      for (const side of [-1, 1]) {
        const dx = side * (centerW / 2 + sideW / 2);
        for (let i = 0; i < 2; i++) {
          const dy = legH + 0.05 + i * (bodyH - 0.1) / 2 + (bodyH - 0.1) / 4;
          addRoundedBox(sideW - 0.04, (bodyH - 0.1) / 2 - 0.02, 0.02, dx, dy, (d - 0.08) / 2 + 0.009, lightTintMat, 0.006);
          addCylinder(0.008, 0.008, 0.12, dx, dy, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;
        }
      }
    }

    // Decor on top
    if (detail.decor) {
      // TV
      const screenMat = new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 0.1, metalness: 0.2 });
      addRoundedBox(w * 0.7, w * 0.7 * 0.56, 0.025, 0, h + w * 0.7 * 0.56 / 2 + 0.02, -0.05, screenMat, 0.005);
      addRoundedBox(w * 0.72, 0.04, 0.18, 0, h + 0.02, -0.05, accentMat, 0.008);
      // Soundbar
      addRoundedBox(w * 0.5, 0.04, 0.08, 0, h + 0.01, 0.08, new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.3 }), 0.005);
      // Decor items
      addCylinder(0.05, 0.068, 0.18, -w / 3, h + 0.11, -0.05, ceramicMat, 18);
      const plant = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), foliageMat);
      plant.position.set(-w / 3, h + 0.24, -0.05);
      plant.castShadow = true;
      group.add(plant);
    }
  }
  // ===== DEFAULT CUBE =====
  else {
    // Detailed modular cube / ottoman
    addRoundedBox(w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0, mainMat, 0.03);
    addRoundedBox(w * 0.92, 0.06, d * 0.92, 0, 0.03, 0, legWoodMat, 0.01);
    addCylinder(0.01, 0.01, w * 0.32, 0, h * 0.72, d / 2 + 0.018, brassMat, 12).rotation.z = Math.PI / 2;
  }

  return group;
}

function makeTextSprite(text: string, color = '#1c1a18', bg = '#ffffff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#b4532a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 40px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.72, 0.18, 1);
  return sprite;
}

export function buildDimensionOverlay(dims: FurnitureDimensions): THREE.Group {
  const group = new THREE.Group();
  const w = dims.widthCm / 100;
  const h = dims.heightCm / 100;
  const d = dims.depthCm / 100;
  const offset = 0.24;

  const lineMat = new THREE.LineBasicMaterial({ color: '#b4532a' });

  const addDimensionLine = (start: THREE.Vector3, end: THREE.Vector3, label: string, labelOffset: THREE.Vector3) => {
    const geom = new THREE.BufferGeometry().setFromPoints([start, end]);
    group.add(new THREE.Line(geom, lineMat));

    const dir = new THREE.Vector3().subVectors(end, start).normalize();
    const perp = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0.05, 0, 0) : new THREE.Vector3(0, 0.05, 0);

    const tick1 = new THREE.BufferGeometry().setFromPoints([
      start.clone().sub(perp),
      start.clone().add(perp),
    ]);
    const tick2 = new THREE.BufferGeometry().setFromPoints([
      end.clone().sub(perp),
      end.clone().add(perp),
    ]);
    group.add(new THREE.Line(tick1, lineMat));
    group.add(new THREE.Line(tick2, lineMat));

    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5).add(labelOffset);
    const sprite = makeTextSprite(label);
    sprite.position.copy(mid);
    group.add(sprite);
  };

  addDimensionLine(
    new THREE.Vector3(-w / 2, 0.03, d / 2 + offset),
    new THREE.Vector3(w / 2, 0.03, d / 2 + offset),
    `Ancho: ${dims.widthCm} cm`,
    new THREE.Vector3(0, 0.14, 0)
  );

  addDimensionLine(
    new THREE.Vector3(w / 2 + offset, 0, -d / 2),
    new THREE.Vector3(w / 2 + offset, h, -d / 2),
    `Alto: ${dims.heightCm} cm`,
    new THREE.Vector3(0.45, 0, 0)
  );

  addDimensionLine(
    new THREE.Vector3(w / 2 + offset, 0.03, -d / 2),
    new THREE.Vector3(w / 2 + offset, 0.03, d / 2),
    `Fondo: ${dims.depthCm} cm`,
    new THREE.Vector3(0.45, 0.14, 0)
  );

  return group;
}

export function buildHumanScaleFigure(): THREE.Group {
  const fig = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#6b7280',
    transparent: true,
    opacity: 0.42,
    roughness: 0.75,
  });
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.85, 16), mat);
  legs.position.y = 0.425;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.62, 16), mat);
  torso.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), mat);
  head.position.y = 1.64;
  fig.add(legs, torso, head);
  const label = makeTextSprite('Ref. 175 cm', '#404040', '#f5f5f5');
  label.position.set(0, 1.94, 0);
  label.scale.set(0.58, 0.15, 1);
  fig.add(label);
  return fig;
}

export function buildExplodedView(
  shape: FurnitureShape3DEnhanced,
  dims: FurnitureDimensions,
  options: FurnitureBuildOptions = {}
): THREE.Group {
  const group = new THREE.Group();
  const mainGroup = buildFurnitureGroup(shape, dims, options);
  mainGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const srcMesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
      const rawMat = srcMesh.material;
      const clonedMat = Array.isArray(rawMat) ? rawMat.map((m) => m.clone()) : rawMat.clone();
      const clone = new THREE.Mesh(srcMesh.geometry.clone(), clonedMat);
      clone.name = srcMesh.name;
      clone.position.copy(srcMesh.position);
      clone.rotation.copy(srcMesh.rotation);
      clone.scale.copy(srcMesh.scale);
      // Explode based on object type
      const name = obj.name || '';
      let explodeFactor = 0.3;
      if (name.includes('leg')) explodeFactor = 0.5;
      else if (name.includes('cushion') || name.includes('pillow')) explodeFactor = 0.4;
      else if (name.includes('drawer')) explodeFactor = 0.35;
      clone.position.multiplyScalar(1 + explodeFactor);
      group.add(clone);
    }
  });
  return group;
}
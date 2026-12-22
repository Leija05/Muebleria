import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FurnitureShape3D, ProductRecord } from '@lib/types';
import { getFabricTextures, getWoodTextures } from './proceduralTextures';

export interface FurnitureDimensions {
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export function inferShape3D(product: Pick<ProductRecord, 'shape_3d' | 'category' | 'name'>): FurnitureShape3D {
  const explicit = product.shape_3d?.toLowerCase();
  if (
    explicit === 'sofa' ||
    explicit === 'mesa' ||
    explicit === 'cama' ||
    explicit === 'escritorio' ||
    explicit === 'estante' ||
    explicit === 'silla' ||
    explicit === 'ropero' ||
    explicit === 'caja'
  ) {
    return explicit;
  }

  const text = `${product.category ?? ''} ${product.name}`.toLowerCase();
  if (text.includes('sofá') || text.includes('sofa') || text.includes('sala')) return 'sofa';
  if (text.includes('cama') || text.includes('recamara') || text.includes('recámara') || text.includes('colch')) return 'cama';
  if (text.includes('escritorio') || text.includes('oficina')) return 'escritorio';
  if (text.includes('comedor') || text.includes('mesa')) return 'mesa';
  if (text.includes('librero') || text.includes('estante') || text.includes('repisa')) return 'estante';
  if (text.includes('ropero') || text.includes('closet') || text.includes('armario')) return 'ropero';
  if (text.includes('sillón') || text.includes('sillon') || text.includes('silla')) return 'silla';
  return 'caja';
}

export function resolveDimensionsCm(product: Partial<ProductRecord>, shape: FurnitureShape3D): FurnitureDimensions {
  const defaults: Record<FurnitureShape3D, FurnitureDimensions> = {
    sofa: { widthCm: 220, heightCm: 85, depthCm: 92 },
    mesa: { widthCm: 170, heightCm: 76, depthCm: 95 },
    cama: { widthCm: 195, heightCm: 120, depthCm: 205 },
    escritorio: { widthCm: 150, heightCm: 76, depthCm: 72 },
    estante: { widthCm: 95, heightCm: 185, depthCm: 38 },
    silla: { widthCm: 88, heightCm: 98, depthCm: 90 },
    ropero: { widthCm: 140, heightCm: 200, depthCm: 58 },
    caja: { widthCm: 100, heightCm: 90, depthCm: 80 },
  };
  const fallback = defaults[shape];
  return {
    widthCm: product.width_cm && product.width_cm > 0 ? product.width_cm : fallback.widthCm,
    heightCm: product.height_cm && product.height_cm > 0 ? product.height_cm : fallback.heightCm,
    depthCm: product.depth_cm && product.depth_cm > 0 ? product.depth_cm : fallback.depthCm,
  };
}

export function buildFurnitureGroup(
  shape: FurnitureShape3D,
  dims: FurnitureDimensions,
  options: {
    colorHex?: string | null;
    texture?: THREE.Texture | null;
  } = {}
): THREE.Group {
  const group = new THREE.Group();
  const w = dims.widthCm / 100;
  const h = dims.heightCm / 100;
  const d = dims.depthCm / 100;

  const baseColor = options.colorHex ?? '#b4532a';
  const isWoodDominant = shape === 'mesa' || shape === 'escritorio' || shape === 'estante' || shape === 'ropero';
  const woodSet = getWoodTextures(baseColor);
  const fabricSet = getFabricTextures(baseColor);

  const mainTex = options.texture ?? (isWoodDominant ? woodSet.map : fabricSet.map);
  const mainBump = options.texture ? null : isWoodDominant ? woodSet.bumpMap : fabricSet.bumpMap;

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

  const legWoodMat = new THREE.MeshStandardMaterial({
    color: '#2e221b',
    roughness: 0.38,
    metalness: 0.12,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#34363a',
    roughness: 0.35,
    metalness: 0.72,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a36a',
    roughness: 0.28,
    metalness: 0.85,
  });

  const fabricLightMat = new THREE.MeshStandardMaterial({
    color: '#f7f3eb',
    map: options.texture ?? null,
    bumpMap: fabricSet.bumpMap,
    bumpScale: 0.01,
    roughness: 0.9,
  });

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: '#f1ece4',
    roughness: 0.22,
    metalness: 0.05,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#4e6e4d',
    roughness: 0.75,
  });

  const addRoundedBox = (
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    radius = 0.018,
    rotY = 0
  ) => {
    const r = Math.min(radius, bw * 0.45, bh * 0.45, bd * 0.45);
    const geom = r > 0.002 ? new RoundedBoxGeometry(bw, bh, bd, 3, r) : new THREE.BoxGeometry(bw, bh, bd);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const addCylinder = (
    rTop: number,
    rBottom: number,
    ch: number,
    x: number,
    y: number,
    z: number,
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

  const addTaperedLeg = (x: number, z: number, legH: number, topR = 0.028, botR = 0.016) => {
    const ferruleH = Math.min(0.035, legH * 0.22);
    addCylinder(topR, botR, legH - ferruleH, x, ferruleH + (legH - ferruleH) / 2, z, legWoodMat);
    addCylinder(botR * 1.03, botR * 0.92, ferruleH, x, ferruleH / 2, z, brassMat);
  };

  if (shape === 'sofa') {
    const legH = Math.min(0.14, h * 0.16);
    const armW = Math.min(0.22, w * 0.11);
    const seatH = Math.min(0.24, h * 0.28);
    const backH = Math.max(0.36, h - legH - seatH * 0.45);
    const backD = Math.min(0.22, d * 0.24);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH));

    // Solid wood plinth deck
    addRoundedBox(w - 0.02, 0.085, d - 0.02, 0, legH + 0.042, 0, legWoodMat, 0.012);

    // Sculpted seat & back cushions with rounded piping feel
    const innerW = w - armW * 2;
    const cushionW = innerW / 3 - 0.014;
    const seatY = legH + 0.085 + seatH / 2;
    for (let i = -1; i <= 1; i++) {
      const cx = i * (innerW / 3);
      addRoundedBox(cushionW, seatH, d - backD - 0.03, cx, seatY, backD / 2 + 0.015, mainMat, 0.042);
      const backMesh = addRoundedBox(
        cushionW,
        backH * 0.72,
        backD * 0.72,
        cx,
        legH + 0.12 + seatH + backH * 0.24,
        -d / 2 + backD + 0.03,
        lightTintMat,
        0.045
      );
      backMesh.rotation.x = -0.11;
    }

    // Back frame + Sculpted rounded armrests
    addRoundedBox(w - armW * 2 + 0.02, backH, backD, 0, legH + 0.085 + backH / 2, -d / 2 + backD / 2, accentMat, 0.028);
    const armH = Math.min(h * 0.72, legH + seatH + 0.24);
    addRoundedBox(armW, armH - legH, d, -w / 2 + armW / 2, legH + (armH - legH) / 2, 0, accentMat, 0.042);
    addRoundedBox(armW, armH - legH, d, w / 2 - armW / 2, legH + (armH - legH) / 2, 0, accentMat, 0.042);

    // Accent throw pillows & draped throw blanket
    const pMat1 = new THREE.MeshStandardMaterial({ color: '#ede3d4', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.88 });
    const pMat2 = new THREE.MeshStandardMaterial({ color: '#d97b54', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.85 });
    const p1 = addRoundedBox(0.3, 0.28, 0.1, -innerW / 2 + 0.18, seatY + seatH / 2 + 0.12, -d / 2 + backD + 0.18, pMat1, 0.035, 0.28);
    p1.rotation.x = -0.18;
    const p2 = addRoundedBox(0.3, 0.28, 0.1, innerW / 2 - 0.18, seatY + seatH / 2 + 0.12, -d / 2 + backD + 0.18, pMat2, 0.035, -0.28);
    p2.rotation.x = -0.18;

    // Cozy folded throw blanket
    addRoundedBox(0.36, 0.035, d - backD + 0.04, innerW / 3, seatY + seatH / 2 + 0.015, backD / 2 + 0.02, pMat2, 0.015);
  } else if (shape === 'mesa') {
    const topT = 0.055;
    addRoundedBox(w, topT, d, 0, h - topT / 2, 0, mainMat, 0.018);
    addRoundedBox(w - 0.14, 0.055, d - 0.14, 0, h - topT - 0.026, 0, accentMat, 0.01);
    const lx = w / 2 - 0.1;
    const lz = d / 2 - 0.1;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, h - topT, 0.038, 0.022));

    // Ceramic centerpiece tray, turned vase & foliage
    addCylinder(0.16, 0.14, 0.022, 0, h + 0.011, 0, ceramicMat, 24);
    addCylinder(0.045, 0.068, 0.18, -0.04, h + 0.11, -0.01, ceramicMat, 20);
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), foliageMat);
    leaves.position.set(-0.04, h + 0.24, -0.01);
    leaves.scale.set(1, 0.8, 1);
    leaves.castShadow = true;
    group.add(leaves);
    addCylinder(0.065, 0.045, 0.05, 0.06, h + 0.045, 0.02, brassMat, 18);

    // Sculpted dining chairs tucked neatly around table
    if (w >= 1.35) {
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
  } else if (shape === 'escritorio') {
    const topT = 0.05;
    addRoundedBox(w, topT, d, 0, h - topT / 2, 0, mainMat, 0.016);
    addRoundedBox(w - 0.1, 0.04, 0.035, 0, h - topT - 0.02, -d / 2 + 0.06, steelMat, 0.008);
    const pedW = Math.min(0.42, w * 0.28);
    addRoundedBox(0.045, h - topT, d - 0.08, -w / 2 + 0.06, (h - topT) / 2, 0, steelMat, 0.01);
    addRoundedBox(pedW, h - topT - 0.06, d - 0.08, w / 2 - pedW / 2 - 0.04, (h - topT - 0.06) / 2 + 0.06, 0, accentMat, 0.012);
    addRoundedBox(0.04, 0.06, d - 0.12, w / 2 - pedW / 2 - 0.04, 0.03, 0, steelMat, 0.006);

    const drawerH = (h - topT - 0.12) / 3;
    for (let i = 0; i < 3; i++) {
      const dy = 0.09 + drawerH / 2 + i * drawerH;
      addRoundedBox(pedW - 0.04, drawerH - 0.016, 0.02, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.009, lightTintMat, 0.006);
      addCylinder(0.008, 0.008, 0.12, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.026, brassMat, 10).rotation.z = Math.PI / 2;
    }

    // Workstation setup: mat, keyboard, mouse, monitor & modern desk lamp
    const matDark = new THREE.MeshStandardMaterial({ color: '#282522', roughness: 0.78 });
    addRoundedBox(0.68, 0.008, 0.34, -0.14, h + 0.004, 0.08, matDark, 0.004);
    addRoundedBox(0.32, 0.012, 0.11, -0.16, h + 0.014, 0.1, steelMat, 0.004);
    addRoundedBox(0.055, 0.018, 0.09, 0.08, h + 0.014, 0.1, steelMat, 0.008);

    const screenMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.18, metalness: 0.3 });
    addRoundedBox(0.56, 0.31, 0.02, -0.14, h + 0.24, -d / 2 + 0.17, screenMat, 0.008);
    addCylinder(0.018, 0.024, 0.12, -0.14, h + 0.06, -d / 2 + 0.17, steelMat, 14);
    addCylinder(0.09, 0.095, 0.012, -0.14, h + 0.006, -d / 2 + 0.17, steelMat, 18);

    // Desk lamp + ceramic pen cup
    addCylinder(0.065, 0.075, 0.016, -w / 2 + 0.18, h + 0.008, -d / 2 + 0.16, steelMat, 16);
    addCylinder(0.01, 0.01, 0.32, -w / 2 + 0.18, h + 0.17, -d / 2 + 0.16, steelMat, 10);
    const shadeMat = new THREE.MeshStandardMaterial({ color: '#d4a36a', emissive: '#f5b963', emissiveIntensity: 0.28, roughness: 0.35 });
    addCylinder(0.045, 0.085, 0.1, -w / 2 + 0.23, h + 0.34, -d / 2 + 0.2, shadeMat, 18);
    addCylinder(0.036, 0.032, 0.095, 0.28, h + 0.048, -d / 2 + 0.18, ceramicMat, 16);
  } else if (shape === 'cama') {
    const legH = 0.12;
    const baseH = 0.22;
    const matH = 0.24;
    const headT = 0.1;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.032, 0.02));

    addRoundedBox(w, baseH, d - headT, 0, legH + baseH / 2, headT / 2, accentMat, 0.022);
    addRoundedBox(w, h, headT, 0, h / 2, -d / 2 + headT / 2, mainMat, 0.025);

    // Vertical fluted upholstery channels on headboard
    const channels = 4;
    const panelW = (w - 0.18) / channels;
    for (let i = 0; i < channels; i++) {
      const px = -w / 2 + 0.09 + panelW * (i + 0.5);
      addRoundedBox(panelW - 0.014, h * 0.56, 0.028, px, h * 0.68, -d / 2 + headT + 0.012, lightTintMat, 0.012);
    }

    const matY = legH + baseH + matH / 2;
    addRoundedBox(w - 0.06, matH, d - headT - 0.06, 0, matY, headT / 2, fabricLightMat, 0.045);

    // Cozy layered duvet & foot throw blanket
    const duvetMat = new THREE.MeshStandardMaterial({ color: '#e9e1d5', bumpMap: fabricSet.bumpMap, bumpScale: 0.012, roughness: 0.9 });
    const runnerMat = new THREE.MeshStandardMaterial({ color: '#c87e52', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.85 });
    addRoundedBox(w - 0.02, matH * 0.52, (d - headT) * 0.62, 0, matY + matH * 0.28, d * 0.12, duvetMat, 0.035);
    addRoundedBox(w + 0.01, 0.045, (d - headT) * 0.24, 0, matY + matH * 0.56, d * 0.28, runnerMat, 0.02);

    // 4 layered plump pillows
    const pillowW = (w - 0.28) / 2;
    const pShamMat = new THREE.MeshStandardMaterial({ color: accentColor, bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.86 });
    const pillowY = legH + baseH + matH + 0.065;
    addRoundedBox(pillowW, 0.13, 0.36, -w / 4, pillowY, -d / 2 + headT + 0.24, fabricLightMat, 0.045);
    addRoundedBox(pillowW, 0.13, 0.36, w / 4, pillowY, -d / 2 + headT + 0.24, fabricLightMat, 0.045);
    addRoundedBox(pillowW * 0.82, 0.11, 0.24, -w / 4, pillowY + 0.03, -d / 2 + headT + 0.44, pShamMat, 0.04);
    addRoundedBox(pillowW * 0.82, 0.11, 0.24, w / 4, pillowY + 0.03, -d / 2 + headT + 0.44, pShamMat, 0.04);
  } else if (shape === 'estante') {
    const lx = w / 2 - 0.025;
    const lz = d / 2 - 0.025;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      addRoundedBox(0.038, h, 0.038, x!, h / 2, z!, steelMat, 0.006);
    });
    // Back cross-brace bar
    const diagLen = Math.hypot(w - 0.06, h * 0.55);
    const bar1 = addRoundedBox(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steelMat, 0.004);
    bar1.rotation.z = Math.atan2(h * 0.55, w - 0.06);
    const bar2 = addRoundedBox(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steelMat, 0.004);
    bar2.rotation.z = -Math.atan2(h * 0.55, w - 0.06);

    for (let i = 0; i < 5; i++) {
      const y = 0.08 + (i * (h - 0.14)) / 4;
      addRoundedBox(w - 0.02, 0.036, d - 0.02, 0, y, 0, mainMat, 0.008);
      if (i === 1) {
        const bColors = ['#b4532a', '#3b6e8c', '#d99038'];
        bColors.forEach((col, bi) => {
          const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
          addRoundedBox(0.052, 0.21 + (bi % 2) * 0.03, d * 0.58, -w / 4 + bi * 0.058, y + 0.13, 0, bMat, 0.005);
        });
      }
      if (i === 2) {
        addCylinder(0.05, 0.068, 0.18, w / 4, y + 0.11, 0, ceramicMat, 18);
        const plant = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), foliageMat);
        plant.position.set(w / 4, y + 0.24, 0);
        group.add(plant);
      }
      if (i === 3) {
        const basketMat = new THREE.MeshStandardMaterial({ color: '#9c7c5b', bumpMap: fabricSet.bumpMap, bumpScale: 0.015, roughness: 0.9 });
        addRoundedBox(w * 0.34, 0.19, d * 0.76, -w / 5, y + 0.11, 0, basketMat, 0.012);
      }
    }
  } else if (shape === 'ropero') {
    addRoundedBox(w, h - 0.08, d, 0, (h - 0.08) / 2 + 0.06, 0, mainMat, 0.015);
    addRoundedBox(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, accentMat, 0.012);
    addRoundedBox(w * 0.95, 0.06, d * 0.92, 0, 0.03, 0, legWoodMat, 0.01);

    const doorW = w / 2 - 0.055;
    addRoundedBox(doorW, h - 0.24, 0.024, -w / 4, h / 2, d / 2 + 0.008, lightTintMat, 0.01);
    addRoundedBox(doorW, h - 0.24, 0.024, w / 4, h / 2, d / 2 + 0.008, lightTintMat, 0.01);
    addRoundedBox(0.014, h - 0.16, 0.024, 0, h / 2, d / 2 + 0.012, legWoodMat, 0.004);
    addCylinder(0.011, 0.011, 0.28, -0.055, h / 2, d / 2 + 0.032, brassMat, 12);
    addCylinder(0.011, 0.011, 0.28, 0.055, h / 2, d / 2 + 0.032, brassMat, 12);
  } else if (shape === 'silla') {
    const legH = 0.15;
    const seatH = 0.26;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => addTaperedLeg(x!, z!, legH, 0.028, 0.016));

    addRoundedBox(w - 0.04, 0.075, d - 0.04, 0, legH + 0.038, 0, legWoodMat, 0.012);
    addRoundedBox(w * 0.72, seatH, d * 0.78, 0, legH + 0.075 + seatH / 2, 0.04, mainMat, 0.042);
    const back = addRoundedBox(
      w * 0.72,
      h - legH - seatH * 0.45,
      d * 0.25,
      0,
      legH + 0.1 + (h - legH - 0.1) / 2,
      -d / 2 + d * 0.16,
      lightTintMat,
      0.042
    );
    back.rotation.x = -0.1;
    addRoundedBox(w * 0.16, seatH + 0.2, d * 0.88, -w / 2 + w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, accentMat, 0.035);
    addRoundedBox(w * 0.16, seatH + 0.2, d * 0.88, w / 2 - w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, accentMat, 0.035);

    // Cylindrical bolster lumbar cushion
    const lumbarMat = new THREE.MeshStandardMaterial({ color: '#ede3d4', bumpMap: fabricSet.bumpMap, bumpScale: 0.01, roughness: 0.88 });
    const bolster = addCylinder(0.068, 0.068, w * 0.56, 0, legH + 0.08 + seatH + 0.07, -d / 2 + d * 0.34, lumbarMat, 16);
    bolster.rotation.z = Math.PI / 2;
  } else {
    // Detailed modular ottoman / cabinet cube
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

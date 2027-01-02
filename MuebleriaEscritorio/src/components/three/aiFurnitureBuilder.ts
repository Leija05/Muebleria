import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AIPart3D, FurnitureSpec3D } from '../../lib/types';

function partMaterial(part: AIPart3D, colorHex?: string): THREE.Material {
  const color = new THREE.Color(part.color_hex || (colorHex ?? '#c8b8a2'));
  switch (part.material) {
    case 'metal':
      return new THREE.MeshStandardMaterial({
        color,
        metalness: 0.85,
        roughness: 0.28,
      });
    case 'glass':
      return new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.05,
        roughness: 0.08,
        transmission: 0.65,
        transparent: true,
        opacity: 0.72,
      });
    case 'wood':
      return new THREE.MeshStandardMaterial({
        color,
        metalness: 0.02,
        roughness: 0.52,
      });
    case 'leather':
    case 'fabric':
      return new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.0,
        roughness: part.material === 'leather' ? 0.42 : 0.82,
        sheen: part.material === 'fabric' ? 0.45 : 0.25,
      });
    case 'ceramic':
    case 'plastic':
    default:
      return new THREE.MeshStandardMaterial({
        color,
        metalness: 0.0,
        roughness: part.material === 'ceramic' ? 0.24 : 0.65,
      });
  }
}

function partGeometry(part: AIPart3D): THREE.BufferGeometry {
  const w = Math.max(0.01, part.size[0] ?? 0.4);
  const h = Math.max(0.01, part.size[1] ?? 0.4);
  const d = Math.max(0.01, part.size[2] ?? 0.4);
  if (part.kind === 'cylinder') {
    return new THREE.CylinderGeometry(w / 2, w / 2, h, 20);
  }
  if (part.kind === 'sphere') {
    return new THREE.SphereGeometry(Math.max(w, h, d) / 2, 20, 14);
  }
  const radius = Math.min(0.025, w * 0.18, h * 0.18, d * 0.18);
  return new RoundedBoxGeometry(w, h, d, 3, radius);
}

export function buildAIFurnitureGroup(spec: FurnitureSpec3D): THREE.Group {
  const group = new THREE.Group();
  group.name = `AI_${spec.shape_3d}`;
  const parts = Array.isArray(spec.parts) ? spec.parts : [];

  for (const part of parts) {
    const mesh = new THREE.Mesh(partGeometry(part), partMaterial(part, spec.color_hex));
    mesh.position.set(part.position[0] ?? 0, part.position[1] ?? 0.2, part.position[2] ?? 0);
    const rot = part.rotation ?? [0, 0, 0];
    mesh.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = part.label ?? 'Pieza';
    group.add(mesh);
  }
  return group;
}

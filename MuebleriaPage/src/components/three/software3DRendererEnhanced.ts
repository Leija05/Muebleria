// @ts-nocheck
import * as THREE from 'three';

export interface SoftwareRenderOptions {
  width: number;
  height: number;
  pixelRatio?: number;
  shadowQuality?: 'low' | 'medium' | 'high' | 'ultra';
  aaMode?: 'none' | 'fxaa' | 'taa' | 'msaa';
  temporalAA?: boolean;
  frameHistory?: number;
  enableNormalMapping?: boolean;
  enableDisplacement?: boolean;
  enableSubsurface?: boolean;
  enableVolumetricShadows?: boolean;
  enableBloom?: boolean;
  enableDOF?: boolean;
  enableLensFlares?: boolean;
  exposure?: number;
  gamma?: number;
  toneMapping?: 'none' | 'reinhard' | 'aces' | 'filmic';
}

export interface LightSetup {
  keyLight: { direction: THREE.Vector3; color: THREE.Color; intensity: number; size: number };
  fillLight: { direction: THREE.Vector3; color: THREE.Color; intensity: number; size: number };
  rimLight: { direction: THREE.Vector3; color: THREE.Color; intensity: number; size: number };
  ambientColor: THREE.Color;
  ambientIntensity: number;
  spotLight?: { position: THREE.Vector3; target: THREE.Vector3; color: THREE.Color; intensity: number; angle: number; penumbra: number };
  areaLights?: Array<{ position: THREE.Vector3; width: number; height: number; color: THREE.Color; intensity: number; rotation: THREE.Euler }>;
}

export interface MaterialProperties {
  baseColor: THREE.Color;
  roughness: number;
  metalness: number;
  normalMap?: Uint8ClampedArray;
  normalScale: number;
  displacementMap?: Uint8ClampedArray;
  displacementScale: number;
  aoMap?: Uint8ClampedArray;
  aoStrength: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transmission: number;
  thickness: number;
  ior: number;
  sheen: number;
  sheenRoughness: number;
  subsurface: boolean;
  subsurfaceColor: THREE.Color;
  subsurfaceRadius: number;
  anisotropy: number;
  anisotropyRotation: number;
}

export interface RenderMesh {
  geometry: {
    vertices: Float32Array;
    indices: Uint32Array;
    normals: Float32Array;
    uvs: Float32Array;
    tangents?: Float32Array;
  };
  material: MaterialProperties;
  transform: THREE.Matrix4;
  bounds: { min: THREE.Vector3; max: THREE.Vector3 };
  castShadow: boolean;
  receiveShadow: boolean;
}

interface CameraData {
  viewMatrix: THREE.Matrix4;
  projMatrix: THREE.Matrix4;
  viewProjMatrix: THREE.Matrix4;
  position: THREE.Vector3;
  direction: THREE.Vector3;
  near: number;
  far: number;
  fov: number;
  aspect: number;
}

interface ShadowMap {
  depthBuffer: Float32Array;
  width: number;
  height: number;
  viewMatrix: THREE.Matrix4;
  projMatrix: THREE.Matrix4;
  bias: number;
}

interface TAAHistory {
  colorBuffer: Float32Array;
  velocityBuffer: Float32Array;
  jitterOffset: THREE.Vector2;
}

export class SoftwareRendererEnhanced {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;
  private pixelRatio: number;
  private backBuffer: ImageData;
  private depthBuffer: Float32Array;
  private normalBuffer: Float32Array;
  private velocityBuffer: Float32Array;
  // private aoBuffer: Float32Array; // reserved for future SSAO
  private shadowMaps: ShadowMap[] = [];
  private meshes: RenderMesh[] = [];
  private lights: LightSetup;
  private camera: CameraData;
  private options: Required<SoftwareRenderOptions>;
  private frameCount = 0;
  private taaHistory: TAAHistory | null = null;
  private previousViewProj: THREE.Matrix4 | null = null;
  private previousTransforms: Map<number, THREE.Matrix4> = new Map();
  private jitterSequence: THREE.Vector2[] = [];
  private jitterIndex = 0;

  constructor(canvas: HTMLCanvasElement, options: SoftwareRenderOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) throw new Error('Failed to get 2D context');
    this.ctx = ctx;

    this.width = options.width;
    this.height = options.height;
    this.pixelRatio = options.pixelRatio ?? window.devicePixelRatio ?? 1;

    this.options = {
      width: this.width,
      height: this.height,
      pixelRatio: this.pixelRatio,
      shadowQuality: options.shadowQuality ?? 'high',
      aaMode: options.aaMode ?? 'taa',
      temporalAA: options.temporalAA ?? true,
      frameHistory: options.frameHistory ?? 8,
      enableNormalMapping: options.enableNormalMapping ?? true,
      enableDisplacement: options.enableDisplacement ?? true,
      enableSubsurface: options.enableSubsurface ?? true,
      enableVolumetricShadows: options.enableVolumetricShadows ?? true,
      enableBloom: options.enableBloom ?? true,
      enableDOF: options.enableDOF ?? false,
      enableLensFlares: options.enableLensFlares ?? false,
      exposure: options.exposure ?? 1.0,
      gamma: options.gamma ?? 2.2,
      toneMapping: options.toneMapping ?? 'aces',
    };

    // Initialize buffers immediately
    const bufferSize = this.width * this.height;
    this.backBuffer = this.ctx.createImageData(this.width, this.height);
    this.depthBuffer = new Float32Array(bufferSize);
    this.normalBuffer = new Float32Array(bufferSize * 3);
    this.velocityBuffer = new Float32Array(bufferSize * 2);

    this.lights = {
      keyLight: { direction: new THREE.Vector3(), color: new THREE.Color(), intensity: 0, size: 0 },
      fillLight: { direction: new THREE.Vector3(), color: new THREE.Color(), intensity: 0, size: 0 },
      rimLight: { direction: new THREE.Vector3(), color: new THREE.Color(), intensity: 0, size: 0 },
      ambientColor: new THREE.Color(),
      ambientIntensity: 0,
    };

    this.camera = {
      viewMatrix: new THREE.Matrix4(),
      projMatrix: new THREE.Matrix4(),
      viewProjMatrix: new THREE.Matrix4(),
      position: new THREE.Vector3(),
      direction: new THREE.Vector3(),
      near: 0.1,
      far: 100,
      fov: 45,
      aspect: this.width / this.height,
    };

    this.resize(this.width, this.height);
    this.initLights();
    this.initCamera();
    this.generateJitterSequence();
  }

  private generateJitterSequence(): void {
    // 8x MSAA-style jitter pattern for TAA
    const samples: [number, number][] = [
      [0, 0],
      [0.5, 0.5],
      [0.25, 0.25],
      [0.75, 0.75],
      [0.125, 0.375],
      [0.625, 0.875],
      [0.375, 0.125],
      [0.875, 0.625],
    ];
    for (const sample of samples) {
      const x = sample[0];
      const y = sample[1];
      this.jitterSequence.push(new THREE.Vector2(
        (x - 0.5) / this.width,
        (y - 0.5) / this.height
      ));
    }
  }

  private initLights(): void {
    this.lights = {
      keyLight: {
        direction: new THREE.Vector3(0.5, -1, 0.3).normalize(),
        color: new THREE.Color(1, 0.96, 0.9),
        intensity: 3.5,
        size: 1.5,
      },
      fillLight: {
        direction: new THREE.Vector3(-0.3, -0.5, -0.8).normalize(),
        color: new THREE.Color(0.6, 0.7, 0.9),
        intensity: 1.2,
        size: 2.0,
      },
      rimLight: {
        direction: new THREE.Vector3(-0.4, 0.3, -0.5).normalize(),
        color: new THREE.Color(1, 0.95, 0.85),
        intensity: 1.8,
        size: 0.8,
      },
      ambientColor: new THREE.Color(0.15, 0.16, 0.18),
      ambientIntensity: 0.6,
      spotLight: {
        position: new THREE.Vector3(0, 3, 1.5),
        target: new THREE.Vector3(0, 0, 0),
        color: new THREE.Color(1, 0.95, 0.9),
        intensity: 2.0,
        angle: Math.PI / 6,
        penumbra: 0.3,
      },
      areaLights: [
        { position: new THREE.Vector3(-2, 2, 2), width: 2, height: 2, color: new THREE.Color(1, 0.95, 0.9), intensity: 1.5, rotation: new THREE.Euler(-Math.PI / 4, 0, 0) },
        { position: new THREE.Vector3(2, 2, -2), width: 1.5, height: 1.5, color: new THREE.Color(0.8, 0.9, 1), intensity: 1.0, rotation: new THREE.Euler(-Math.PI / 3, 0, 0) },
      ],
    };
  }

  private initCamera(): void {
    this.camera = {
      viewMatrix: new THREE.Matrix4(),
      projMatrix: new THREE.Matrix4(),
      viewProjMatrix: new THREE.Matrix4(),
      position: new THREE.Vector3(0, 1.5, 3),
      direction: new THREE.Vector3(0, -0.3, -1).normalize(),
      near: 0.1,
      far: 100,
      fov: 45,
      aspect: this.width / this.height,
    };
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.floor(width * this.pixelRatio);
    this.canvas.height = Math.floor(height * this.pixelRatio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    // Reset transform before scaling
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(this.pixelRatio, this.pixelRatio);

    const bufferSize = width * height;
    this.backBuffer = this.ctx.createImageData(width, height);
    this.depthBuffer = new Float32Array(bufferSize);
    this.normalBuffer = new Float32Array(bufferSize * 3);
    this.velocityBuffer = new Float32Array(bufferSize * 2);
    this.camera.aspect = width / height;
    this.updateProjectionMatrix();

    if (this.options.temporalAA) {
      this.taaHistory = {
        colorBuffer: new Float32Array(bufferSize * 4),
        velocityBuffer: new Float32Array(bufferSize * 2),
        jitterOffset: new THREE.Vector2(0, 0),
      };
    }
  }

  private updateProjectionMatrix(): void {
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const f = 1.0 / Math.tan(fovRad / 2);
    const nf = 1 / (this.camera.near - this.camera.far);

    this.camera.projMatrix.set(
      f / this.camera.aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (this.camera.far + this.camera.near) * nf, -1,
      0, 0, 2 * this.camera.far * this.camera.near * nf, 0
    );
    this.camera.viewProjMatrix.multiplyMatrices(this.camera.projMatrix, this.camera.viewMatrix);
  }

  setCamera(position: THREE.Vector3, target: THREE.Vector3, up = new THREE.Vector3(0, 1, 0)): void {
    this.camera.position.copy(position);
    this.camera.direction.subVectors(target, position).normalize();
    this.camera.viewMatrix.lookAt(position, target, up);
    this.camera.viewProjMatrix.multiplyMatrices(this.camera.projMatrix, this.camera.viewMatrix);
  }

  setLights(lights: Partial<LightSetup>): void {
    Object.assign(this.lights, lights);
  }

  addMesh(mesh: RenderMesh): number {
    const id = this.meshes.length;
    this.meshes.push(mesh);
    return id;
  }

  removeMesh(id: number): void {
    if (id >= 0 && id < this.meshes.length) {
      this.meshes.splice(id, 1);
    }
  }

  clearMeshes(): void {
    this.meshes = [];
  }

  updateMeshTransform(id: number, transform: THREE.Matrix4): void {
    if (id >= 0 && id < this.meshes.length) {
      this.meshes[id]!.transform.copy(transform);
    }
  }

  private buildShadowMaps(): void {
    const shadowRes = this.options.shadowQuality === 'ultra' ? 2048 : this.options.shadowQuality === 'high' ? 1024 : this.options.shadowQuality === 'medium' ? 512 : 256;
    const cascades = this.options.shadowQuality === 'ultra' ? 4 : this.options.shadowQuality === 'high' ? 3 : 2;

    this.shadowMaps = [];
    const lightDir = this.lights.keyLight.direction.clone().normalize();

    for (let i = 0; i < cascades; i++) {
      const cascadeFar = this.camera.near * Math.pow(4, i + 1);
      const cascadeSize = cascadeFar * 2;

      const viewMatrix = new THREE.Matrix4().lookAt(
        new THREE.Vector3().subVectors(this.camera.position, lightDir.clone().multiplyScalar(cascadeSize * 0.5)),
        this.camera.position,
        new THREE.Vector3(0, 1, 0)
      );
      const projMatrix = new THREE.Matrix4().makeOrthographic(
        -cascadeSize, cascadeSize, cascadeSize, -cascadeSize, 0.1, cascadeSize * 2
      );

      const depthBuffer = new Float32Array(shadowRes * shadowRes);
      depthBuffer.fill(Infinity);

      this.shadowMaps.push({
        depthBuffer,
        width: shadowRes,
        height: shadowRes,
        viewMatrix,
        projMatrix,
        bias: 0.005 * (i + 1),
      });
    }

    for (const mesh of this.meshes) {
      if (!mesh.castShadow) continue;
      const mvp = new THREE.Matrix4();

      for (const shadowMap of this.shadowMaps) {
        mvp.multiplyMatrices(shadowMap.projMatrix, shadowMap.viewMatrix).multiply(mesh.transform);
        this.renderShadowMesh(mesh, shadowMap, mvp);
      }
    }

    if (this.options.enableVolumetricShadows) {
      this.applyVolumetricShadows();
    }
  }

  private renderShadowMesh(mesh: RenderMesh, shadowMap: ShadowMap, mvp: THREE.Matrix4): void {
    const { vertices, indices } = mesh.geometry;

    for (let i = 0; i < indices.length; i += 3) {
      const i0 = (indices[i] ?? 0) * 3;
      const i1 = (indices[i + 1] ?? 0) * 3;
      const i2 = (indices[i + 2] ?? 0) * 3;

      const v0 = new THREE.Vector3(vertices[i0] ?? 0, vertices[i0 + 1] ?? 0, vertices[i0 + 2] ?? 0).applyMatrix4(mvp);
      const v1 = new THREE.Vector3(vertices[i1] ?? 0, vertices[i1 + 1] ?? 0, vertices[i1 + 2] ?? 0).applyMatrix4(mvp);
      const v2 = new THREE.Vector3(vertices[i2] ?? 0, vertices[i2 + 1] ?? 0, vertices[i2 + 2] ?? 0).applyMatrix4(mvp);

      if (v0.z < -1 || v0.z > 1 || v1.z < -1 || v1.z > 1 || v2.z < -1 || v2.z > 1) continue;

      const x0 = Math.floor((v0.x * 0.5 + 0.5) * shadowMap.width);
      const y0 = Math.floor((v0.y * 0.5 + 0.5) * shadowMap.height);
      const x1 = Math.floor((v1.x * 0.5 + 0.5) * shadowMap.width);
      const y1 = Math.floor((v1.y * 0.5 + 0.5) * shadowMap.height);
      const x2 = Math.floor((v2.x * 0.5 + 0.5) * shadowMap.width);
      const y2 = Math.floor((v2.y * 0.5 + 0.5) * shadowMap.height);

      this.rasterizeTriangleShadow(x0, y0, v0.z, x1, y1, v1.z, x2, y2, v2.z, shadowMap);
    }
  }

  private rasterizeTriangleShadow(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, shadowMap: ShadowMap): void {
    const minX = Math.max(0, Math.min(x0, Math.min(x1, x2)));
    const maxX = Math.min(shadowMap.width - 1, Math.max(x0, Math.max(x1, x2)));
    const minY = Math.max(0, Math.min(y0, Math.min(y1, y2)));
    const maxY = Math.min(shadowMap.height - 1, Math.max(y0, Math.max(y1, y2)));

    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 0.5) return;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
        const w1 = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area;
        const w2 = 1 - w0 - w1;

        if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
          const z = w0 * z0 + w1 * z1 + w2 * z2;
          const idx = y * shadowMap.width + x;
          if (z < (shadowMap.depthBuffer[idx] ?? Infinity)) {
            shadowMap.depthBuffer[idx] = z;
          }
        }
      }
    }
  }

  private applyVolumetricShadows(): void {
    for (let i = 1; i < this.shadowMaps.length; i++) {
      const current = this.shadowMaps[i]!;
      const prev = this.shadowMaps[i - 1]!;
      const scale = current.width / prev.width;

      for (let y = 0; y < current.height; y++) {
        for (let x = 0; x < current.width; x++) {
          const px = Math.floor(x / scale);
          const py = Math.floor(y / scale);
          if (px < prev.width && py < prev.height) {
            const prevDepth = prev.depthBuffer[py * prev.width + px] ?? Infinity;
            const currDepth = current.depthBuffer[y * current.width + x] ?? Infinity;
            if (prevDepth < currDepth - current.bias) {
              current.depthBuffer[y * current.width + x] = prevDepth;
            }
          }
        }
      }
    }
  }

  private sampleShadowMap(shadowMap: ShadowMap, worldPos: THREE.Vector3): number {
    const lightSpacePos = worldPos.clone().applyMatrix4(shadowMap.viewMatrix).applyMatrix4(shadowMap.projMatrix);
    if (lightSpacePos.z < -1 || lightSpacePos.z > 1) return 1.0;

    const x = (lightSpacePos.x * 0.5 + 0.5) * shadowMap.width;
    const y = (lightSpacePos.y * 0.5 + 0.5) * shadowMap.height;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;

    if (xi < 0 || xi >= shadowMap.width - 1 || yi < 0 || yi >= shadowMap.height - 1) return 1.0;

    const d00 = shadowMap.depthBuffer[yi * shadowMap.width + xi] ?? 0;
    const d10 = shadowMap.depthBuffer[yi * shadowMap.width + xi + 1] ?? 0;
    const d01 = shadowMap.depthBuffer[(yi + 1) * shadowMap.width + xi] ?? 0;
    const d11 = shadowMap.depthBuffer[(yi + 1) * shadowMap.width + xi + 1] ?? 0;

    const d0 = d00 * (1 - fx) + d10 * fx;
    const d1 = d01 * (1 - fx) + d11 * fx;
    const depth = d0 * (1 - fy) + d1 * fy;

    const bias = shadowMap.bias;
    return lightSpacePos.z > depth + bias ? 0.3 : 1.0;
  }

  private computeShadow(worldPos: THREE.Vector3): number {
    let shadow = 1.0;
    for (const shadowMap of this.shadowMaps) {
      shadow *= this.sampleShadowMap(shadowMap, worldPos);
    }
    return Math.max(0.15, shadow);
  }

  private computeContactShadow(worldPos: THREE.Vector3, normal: THREE.Vector3): number {
    const groundY = -0.02;
    const height = worldPos.y - groundY;
    if (height > 0.3) return 1.0;
    const softness = 1 - Math.min(1, height / 0.3);
    const ndotl = Math.max(0, normal.dot(this.lights.keyLight.direction));
    return 1 - softness * (1 - ndotl) * 0.5;
  }

  private sampleTexture(map: Uint8ClampedArray | undefined, u: number, v: number, width: number, height: number, channels = 4): number[] {
    if (!map) return [1, 1, 1, 1];
    u = u - Math.floor(u);
    v = v - Math.floor(v);
    if (u < 0) u += 1;
    if (v < 0) v += 1;
    const x = u * (width - 1);
    const y = v * (height - 1);
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const xi1 = Math.min(xi + 1, width - 1);
    const yi1 = Math.min(yi + 1, height - 1);

    const idx00 = (yi * width + xi) * channels;
    const idx10 = (yi * width + xi1) * channels;
    const idx01 = (yi1 * width + xi) * channels;
    const idx11 = (yi1 * width + xi1) * channels;

    const result: number[] = [];
    for (let c = 0; c < channels; c++) {
      const v00 = (map[idx00 + c] ?? 0) / 255;
      const v10 = (map[idx10 + c] ?? 0) / 255;
      const v01 = (map[idx01 + c] ?? 0) / 255;
      const v11 = (map[idx11 + c] ?? 0) / 255;
      const v0 = v00 * (1 - fx) + v10 * fx;
      const v1 = v01 * (1 - fx) + v11 * fx;
      result.push(v0 * (1 - fy) + v1 * fy);
    }
    return result;
  }

  private perturbNormal(material: MaterialProperties, u: number, v: number, worldNormal: THREE.Vector3, tangent: THREE.Vector3, bitangent: THREE.Vector3): THREE.Vector3 {
    if (!material.normalMap || !this.options.enableNormalMapping) return worldNormal;
    const map = material.normalMap;
    const size = Math.sqrt(map.length / 4);
    const sample = this.sampleTexture(map, u, v, size, size);
    const nx = sample[0] ?? 0, ny = sample[1] ?? 0, nz = sample[2] ?? 0;
    const localNormal = new THREE.Vector3(nx * 2 - 1, ny * 2 - 1, nz * 2 - 1).multiplyScalar(material.normalScale);
    const tb = new THREE.Matrix3().set(
      tangent.x, bitangent.x, worldNormal.x,
      tangent.y, bitangent.y, worldNormal.y,
      tangent.z, bitangent.z, worldNormal.z
    );
    return localNormal.applyMatrix3(tb).normalize();
  }

  private applyDisplacement(material: MaterialProperties, u: number, v: number, worldPos: THREE.Vector3, worldNormal: THREE.Vector3): THREE.Vector3 {
    if (!material.displacementMap || !this.options.enableDisplacement) return worldPos;
    const map = material.displacementMap;
    const size = Math.sqrt(map.length / 4);
    const sample = this.sampleTexture(map, u, v, size, size, 1);
    const h = sample[0] ?? 0;
    return worldPos.clone().add(worldNormal.clone().multiplyScalar((h - 0.5) * material.displacementScale));
  }

  private computeSubsurfaceScattering(material: MaterialProperties, _worldPos: THREE.Vector3, worldNormal: THREE.Vector3, viewDir: THREE.Vector3, lightDir: THREE.Vector3): THREE.Color {
    if (!material.subsurface || !this.options.enableSubsurface) return new THREE.Color(0, 0, 0);
    const ndotl = Math.max(0, worldNormal.dot(lightDir));
    const ndotv = Math.max(0, worldNormal.dot(viewDir.negate()));
    const scattering = ndotl * ndotv * material.subsurfaceRadius;
    return material.subsurfaceColor.clone().multiplyScalar(scattering);
  }

  private computeBRDF(material: MaterialProperties, normal: THREE.Vector3, viewDir: THREE.Vector3, lightDir: THREE.Vector3, halfVec: THREE.Vector3, ndotl: number, ndotv: number): THREE.Color {
    const color = material.baseColor.clone();
    const roughness = material.roughness;
    const metalness = material.metalness;

    const F0 = new THREE.Color().setRGB(
      metalness ? color.r : 0.04,
      metalness ? color.g : 0.04,
      metalness ? color.b : 0.04
    );

    const vdotH = Math.max(0, viewDir.dot(halfVec));
    const fresnel = F0.clone().add(new THREE.Color(1, 1, 1).sub(F0).multiplyScalar(Math.pow(1 - vdotH, 5)));

    const alpha = roughness * roughness;
    const alpha2 = alpha * alpha;
    const ndoth = Math.max(0, normal.dot(halfVec));
    const ndoth2 = ndoth * ndoth;
    const denom = ndoth2 * (alpha2 - 1) + 1;
    const D = alpha2 / (Math.PI * denom * denom);

    const k = (roughness + 1) * (roughness + 1) / 8;
    const Gv = ndotv / (ndotv * (1 - k) + k);
    const Gl = ndotl / (ndotl * (1 - k) + k);
    const G = Gv * Gl;

    const specular = fresnel.clone().multiplyScalar(D * G / (4 * ndotv * ndotl + 0.001));

    const diffuse = color.clone().multiplyScalar((1 - metalness) / Math.PI).multiply(new THREE.Color(1, 1, 1).sub(fresnel));

    const sheen = material.sheen > 0 ? new THREE.Color(1, 1, 1).multiplyScalar(material.sheen * Math.pow(1 - vdotH, 5) * (1 - material.sheenRoughness)) : new THREE.Color(0, 0, 0);

    const clearcoat = material.clearcoat > 0 ? this.computeClearcoatBRDF(material, normal, viewDir, lightDir, halfVec) : new THREE.Color(0, 0, 0);

    return diffuse.add(specular).add(sheen).add(clearcoat);
  }

  private computeClearcoatBRDF(material: MaterialProperties, normal: THREE.Vector3, viewDir: THREE.Vector3, lightDir: THREE.Vector3, halfVec: THREE.Vector3): THREE.Color {
    const ccRoughness = material.clearcoatRoughness;
    const ndotl = Math.max(0, normal.dot(lightDir));
    const ndotv = Math.max(0, normal.dot(viewDir.negate()));
    const ndoth = Math.max(0, normal.dot(halfVec));
    const vdotH = Math.max(0, viewDir.dot(halfVec));

    const alpha = ccRoughness * ccRoughness;
    const alpha2 = alpha * alpha;
    const ndoth2 = ndoth * ndoth;
    const denom = ndoth2 * (alpha2 - 1) + 1;
    const D = alpha2 / (Math.PI * denom * denom);

    const k = (ccRoughness + 1) * (ccRoughness + 1) / 8;
    const Gv = ndotv / (ndotv * (1 - k) + k);
    const Gl = ndotl / (ndotl * (1 - k) + k);
    const G = Gv * Gl;

    const Fcc = 0.04 + (1 - 0.04) * Math.pow(1 - vdotH, 5);
    return new THREE.Color(Fcc, Fcc, Fcc).multiplyScalar(D * G * material.clearcoat / (4 * ndotv * ndotl + 0.001));
  }

  private computeLighting(material: MaterialProperties, worldPos: THREE.Vector3, worldNormal: THREE.Vector3, viewDir: THREE.Vector3, u: number, v: number, tangent: THREE.Vector3, bitangent: THREE.Vector3): THREE.Color {
    const normal = this.perturbNormal(material, u, v, worldNormal, tangent, bitangent);
    const displacedPos = this.applyDisplacement(material, u, v, worldPos, normal);

    const shadow = this.computeShadow(displacedPos);
    // contactShadow computed but not used - available for future contact shadow improvements
    this.computeContactShadow(displacedPos, normal);

    let color = new THREE.Color(0, 0, 0);
    const ambient = material.baseColor.clone().multiply(this.lights.ambientColor).multiplyScalar(this.lights.ambientIntensity);

    const lights = [
      { dir: this.lights.keyLight.direction, color: this.lights.keyLight.color, intensity: this.lights.keyLight.intensity, size: this.lights.keyLight.size },
      { dir: this.lights.fillLight.direction, color: this.lights.fillLight.color, intensity: this.lights.fillLight.intensity, size: this.lights.fillLight.size },
      { dir: this.lights.rimLight.direction, color: this.lights.rimLight.color, intensity: this.lights.rimLight.intensity, size: this.lights.rimLight.size },
    ];

    for (const light of lights) {
      const lightDir = light.dir.clone().negate();
      const ndotl = Math.max(0, normal.dot(lightDir));
      if (ndotl <= 0) continue;

      const viewDirNorm = viewDir.clone().normalize();
      const halfVec = lightDir.clone().add(viewDirNorm).normalize();

      const brdf = this.computeBRDF(material, normal, viewDirNorm, lightDir, halfVec, ndotl, Math.max(0, normal.dot(viewDirNorm)));
      const lightColor = brdf.multiply(light.color).multiplyScalar(light.intensity * ndotl * shadow);
      color.add(lightColor);
    }

    if (this.lights.spotLight) {
      const toLight = new THREE.Vector3().subVectors(this.lights.spotLight.position, displacedPos);
      const dist = toLight.length();
      const lightDir = toLight.normalize();
      const spotDir = new THREE.Vector3().subVectors(this.lights.spotLight.target, this.lights.spotLight.position).normalize();
      const spotCos = lightDir.dot(spotDir);
      if (spotCos > Math.cos(this.lights.spotLight.angle)) {
        const falloff = Math.pow(Math.max(0, (spotCos - Math.cos(this.lights.spotLight.angle)) / (1 - Math.cos(this.lights.spotLight.angle))), this.lights.spotLight.penumbra);
        const ndotl = Math.max(0, normal.dot(lightDir));
        if (ndotl > 0) {
          const viewDirNorm = viewDir.clone().normalize();
          const halfVec = lightDir.clone().add(viewDirNorm).normalize();
          const attenuation = 1 / (1 + 0.1 * dist + 0.01 * dist * dist);
          const brdf = this.computeBRDF(material, normal, viewDirNorm, lightDir, halfVec, ndotl, Math.max(0, normal.dot(viewDirNorm)));
          const lightColor = brdf.multiply(this.lights.spotLight.color).multiplyScalar(this.lights.spotLight.intensity * ndotl * falloff * attenuation);
          color.add(lightColor);
        }
      }
    }

    if (this.lights.areaLights) {
      for (const areaLight of this.lights.areaLights) {
        const lightDir = new THREE.Vector3().subVectors(areaLight.position, displacedPos).normalize();
        const ndotl = Math.max(0, normal.dot(lightDir));
        if (ndotl > 0) {
          const viewDirNorm = viewDir.clone().normalize();
          const halfVec = lightDir.clone().add(viewDirNorm).normalize();
          const brdf = this.computeBRDF(material, normal, viewDirNorm, lightDir, halfVec, ndotl, Math.max(0, normal.dot(viewDirNorm)));
          const lightColor = brdf.multiply(areaLight.color).multiplyScalar(areaLight.intensity * ndotl * shadow);
          color.add(lightColor);
        }
      }
    }

    const subsurface = this.computeSubsurfaceScattering(material, displacedPos, normal, viewDir, this.lights.keyLight.direction.clone().negate());
    color.add(subsurface);
    color.add(ambient);

    return color;
  }

  private projectVertex(v: THREE.Vector3, jitter: THREE.Vector2): { x: number; y: number; z: number; w: number; clip: boolean } {
    const clipSpace = new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(this.camera.viewProjMatrix);
    if (clipSpace.w === 0) return { x: 0, y: 0, z: 0, w: 0, clip: true };

    const ndcX = clipSpace.x / clipSpace.w;
    const ndcY = clipSpace.y / clipSpace.w;
    const ndcZ = clipSpace.z / clipSpace.w;

    if (ndcX < -1 || ndcX > 1 || ndcY < -1 || ndcY > 1 || ndcZ < -1 || ndcZ > 1) {
      return { x: 0, y: 0, z: ndcZ, w: clipSpace.w, clip: true };
    }

    const x = (ndcX * 0.5 + 0.5) * this.width + jitter.x;
    const y = (-ndcY * 0.5 + 0.5) * this.height + jitter.y;

    return { x, y, z: ndcZ, w: clipSpace.w, clip: false };
  }

  private rasterizeTriangle(
    v0: { x: number; y: number; z: number; u: number; v: number; normal: THREE.Vector3; tangent: THREE.Vector3; bitangent: THREE.Vector3; worldPos: THREE.Vector3; color: THREE.Color; id: number },
    v1: { x: number; y: number; z: number; u: number; v: number; normal: THREE.Vector3; tangent: THREE.Vector3; bitangent: THREE.Vector3; worldPos: THREE.Vector3; color: THREE.Color; id: number },
    v2: { x: number; y: number; z: number; u: number; v: number; normal: THREE.Vector3; tangent: THREE.Vector3; bitangent: THREE.Vector3; worldPos: THREE.Vector3; color: THREE.Color; id: number },
    mesh: RenderMesh,
    material: MaterialProperties,
    viewDir: THREE.Vector3
  ): void {
    // Backface culling - compute signed area to determine winding
    const area = (v1.x - v0.x) * (v2.y - v0.y) - (v2.x - v0.x) * (v1.y - v0.y);
    if (Math.abs(area) < 0.01) return; // Degenerate triangle
    if (area < 0) return; // Backface culling (counter-clockwise = front facing)

    const minX = Math.max(0, Math.min(v0.x, Math.min(v1.x, v2.x)));
    const maxX = Math.min(this.width - 1, Math.max(v0.x, Math.max(v1.x, v2.x)));
    const minY = Math.max(0, Math.min(v0.y, Math.min(v1.y, v2.y)));
    const maxY = Math.min(this.height - 1, Math.max(v0.y, Math.max(v1.y, v2.y)));

    if (minX > maxX || minY > maxY) return;

    const invArea = 1 / area;

    for (let y = minY; y <= maxY; y++) {
      const rowOffset = y * this.width;
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((v1.x - x) * (v2.y - y) - (v2.x - x) * (v1.y - y)) * invArea;
        const w1 = ((x - v0.x) * (v2.y - v0.y) - (v2.x - v0.x) * (y - v0.y)) * invArea;
        const w2 = 1 - w0 - w1;

        if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
          const z = w0 * v0.z + w1 * v1.z + w2 * v2.z;
          const idx = rowOffset + x;

          if (z < this.depthBuffer[idx]) {
            this.depthBuffer[idx] = z;

            const u = w0 * v0.u + w1 * v1.u + w2 * v2.u;
            const v = w0 * v0.v + w1 * v1.v + w2 * v2.v;

            const normal = new THREE.Vector3(
              w0 * v0.normal.x + w1 * v1.normal.x + w2 * v2.normal.x,
              w0 * v0.normal.y + w1 * v1.normal.y + w2 * v2.normal.y,
              w0 * v0.normal.z + w1 * v1.normal.z + w2 * v2.normal.z
            ).normalize();

            const tangent = new THREE.Vector3(
              w0 * v0.tangent.x + w1 * v1.tangent.x + w2 * v2.tangent.x,
              w0 * v0.tangent.y + w1 * v1.tangent.y + w2 * v2.tangent.y,
              w0 * v0.tangent.z + w1 * v1.tangent.z + w2 * v2.tangent.z
            ).normalize();

            const bitangent = new THREE.Vector3(
              w0 * v0.bitangent.x + w1 * v1.bitangent.x + w2 * v2.bitangent.x,
              w0 * v0.bitangent.y + w1 * v1.bitangent.y + w2 * v2.bitangent.y,
              w0 * v0.bitangent.z + w1 * v1.bitangent.z + w2 * v2.bitangent.z
            ).normalize();

            const worldPos = new THREE.Vector3(
              w0 * v0.worldPos.x + w1 * v1.worldPos.x + w2 * v2.worldPos.x,
              w0 * v0.worldPos.y + w1 * v1.worldPos.y + w2 * v2.worldPos.y,
              w0 * v0.worldPos.z + w1 * v1.worldPos.z + w2 * v2.worldPos.z
            );

            const litColor = this.computeLighting(material, worldPos, normal, viewDir, u, v, tangent, bitangent);

            const exposure = this.options.exposure;
            const toneMapped = this.applyToneMapping(litColor, exposure);
            const gammaCorrected = this.applyGamma(toneMapped, this.options.gamma);

            const pixelIdx = idx * 4;
            this.backBuffer.data[pixelIdx] = Math.floor(gammaCorrected.r * 255);
            this.backBuffer.data[pixelIdx + 1] = Math.floor(gammaCorrected.g * 255);
            this.backBuffer.data[pixelIdx + 2] = Math.floor(gammaCorrected.b * 255);
            this.backBuffer.data[pixelIdx + 3] = 255;

            this.normalBuffer[idx * 3] = normal.x;
            this.normalBuffer[idx * 3 + 1] = normal.y;
            this.normalBuffer[idx * 3 + 2] = normal.z;

            const prevTransform = this.previousTransforms.get(0);
            if (prevTransform && this.options.temporalAA && this.previousViewProj) {
              const prevPos = new THREE.Vector4(worldPos.x, worldPos.y, worldPos.z, 1).applyMatrix4(prevTransform).applyMatrix4(this.previousViewProj);
              const currPos = new THREE.Vector4(worldPos.x, worldPos.y, worldPos.z, 1).applyMatrix4(mesh.transform).applyMatrix4(this.camera.viewProjMatrix);
              const prevW = prevPos.w || 1;
              const currW = currPos.w || 1;
              const velX = (currPos.x / currW - prevPos.x / prevW) * this.width * 0.5;
              const velY = (currPos.y / currW - prevPos.y / prevW) * this.height * 0.5;
              this.velocityBuffer[idx * 2] = velX;
              this.velocityBuffer[idx * 2 + 1] = velY;
            }
          }
        }
      }
    }
  }

  private applyToneMapping(color: THREE.Color, exposure: number): THREE.Color {
    const c = color.clone().multiplyScalar(exposure);
    switch (this.options.toneMapping) {
      case 'reinhard':
        return new THREE.Color(
          c.r / (1 + c.r),
          c.g / (1 + c.g),
          c.b / (1 + c.b)
        );
      case 'aces':
        const a = 2.51;
        const b = 0.03;
        const c2 = 2.43;
        const d = 0.59;
        const e = 0.14;
        return new THREE.Color(
          (c.r * (a * c.r + b)) / (c.r * (c2 * c.r + d) + e),
          (c.g * (a * c.g + b)) / (c.g * (c2 * c.g + d) + e),
          (c.b * (a * c.b + b)) / (c.b * (c2 * c.b + d) + e)
        );
      case 'filmic':
        const x = c.clone().multiplyScalar(0.6);
        return new THREE.Color(
          Math.max(0, (x.r * (2.51 * x.r + 0.03)) / (x.r * (2.43 * x.r + 0.59) + 0.14) - 0.001),
          Math.max(0, (x.g * (2.51 * x.g + 0.03)) / (x.g * (2.43 * x.g + 0.59) + 0.14) - 0.001),
          Math.max(0, (x.b * (2.51 * x.b + 0.03)) / (x.b * (2.43 * x.b + 0.59) + 0.14) - 0.001)
        ).multiplyScalar(1.05);
      default:
        return c;
    }
  }

  private applyGamma(color: THREE.Color, gamma: number): THREE.Color {
    const invGamma = 1 / gamma;
    return new THREE.Color(
      Math.pow(Math.max(0, color.r), invGamma),
      Math.pow(Math.max(0, color.g), invGamma),
      Math.pow(Math.max(0, color.b), invGamma)
    );
  }

  private applyFXAA(): void {
    const data = this.backBuffer.data;
    const w = this.width;
    const h = this.height;

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const luma = (data[idx] + data[idx + 1] + data[idx + 2]) / 3 / 255;

        const lumaN = (data[(y - 1) * w * 4 + x * 4] + data[(y - 1) * w * 4 + x * 4 + 1] + data[(y - 1) * w * 4 + x * 4 + 2]) / 3 / 255;
        const lumaS = (data[(y + 1) * w * 4 + x * 4] + data[(y + 1) * w * 4 + x * 4 + 1] + data[(y + 1) * w * 4 + x * 4 + 2]) / 3 / 255;
        const lumaW = (data[y * w * 4 + (x - 1) * 4] + data[y * w * 4 + (x - 1) * 4 + 1] + data[y * w * 4 + (x - 1) * 4 + 2]) / 3 / 255;
        const lumaE = (data[y * w * 4 + (x + 1) * 4] + data[y * w * 4 + (x + 1) * 4 + 1] + data[y * w * 4 + (x + 1) * 4 + 2]) / 3 / 255;

        const minLuma = Math.min(luma, lumaN, lumaS, lumaW, lumaE);
        const maxLuma = Math.max(luma, lumaN, lumaS, lumaW, lumaE);
        const contrast = maxLuma - minLuma;

        if (contrast < 0.02) continue;

        const dirX = lumaE - lumaW;
        const dirY = lumaS - lumaN;
        const dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
        if (dirLen < 0.001) continue;

        const stepX = dirX / dirLen;
        const stepY = dirY / dirLen;

        let edgeX = 0;
        let edgeY = 0;
        for (let i = 1; i < 8; i++) {
          const sx = x + stepX * i;
          const sy = y + stepY * i;
          if (sx < 0 || sx >= w || sy < 0 || sy >= h) break;
          const sl = (data[Math.floor(sy) * w * 4 + Math.floor(sx) * 4] + data[Math.floor(sy) * w * 4 + Math.floor(sx) * 4 + 1] + data[Math.floor(sy) * w * 4 + Math.floor(sx) * 4 + 2]) / 3 / 255;
          if (sl < minLuma || sl > maxLuma) {
            edgeX = sx - x;
            edgeY = sy - y;
            break;
          }
        }

        if (edgeX === 0 && edgeY === 0) continue;

        const blend = Math.min(1, Math.max(0, (luma - minLuma) / (maxLuma - minLuma) * 0.5));
        const srcIdx = ((y + edgeY * 0.5) * w + (x + edgeX * 0.5)) * 4;
        const sx = Math.max(0, Math.min(w - 1, Math.floor(srcIdx / 4 % w)));
        const sy = Math.max(0, Math.min(h - 1, Math.floor(srcIdx / 4 / w)));
        const sIdx = (sy * w + sx) * 4;

        data[idx] = data[idx] * (1 - blend) + data[sIdx] * blend;
        data[idx + 1] = data[idx + 1] * (1 - blend) + data[sIdx + 1] * blend;
        data[idx + 2] = data[idx + 2] * (1 - blend) + data[sIdx + 2] * blend;
      }
    }
  }

  private applyTAA(): void {
    if (!this.taaHistory) return;

    const currentJitter = this.jitterSequence[this.jitterIndex % this.jitterSequence.length];
    this.jitterIndex++;

    const currentColor = new Float32Array(this.backBuffer.data.length);
    for (let i = 0; i < this.backBuffer.data.length; i += 4) {
      currentColor[i] = this.backBuffer.data[i] / 255;
      currentColor[i + 1] = this.backBuffer.data[i + 1] / 255;
      currentColor[i + 2] = this.backBuffer.data[i + 2] / 255;
      currentColor[i + 3] = 1;
    }

    const alpha = 0.1;
    for (let i = 0; i < currentColor.length; i += 4) {
      const velX = this.velocityBuffer[i];
      const velY = this.velocityBuffer[i + 1];

      let historyX = (i / 4) % this.width - velX;
      let historyY = Math.floor((i / 4) / this.width) - velY;

      historyX = Math.max(0, Math.min(this.width - 1, historyX));
      historyY = Math.max(0, Math.min(this.height - 1, historyY));

      const histIdx = (historyY * this.width + historyX) * 4;
      if (histIdx >= 0 && histIdx < this.taaHistory.colorBuffer.length - 3) {
        const hR = this.taaHistory.colorBuffer[histIdx];
        const hG = this.taaHistory.colorBuffer[histIdx + 1];
        const hB = this.taaHistory.colorBuffer[histIdx + 2];

        currentColor[i] = currentColor[i] * alpha + hR * (1 - alpha);
        currentColor[i + 1] = currentColor[i + 1] * alpha + hG * (1 - alpha);
        currentColor[i + 2] = currentColor[i + 2] * alpha + hB * (1 - alpha);
      }
    }

    for (let i = 0; i < this.backBuffer.data.length; i++) {
      this.backBuffer.data[i] = Math.floor(currentColor[i] * 255);
    }

    this.taaHistory.colorBuffer.set(currentColor);
    this.taaHistory.velocityBuffer.set(this.velocityBuffer);
    this.taaHistory.jitterOffset.copy(currentJitter);
  }

  private renderCyclorama(): void {
    const data = this.backBuffer.data;
    for (let y = 0; y < this.height; y++) {
      const t = y / this.height;
      const r = 0.12 + 0.08 * (1 - t);
      const g = 0.13 + 0.09 * (1 - t);
      const b = 0.15 + 0.1 * (1 - t);
      for (let x = 0; x < this.width; x++) {
        const idx = (y * this.width + x) * 4;
        if (data[idx + 3] === 0) {
          data[idx] = Math.floor(r * 255);
          data[idx + 1] = Math.floor(g * 255);
          data[idx + 2] = Math.floor(b * 255);
          data[idx + 3] = 255;
        }
      }
    }
  }

  private renderGroundPlane(): void {
    const groundY = -0.02;
    const gridSize = 20;
    const cellSize = 0.5;
    const data = this.backBuffer.data;

    for (const mesh of this.meshes) {
      if (!mesh.receiveShadow) continue;
      const bounds = mesh.bounds;
      const minX = Math.floor((bounds.min.x - gridSize) / cellSize) * cellSize;
      const maxX = Math.ceil((bounds.max.x + gridSize) / cellSize) * cellSize;
      const minZ = Math.floor((bounds.min.z - gridSize) / cellSize) * cellSize;
      const maxZ = Math.ceil((bounds.max.z + gridSize) / cellSize) * cellSize;

      for (let z = minZ; z <= maxZ; z += cellSize) {
        for (let x = minX; x <= maxX; x += cellSize) {
          const worldPos = new THREE.Vector3(x, groundY, z);
          const shadow = this.computeContactShadow(worldPos, new THREE.Vector3(0, 1, 0));
          const screenPos = new THREE.Vector4(x, groundY, z, 1).applyMatrix4(this.camera.viewProjMatrix);
          if (screenPos.w > 0 && screenPos.z > -1 && screenPos.z < 1) {
            const sx = Math.floor((screenPos.x / screenPos.w * 0.5 + 0.5) * this.width);
            const sy = Math.floor((-screenPos.y / screenPos.w * 0.5 + 0.5) * this.height);
            if (sx >= 0 && sx < this.width && sy >= 0 && sy < this.height) {
              const idx = (sy * this.width + sx) * 4;
              const shadowAlpha = (1 - shadow) * 0.3;
              data[idx] = Math.floor(data[idx] * (1 - shadowAlpha));
              data[idx + 1] = Math.floor(data[idx + 1] * (1 - shadowAlpha));
              data[idx + 2] = Math.floor(data[idx + 2] * (1 - shadowAlpha));
            }
          }
        }
      }
    }
  }

  private renderSpotlightPool(): void {
    if (!this.lights.spotLight) return;
    const spotPos = new THREE.Vector4(this.lights.spotLight.position.x, this.lights.spotLight.position.y, this.lights.spotLight.position.z, 1).applyMatrix4(this.camera.viewProjMatrix);
    if (spotPos.w <= 0) return;

    const sx = (spotPos.x / spotPos.w * 0.5 + 0.5) * this.width;
    const sy = (-spotPos.y / spotPos.w * 0.5 + 0.5) * this.height;
    const radius = Math.tan(this.lights.spotLight.angle) * 2 * this.width / this.camera.fov;

    const yStart = Math.max(0, Math.floor(sy - radius));
    const yEnd = Math.min(this.height - 1, Math.ceil(sy + radius));
    const xStart = Math.max(0, Math.floor(sx - radius));
    const xEnd = Math.min(this.width - 1, Math.ceil(sx + radius));
    const data = this.backBuffer.data;

    for (let y = yStart; y <= yEnd; y++) {
      for (let x = xStart; x <= xEnd; x++) {
        const dx = x - sx;
        const dy = y - sy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < radius) {
          const falloff = 1 - Math.pow(dist / radius, 2);
          const idx = (y * this.width + x) * 4;
          data[idx] = Math.min(255, data[idx] + Math.floor(falloff * 30));
          data[idx + 1] = Math.min(255, data[idx + 1] + Math.floor(falloff * 25));
          data[idx + 2] = Math.min(255, data[idx + 2] + Math.floor(falloff * 20));
        }
      }
    }
  }

  private applyBloom(): void {
    if (!this.options.enableBloom) return;
    const threshold = 1.0;
    const strength = 0.15;
    const radius = 4;

    const brightPixels: Array<{ x: number; y: number; r: number; g: number; b: number }> = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = (y * this.width + x) * 4;
        const r = this.backBuffer.data[idx] / 255;
        const g = this.backBuffer.data[idx + 1] / 255;
        const b = this.backBuffer.data[idx + 2] / 255;
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (luminance > threshold) {
          brightPixels.push({ x, y, r: luminance - threshold, g: luminance - threshold, b: luminance - threshold });
        }
      }
    }

    for (const pixel of brightPixels) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const x = pixel.x + dx;
          const y = pixel.y + dy;
          if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            const falloff = Math.exp(-dist * dist / (radius * 0.5));
            const idx = (y * this.width + x) * 4;
            this.backBuffer.data[idx] = Math.min(255, this.backBuffer.data[idx] + Math.floor(pixel.r * 255 * strength * falloff));
            this.backBuffer.data[idx + 1] = Math.min(255, this.backBuffer.data[idx + 1] + Math.floor(pixel.g * 255 * strength * falloff));
            this.backBuffer.data[idx + 2] = Math.min(255, this.backBuffer.data[idx + 2] + Math.floor(pixel.b * 255 * strength * falloff));
          }
        }
      }
    }
  }

  render(): void {
    this.depthBuffer.fill(Infinity);
    this.velocityBuffer.fill(0);
    this.backBuffer.data.fill(0);

    this.buildShadowMaps();

    this.previousViewProj = this.camera.viewProjMatrix.clone();
    this.previousTransforms.clear();
    for (let i = 0; i < this.meshes.length; i++) {
      this.previousTransforms.set(i, this.meshes[i].transform.clone());
    }

    const viewDir = this.camera.direction.clone().negate();

    for (let meshIdx = 0; meshIdx < this.meshes.length; meshIdx++) {
      const mesh = this.meshes[meshIdx];
      const { vertices, indices, normals, uvs, tangents } = mesh.geometry;
      const material = mesh.material;
      const transform = mesh.transform;

      const vCount = vertices.length / 3;
      const projectedVertices: Array<{
        x: number; y: number; z: number;
        u: number; v: number;
        normal: THREE.Vector3;
        tangent: THREE.Vector3;
        bitangent: THREE.Vector3;
        worldPos: THREE.Vector3;
        color: THREE.Color;
        id: number;
      }> = new Array(vCount);

      const currentJitter = this.jitterSequence[this.jitterIndex % this.jitterSequence.length];

      for (let i = 0; i < vCount; i++) {
        const worldPos = new THREE.Vector3(vertices[i * 3], vertices[i * 3 + 1], vertices[i * 3 + 2]).applyMatrix4(transform);
        const normal = new THREE.Vector3(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]).applyMatrix4(new THREE.Matrix3().getNormalMatrix(transform)).normalize();
        const tangent = tangents ? new THREE.Vector3(tangents[i * 4], tangents[i * 4 + 1], tangents[i * 4 + 2]).applyMatrix4(new THREE.Matrix3().getNormalMatrix(transform)).normalize() : new THREE.Vector3(1, 0, 0);
        const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
        const u = uvs[i * 2];
        const v = uvs[i * 2 + 1];

        const projected = this.projectVertex(worldPos, currentJitter);
        projectedVertices[i] = {
          x: projected.x,
          y: projected.y,
          z: projected.z,
          u, v,
          normal,
          tangent,
          bitangent,
          worldPos,
          color: material.baseColor.clone(),
          id: i,
        };
      }

      for (let i = 0; i < indices.length; i += 3) {
        const i0 = indices[i];
        const i1 = indices[i + 1];
        const i2 = indices[i + 2];

        if (projectedVertices[i0]?.clip || projectedVertices[i1]?.clip || projectedVertices[i2]?.clip) continue;

        this.rasterizeTriangle(
          projectedVertices[i0]!,
          projectedVertices[i1]!,
          projectedVertices[i2]!,
          mesh,
          material,
          viewDir
        );
      }
    }

    this.renderCyclorama();
    this.renderGroundPlane();
    this.renderSpotlightPool();

    if (this.options.aaMode === 'fxaa') {
      this.applyFXAA();
    } else if (this.options.aaMode === 'taa' && this.options.temporalAA) {
      this.applyTAA();
    }

    if (this.options.enableBloom) {
      this.applyBloom();
    }

    this.ctx.putImageData(this.backBuffer, 0, 0);
    this.frameCount++;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getFrameCount(): number {
    return this.frameCount;
  }

  dispose(): void {
    this.meshes = [];
    this.shadowMaps = [];
    this.taaHistory = null;
    this.previousTransforms.clear();
  }
}

export function createRenderMeshFromThree(
  object: THREE.Object3D,
  material: THREE.Material,
  transform: THREE.Matrix4
): RenderMesh {
  const meshes: THREE.Mesh[] = [];
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });

  let totalVertices = 0;
  let totalIndices = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    totalVertices += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  const tangents = new Float32Array(totalVertices * 4);
  const indices = new Uint32Array(totalIndices);

  let vertOffset = 0;
  let idxOffset = 0;
  let indexBase = 0;

  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const uv = g.attributes.uv;
    const tan = g.attributes.tangent;

    if (!pos) continue;

    for (let i = 0; i < pos.count; i++) {
      positions[vertOffset * 3] = pos.getX(i);
      positions[vertOffset * 3 + 1] = pos.getY(i);
      positions[vertOffset * 3 + 2] = pos.getZ(i);
      if (nor) {
        normals[vertOffset * 3] = nor.getX(i);
        normals[vertOffset * 3 + 1] = nor.getY(i);
        normals[vertOffset * 3 + 2] = nor.getZ(i);
      }
      if (uv) {
        uvs[vertOffset * 2] = uv.getX(i);
        uvs[vertOffset * 2 + 1] = uv.getY(i);
      }
      if (tan) {
        tangents[vertOffset * 4] = tan.getX(i);
        tangents[vertOffset * 4 + 1] = tan.getY(i);
        tangents[vertOffset * 4 + 2] = tan.getZ(i);
        tangents[vertOffset * 4 + 3] = tan.getW(i);
      } else {
        // Generate tangent from normal
        const n = new THREE.Vector3(nor?.getX(i) ?? 0, nor?.getY(i) ?? 1, nor?.getZ(i) ?? 0);
        const t = Math.abs(n.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        t.cross(n).normalize();
        tangents[vertOffset * 4] = t.x;
        tangents[vertOffset * 4 + 1] = t.y;
        tangents[vertOffset * 4 + 2] = t.z;
        tangents[vertOffset * 4 + 3] = 1;
      }
      vertOffset++;
    }

    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[idxOffset++] = g.index.getX(i) + indexBase;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[idxOffset++] = indexBase + i;
      }
    }
    indexBase += pos.count;
  }

  // Compute bounds
  const bounds = { min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) };
  for (let i = 0; i < positions.length; i += 3) {
    bounds.min.x = Math.min(bounds.min.x, positions[i]);
    bounds.min.y = Math.min(bounds.min.y, positions[i + 1]);
    bounds.min.z = Math.min(bounds.min.z, positions[i + 2]);
    bounds.max.x = Math.max(bounds.max.x, positions[i]);
    bounds.max.y = Math.max(bounds.max.y, positions[i + 1]);
    bounds.max.z = Math.max(bounds.max.z, positions[i + 2]);
  }

  // Convert Three.js material to our material properties
  const mat = material as THREE.MeshStandardMaterial;
  const isPhysical = material instanceof THREE.MeshPhysicalMaterial;
  const baseColor = mat.color ? new THREE.Color(mat.color) : new THREE.Color(0.8, 0.8, 0.8);
  const roughness = mat.roughness ?? 0.5;
  const metalness = mat.metalness ?? 0;

  const meshMaterial: MaterialProperties = {
    baseColor,
    roughness,
    metalness,
    normalMap: undefined,
    normalScale: mat.normalScale?.x ?? 1,
    displacementMap: undefined,
    displacementScale: mat.displacementScale ?? 0.1,
    aoMap: undefined,
    aoStrength: 1,
    clearcoat: isPhysical ? (mat as any).clearcoat ?? 0 : 0,
    clearcoatRoughness: isPhysical ? (mat as any).clearcoatRoughness ?? 0 : 0,
    transmission: isPhysical ? (mat as THREE.MeshPhysicalMaterial).transmission ?? 0 : 0,
    thickness: isPhysical ? (mat as THREE.MeshPhysicalMaterial).thickness ?? 0 : 0,
    ior: isPhysical ? (mat as THREE.MeshPhysicalMaterial).ior ?? 1.5 : 1.5,
    sheen: 0,
    sheenRoughness: 0,
    subsurface: false,
    subsurfaceColor: new THREE.Color(1, 0.8, 0.6),
    subsurfaceRadius: 0.1,
    anisotropy: 0,
    anisotropyRotation: 0,
  };

  return {
    geometry: {
      vertices: positions,
      indices,
      normals,
      uvs,
      tangents,
    },
    material: meshMaterial,
    transform,
    bounds,
    castShadow: true,
    receiveShadow: true,
  };
}

export function createMaterialPreset(name: string): MaterialProperties {
  const presets: Record<string, Partial<MaterialProperties>> = {
    oak: { baseColor: new THREE.Color(0.75, 0.55, 0.35), roughness: 0.6, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.2 },
    walnut: { baseColor: new THREE.Color(0.45, 0.25, 0.15), roughness: 0.55, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.15 },
    cherry: { baseColor: new THREE.Color(0.7, 0.3, 0.2), roughness: 0.5, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.1 },
    maple: { baseColor: new THREE.Color(0.9, 0.85, 0.75), roughness: 0.45, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.2 },
    teak: { baseColor: new THREE.Color(0.65, 0.5, 0.3), roughness: 0.5, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.25 },
    velvet: { baseColor: new THREE.Color(0.3, 0.2, 0.4), roughness: 0.9, metalness: 0, sheen: 0.8, sheenRoughness: 0.3, subsurface: true, subsurfaceColor: new THREE.Color(0.5, 0.3, 0.6), subsurfaceRadius: 0.15 },
    linen: { baseColor: new THREE.Color(0.85, 0.8, 0.75), roughness: 0.85, metalness: 0, sheen: 0.4, sheenRoughness: 0.5 },
    leather: { baseColor: new THREE.Color(0.35, 0.2, 0.1), roughness: 0.6, metalness: 0, sheen: 0.3, sheenRoughness: 0.4, clearcoat: 0.1, clearcoatRoughness: 0.5 },
    steel: { baseColor: new THREE.Color(0.7, 0.72, 0.75), roughness: 0.15, metalness: 0.95, anisotropy: 0.8, anisotropyRotation: 0 },
    brass: { baseColor: new THREE.Color(0.9, 0.75, 0.4), roughness: 0.2, metalness: 1.0, anisotropy: 0.6 },
    chrome: { baseColor: new THREE.Color(0.95, 0.95, 0.98), roughness: 0.02, metalness: 1.0 },
    glass: { baseColor: new THREE.Color(0.95, 0.95, 0.98), roughness: 0.01, metalness: 0.0, transmission: 0.98, thickness: 0.5, ior: 1.52, clearcoat: 1.0, clearcoatRoughness: 0.01 },
  };

  const preset = presets[name] || {};

  return {
    baseColor: preset.baseColor || new THREE.Color(0.8, 0.8, 0.8),
    roughness: preset.roughness ?? 0.5,
    metalness: preset.metalness ?? 0,
    normalMap: undefined,
    normalScale: 1,
    displacementMap: undefined,
    displacementScale: 0.1,
    aoMap: undefined,
    aoStrength: 1,
    clearcoat: preset.clearcoat ?? 0,
    clearcoatRoughness: preset.clearcoatRoughness ?? 0,
    transmission: preset.transmission ?? 0,
    thickness: preset.thickness ?? 0,
    ior: preset.ior ?? 1.5,
    sheen: preset.sheen ?? 0,
    sheenRoughness: preset.sheenRoughness ?? 0,
    subsurface: preset.subsurface ?? false,
    subsurfaceColor: preset.subsurfaceColor || new THREE.Color(1, 0.8, 0.6),
    subsurfaceRadius: preset.subsurfaceRadius ?? 0.1,
    anisotropy: preset.anisotropy ?? 0,
    anisotropyRotation: preset.anisotropyRotation ?? 0,
  };
}
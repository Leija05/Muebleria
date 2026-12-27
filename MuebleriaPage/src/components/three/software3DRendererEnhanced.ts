import type { ProductRecord } from '@lib/types';
import { renderSoftwareFurnitureFrame } from './software3DRenderer';

export interface SoftwareRenderOptions {
  width: number;
  height: number;
  pixelRatio?: number;
  shadowQuality?: 'low' | 'medium' | 'high' | 'ultra';
  exposure?: number;
}

/**
 * Clean facade wrapping the Z-Buffer HD studio renderer for compatibility with enhanced modules.
 */
export class SoftwareRendererEnhanced {
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, options?: SoftwareRenderOptions) {
    this.canvas = canvas;
    if (options) {
      this.resize(options.width, options.height, options.pixelRatio);
    }
  }

  public resize(width: number, height: number, pixelRatio = 1): void {
    const dpr = Math.min(2, pixelRatio || 1);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.dataset.cw = String(width);
    this.canvas.dataset.ch = String(height);
  }

  public renderProduct(
    product: Partial<ProductRecord>,
    camera: { yaw: number; pitch: number; zoom: number } = { yaw: 0.62, pitch: 0.36, zoom: 1 }
  ): void {
    renderSoftwareFurnitureFrame(this.canvas, product, {
      yaw: camera.yaw,
      pitch: camera.pitch,
      zoom: camera.zoom,
      showDimensions: true,
      showHumanRef: false,
      showGrid: true,
      showPhotoBackdrop: false,
      applyPhotoTexture: false,
      photoImg: null,
    });
  }
}

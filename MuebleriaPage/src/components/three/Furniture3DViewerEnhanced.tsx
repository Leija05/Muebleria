import type { FurnitureSpec3D, ProductRecord } from '@lib/types';
import type { FurnitureBuildOptions } from './furnitureBuilderEnhanced';
import { Furniture3DViewer } from './Furniture3DViewer';

interface Furniture3DViewerEnhancedProps {
  product: Partial<ProductRecord>;
  className?: string;
  heightClassName?: string;
  showControls?: boolean;
  aiSpec?: FurnitureSpec3D | null;
  styleOverrides?: Partial<FurnitureBuildOptions>;
  enableAnimations?: boolean;
  enableExplodedView?: boolean;
  initialDetailLevel?: string;
  defaultPreset?: 'iso' | 'front' | 'side' | 'top';
}

/**
 * Unified high-precision 3D viewer powered by the Z-Buffer Studio HD engine
 * so models render cleanly on every browser with zero disappearing faces or flickering.
 */
export function Furniture3DViewerEnhanced({
  product,
  className,
  heightClassName = 'h-[480px]',
  showControls = true,
  aiSpec = null,
}: Furniture3DViewerEnhancedProps) {
  return (
    <Furniture3DViewer
      product={product}
      aiSpec={aiSpec}
      className={className}
      heightClassName={heightClassName}
      showControls={showControls}
    />
  );
}

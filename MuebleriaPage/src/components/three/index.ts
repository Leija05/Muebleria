// Main 3D Components
export { Furniture3DViewer } from './Furniture3DViewer';
export { Furniture3DViewerEnhanced } from './Furniture3DViewerEnhanced';
export { Warehouse3DScene } from './Warehouse3DScene';
export { RoomPlanner3D } from './RoomPlanner3D';

// Core Engine (Original) - 8 basic furniture types
export type { FurnitureDimensions as FurnitureDimensionsBase } from './furnitureBuilder';
export {
  inferShape3D as inferShape3DBase,
  resolveDimensionsCm as resolveDimensionsCmBase,
  buildFurnitureGroup as buildFurnitureGroupBase,
  buildDimensionOverlay as buildDimensionOverlayBase,
  buildHumanScaleFigure as buildHumanScaleFigureBase,
} from './furnitureBuilder';
export * from './proceduralTextures';
export * from './software3DRenderer';

// Enhanced Engine (New - Advanced Features) - 35+ furniture types
export * from './furnitureBuilderEnhanced';
export * from './proceduralTexturesEnhanced';
export * from './software3DRendererEnhanced';
export * from './aiFurnitureBuilder';
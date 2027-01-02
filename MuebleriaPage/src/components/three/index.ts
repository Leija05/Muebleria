// Main 3D Components
export { Furniture3DViewer } from './Furniture3DViewer';
export { FurnitureComparator3D } from './FurnitureComparator3D';
export { RoomPlanner3D } from './RoomPlanner3D';
export { Warehouse3DScene } from './Warehouse3DScene';

// Core Engine & Z-Buffer HD Rasterizer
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
export * from './zbuffer3DRenderer';
export * from './photoTo3D';
export * from './aiFurnitureBuilder';

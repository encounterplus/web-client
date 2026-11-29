import * as PIXI from 'pixi.js';
import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { GridType } from 'src/app/shared/models/map';
import { Grid } from './grid';
import { formatDistance } from './measure';

/** Where an area effect is and how big, as the app stores it: map pixels and radians. */
export interface AreaEffectGeometry {
    x: number
    y: number
    angle: number
    length: number
    radius: number
    /** A line's width, one cell; `0` for the other shapes, which don't use it. */
    width: number
}

/** The shapes a player can place, in the toolbar's order. Cylinder is drawn as a sphere here. */
export const placeableShapes: AreaEffectShape[] = [
    AreaEffectShape.sphere,
    AreaEffectShape.cone,
    AreaEffectShape.line,
    AreaEffectShape.cube,
    AreaEffectShape.square,
]

/** One cell, in map pixels: the grid's pixels per unit times its units per cell. */
export function cellLength(grid: Grid): number {
    return grid.pixelRatio * grid.scale
}

/**
 * An area effect from its point of origin to where the drag is, as the app's `AreaEffect.end`
 * setter turns a dragged end into one: the angle towards it, and its distance as both `length` and
 * `radius`, so every shape reads the same gesture. With snapping, on a square grid the distance is
 * whole cells, at least one, and a cube or square turns in quarter turns, so it lines up with the
 * cells; hex grids keep the distance as dragged.
 */
export function areaEffectGeometry(grid: Grid, shape: AreaEffectShape, origin: PIXI.PointData, end: PIXI.PointData, snaps: boolean): AreaEffectGeometry {
    const cell = cellLength(grid)
    let distance = Math.hypot(end.x - origin.x, end.y - origin.y)
    let angle = Math.atan2(end.y - origin.y, end.x - origin.x)
    if (snaps && grid.type == GridType.square) {
        distance = Math.max(1, Math.round(distance / cell)) * cell
        if (shape == AreaEffectShape.cube || shape == AreaEffectShape.square) {
            const quarter = Math.PI / 2
            angle = Math.round(angle / quarter) * quarter
        }
    }
    // the app keeps angles in -π…π, as `atan2` gives them; a snapped one may land on +π
    if (angle > Math.PI) {
        angle -= 2 * Math.PI
    }
    return {
        x: Math.round(origin.x),
        y: Math.round(origin.y),
        angle,
        length: distance,
        radius: distance,
        width: shape == AreaEffectShape.line ? cell : 0,
    }
}

/**
 * The size an area effect reads as, for the label while it is drawn: a sphere's radius, a square's
 * side (it reaches `length` each way), anything else's length — `20 ft`.
 */
export function areaEffectLabel(grid: Grid, shape: AreaEffectShape, geometry: AreaEffectGeometry): string {
    const pixels = shape == AreaEffectShape.square ? geometry.length * 2
        : shape == AreaEffectShape.sphere || shape == AreaEffectShape.cylinder ? geometry.radius
        : geometry.length
    return `${formatDistance(pixels / grid.pixelRatio)} ${grid.units}`.trim()
}
